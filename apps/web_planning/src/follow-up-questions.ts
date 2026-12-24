import { SELECTED_WORK_SOURCE_LIMITS } from '../../../lib/intake/selected-work-source-comparison';
import type { SelectedWorkSourceInput } from '../../../types/vnext/project-work-revision';
import {
  boundedText, canonical, exact, fail, FINGERPRINT, materialRef, reference, retainedNote, workRef,
  type MaterialRef, type Revision, type WorkRef,
} from './contract';

const profile = 'augnes.follow-up-question.v1';
export const questionFields = ['edition', 'period', 'as_of', 'region', 'unit', 'denominator', 'correction'] as const;
type Conditions = Partial<Record<typeof questionFields[number], string | null>>;
interface Question {
  question: string;
  basis: WorkRef;
  source_ref: string | null;
  conditions: Conditions;
  previous: MaterialRef | null;
}

function conditions(value: unknown): Conditions {
  if (!value || typeof value !== 'object' || Array.isArray(value)) fail('invalid_question_conditions');
  const result: Conditions = {};
  for (const key of Object.keys(value)) {
    const field = questionFields.find(name => name === key);
    if (!field) fail('invalid_question_conditions');
    const item = (value as Record<string, unknown>)[key];
    result[field] = item === null ? null : boundedText(item, true);
  }
  return result;
}

function questionData(value: unknown): Question {
  exact(value, 'question,basis,source_ref,conditions,previous');
  if (value.source_ref !== null && (typeof value.source_ref !== 'string' || !FINGERPRINT.test(value.source_ref)))
    fail('invalid_source_binding');
  return { question: boundedText(value.question, true), basis: workRef(value.basis), source_ref: value.source_ref,
    conditions: conditions(value.conditions), previous: value.previous === null ? null : materialRef(value.previous) };
}

function sourceAt(chain: Revision[], data: Question, before: number) {
  const {basis, source_ref} = data;
  const revision = chain[basis.revision - 1];
  if (!revision || revision.work_id !== basis.work_id || revision.fingerprint !== basis.fingerprint || basis.revision >= before)
    fail('historical_note_unavailable', 409);
  return source_ref === null ? null : retainedNote(chain, revision.work_id, {...basis, source_ref}, before).entry;
}

// Ordinary selected notes remain readable and exportable through the existing
// work contract. Only an authored question with a resolvable earlier occurrence
// is also presented as a scoped follow-up.
function readQuestion(chain: Revision[], revision: Revision, entry: Revision['sources'][number]) {
  if (entry.why_included !== 'Open question' || entry.trust_class !== 'user_declaration' || !entry.source_ref ||
      entry.compatibility_source_ref?.external_id !== profile) return null;
  const material = revision.relations?.materials.find(m => m.source_ref === entry.source_ref);
  if (material && material.kind !== 'authored') return null;
  try {
    const data = questionData(JSON.parse(entry.bounded_summary ?? ''));
    const original = sourceAt(chain, data, revision.revision);
    if (data.previous) retainedNote(chain, revision.work_id, data.previous, revision.revision);
    return { ...data, ref: {...reference(revision), source_ref: entry.source_ref}, source: original && {
      attribution: original.compatibility_source_ref?.external_id ?? null,
      excerpt: original.bounded_summary, observed_at: original.external_ref?.observed_at ?? null,
    } };
  } catch {
    return null;
  }
}

export function followUpView(chain: Revision[]) {
  const head = chain.at(-1);
  const selected = head?.sources.flatMap(entry => {
    if (entry.compatibility_source_ref?.external_id !== profile) return [];
    // Keep the original occurrence while the same question remains selected.
    // A recipient update or an unrelated work save does not rewrite its date.
    let index = chain.length - 1;
    while (index > 0 && chain[index - 1].sources.some(note => note.source_ref === entry.source_ref)) index--;
    const question = readQuestion(chain, chain[index], entry);
    return question ? [question] : [];
  }) ?? [];
  return selected.length ? { follow_up_questions: selected } : {};
}

// Two ordinals into this exact, already authorized history. Do not repeat
// excerpts or re-implement the follow-up contract in the browser.
export function followUpOccurrences(chain:Revision[]) {
  const occurrences:[number,number][]=[];
  for(const [i,r] of chain.entries())for(const [index,note] of r.sources.entries()){
    if(note.compatibility_source_ref?.external_id!==profile||
       chain[i-1]?.sources.some(n=>n.source_ref===note.source_ref))continue;
    if(readQuestion(chain,r,note))occurrences.push([r.revision,index]);
  }
  return {follow_up_occurrences:occurrences};
}

export function prepareFollowUp(chain: Revision[], input: unknown) {
  const head = chain.at(-1)!;
  const data = questionData(input);
  sourceAt(chain, data, head.revision + 1);
  if (data.previous) {
    const matches = followUpView(chain).follow_up_questions?.some(q => canonical(q.ref) === canonical(data.previous));
    if (!matches) fail('follow_up_question_changed', 409);
  }
  const text = canonical(data);
  if (head.sources.some(entry => entry.compatibility_source_ref?.external_id === profile && entry.bounded_summary === text))
    fail('follow_up_already_selected', 409);
  if ([...text].length > SELECTED_WORK_SOURCE_LIMITS.characters) fail('follow_up_note_too_large');
  const note: SelectedWorkSourceInput = { label: 'Open question', provenance: 'user_declaration', observed_at: null, source: profile, text };
  return { note, replaces: data.previous?.source_ref };
}
