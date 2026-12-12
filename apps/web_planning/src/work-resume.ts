import { equal, currentUse } from './return-reassessment';
import { exactReturn } from './return-use';
import { followUpView } from './follow-up-questions';
import { reference, Refusal, type Revision, type WorkRef } from './contract';
import { readWork } from './store';
import type { Access } from './access';

// This projection follows an already authorized, integrity-checked complete work.
// A shared-work grant can resolve attachments only inside its own history.
type SharedAccess = { grant_id:string; role:string; remaining_updates:number };
type FileKind = 'files' | 'exchange-files';

function attachment(row:Revision, kind:FileKind, index:number, shared?:SharedAccess) {
  const file = kind === 'files' ? row.files![index] : row.exchange!.artifacts[index].file;
  const prefix = shared ? '/api/continuation/' + shared.grant_id : '/api/work/' + row.work_id;
  return { ...file, ref:reference(row), index,
    download:prefix + '/' + kind + '/' + row.revision + '/' + row.fingerprint.slice(7) + '/' + index };
}

// The account view reads only the designated head. Keep the attribution of
// that one revision identical to the steps recovered from a full history.
export type PlanStep = {
  kind:'owner_decision'|'recipient_proposal'|'request'|'return'|'next_check';
  text:string;
  basis:WorkRef;
};
export type PlanStepFields = {
  owner_action?:string|null; recipient_action?:string|null;
  exchange_kind?:string|null; exchange_action?:string|null; next_check?:string|null;
};
export function planStep(row:PlanStepFields, basis:WorkRef):PlanStep|undefined {
  if (row.owner_action) return {kind:'owner_decision', text:row.owner_action, basis};
  if (row.recipient_action) return {kind:'recipient_proposal', text:row.recipient_action, basis};
  if (row.exchange_action && (row.exchange_kind==='request' || row.exchange_kind==='return'))
    return {kind:row.exchange_kind, text:row.exchange_action, basis};
  if (row.next_check) return {kind:'next_check', text:row.next_check, basis};
}

function nextSteps(chain:Revision[]) {
  const head = chain.at(-1)!;
  const questions = followUpView(chain).follow_up_questions ?? [];
  type Question = (typeof questions)[number];
  const steps:{kind:PlanStep['kind']|'open_question'|'comparison_question'|'follow_up'; text:string; basis:WorkRef; follow_up?:Question; source_ref?:string}[] = [];
  const owner = chain.findLast(r => r.return_use || r.return_reassessment);
  const exchange = chain.findLast(r => r.exchange);
  const report = chain.findLast(r => r.continuation);
  for (const row of [owner, exchange, report]) {
    if (!row || row.revision < (owner?.revision ?? 0)) continue;
    const step = planStep({
      owner_action:(row.return_reassessment ?? row.return_use)?.next_action,
      recipient_action:row.continuation?.next_action,
      exchange_kind:row.exchange?.kind, exchange_action:row.exchange?.next_action,
    },reference(row));
    if (step) steps.push(step);
  }
  // An ordinary save can carry an old note verbatim. Use its last selection
  // boundary so a copied waiting instruction cannot overtake a later decision.
  const lastDecision = Math.max(0, ...steps.map(s => s.basis.revision));
  for (const note of head.sources.filter(n => ['Next check','Open question'].includes(n.why_included))) {
    let index = chain.length - 1;
    while (index > 0 && chain[index-1].sources.some(n => n.source_ref === note.source_ref)) index--;
    const question = questions.find(q => q.ref.source_ref === note.source_ref);
    if (question) steps.push({kind:'follow_up',text:question.question,basis:reference(chain[index]),follow_up:question});
    else if (chain[index].revision > lastDecision || !lastDecision)
      steps.push({kind:note.why_included === 'Next check' ? 'next_check' : 'open_question',
        text:note.bounded_summary ?? '', basis:reference(chain[index]), source_ref:note.source_ref ?? undefined});
  }
  if (head.relations?.review?.next_question) {
    let index = chain.length - 1;
    while (index > 0 && equal(chain[index-1].relations?.review ?? null, head.relations.review)) index--;
    if (chain[index].revision > lastDecision || !lastDecision)
      steps.push({kind:'comparison_question',text:head.relations.review.next_question,basis:reference(chain[index])});
  }
  return steps.sort((a,b) => b.basis.revision-a.basis.revision);
}

export async function readWorkResume(access:Access, chain:Revision[], shared?:SharedAccess) {
  const head = chain.at(-1)!;
  const sourceReads = new Map<string,Promise<Revision[] | null>>();
  const exchange = chain.findLast(r => r.exchange);
  const requestForExchange = exchange?.exchange?.kind === 'return'
    ? chain[exchange.exchange.basis!.revision-1] : exchange;
  async function requestFiles(useRow?:Revision) {
    const use = useRow?.return_use;
    let request:Revision|undefined;
    if (use) {
      const same = use.returned.work_id === head.work_id;
      if (same || !shared) {
        try {
          if (!same && !sourceReads.has(use.returned.work_id))
            sourceReads.set(use.returned.work_id,readWork(access,use.returned.work_id).catch(() => null));
          const source = same ? chain : await sourceReads.get(use.returned.work_id)!;
          const origin = source && exactReturn(source,use.returned,use.index);
          if (origin && equal(reference(origin.request),use.request) && equal(reference(origin.basis),use.request_basis) &&
              equal(origin.original,use.original) && equal(origin.returned.exchange?.contributor ?? null,use.contributor ?? null))
            request = origin.request;
        } catch (error) {
          if (same || !(error instanceof Refusal)) throw error;
        }
      }
    } else request = requestForExchange;
    const files = request?.exchange?.artifacts.map((_,i) => attachment(request!, 'exchange-files', i, shared)) ?? [];
    return {status:use && !request ? 'unavailable' : files.length ? 'recorded' : 'none', files};
  }
  // Judgments on one return never end the independent adoption of another.
  const latest = new Map<string,Revision>();
  for (const row of chain) {
    if (row.return_use) latest.set(row.fingerprint,row);
    else if (row.return_reassessment) latest.set(row.return_reassessment.use.fingerprint,row);
  }
  const decisions = [...latest.values()].sort((a,b) => b.revision-a.revision);
  const selected = new Set<string>();
  async function decisionFiles(last?:Revision) {
    const useRow = last?.return_reassessment ? chain[last.return_reassessment.use.revision-1] : last;
    const use = useRow?.return_use;
    const current = useRow && use?.output ? currentUse(chain,useRow) : null;
    const index = current?.output ? head.files!.findIndex(f => equal(f,current.output)) : -1;
    const file = index >= 0 ? attachment(head,'files',index,shared) : null;
    if (file) selected.add(file.name);
    return {
      decision:last ? {basis:reference(last), outcome:(last.return_reassessment ?? use)!.decision} : null,
      originals:await requestFiles(useRow),
      adoption:{status:current?.status ?? use?.decision ?? 'none',file}
    };
  }
  const primary = await decisionFiles(decisions[0]);
  const other_adoptions = [];
  for (const row of decisions.slice(1)) {
    const useRow = row.return_reassessment ? chain[row.return_reassessment.use.revision-1] : row;
    const chosen = row.return_reassessment ? row.return_reassessment.output : useRow.return_use?.output;
    if (chosen && !selected.has(chosen.name) && head.files?.some(f => equal(f,chosen)))
      other_adoptions.push(await decisionFiles(row));
  }
  const role = shared?.role ?? 'owner';
  return {
    head:reference(head),
    permission:{role, can_record_owner_decision:!shared, can_submit_recipient_update:!!shared && role === 'continue-work-v1' && shared.remaining_updates > 0},
    next_steps:nextSteps(chain),
    ...primary, other_adoptions,
    open_exchange:exchange && decisions[0] && exchange.revision > decisions[0].revision
      ? {basis:reference(exchange),kind:exchange.exchange!.kind,originals:await requestFiles()} : null
  };
}
