import { newsWatchMarkdown } from './news-watch-format';
import type { NewsWatchReviewEvidence, NewsWatchSentenceReview } from './news-watch-sentence-review';

// Anthropic Economic Index, release-2026-10 v1.0 (CC BY). Fixed extract of
// 1p_api.csv: global/GLOBAL, request, hierarchy_level 2, metric_id pct.
// One topic per line. Each pair is [CSV record after header, hundredths of
// a percentage point]. Keeping both months together fixes the comparison set.
const topics = [
  ['1435fa0e-a9fb-52e5-ba5c-ca24b76d4591', [878931, 1008], [987739, 969]],
  ['39405e0b-b8e2-5b7c-ace5-729b55cc1dee', [878968, 364], [987776, 243]],
  ['3a3ba6de-0edb-5c86-9d03-d5180269b1ca', [879017, 1663], [987826, 1664]],
  ['3ffc4c09-9334-5bdf-91f6-a6e5f61cecfa', [879067, 1359], [987876, 1339]],
  ['42073483-01f2-5296-8b40-d9bc35102076', [879101, 123], [987910, 105]],
  ['42156d02-d3e5-5a57-a309-e531a2a810d3', [879143, 610], [987955, 546]],
  ['4bba0afb-b918-5e01-b26e-fa2da661c5f9', [879190, 240], [988003, 247]],
  ['61600610-d9a1-5a50-bb9d-a036200a56d4', [879234, 749], [988047, 738]],
  ['88e1ef49-95e9-5582-bfd4-62db852237e3', [879271, 222], [988085, 226]],
  ['8c2a5143-11f9-5ac1-92e4-3d795f3b152e', [879309, 502], [988124, 449]],
  ['a37f732a-33c0-5535-8a42-f9a0b1e19163', [879353, 145], [988170, 215]],
  ['a9a21c7d-9a10-5f45-80a3-b44b44cd0881', [879390, 66], [988208, 60]],
  ['d30ef852-913f-5031-a515-5adb24883390', [879431, 438], [988250, 373]],
  ['d79c36ee-368d-5a09-a147-9d2b124cfa2a', [879472, 401], [988291, 353]],
  ['dba267ab-ee0b-52a8-b0e7-e49c39877dee', [879517, 365], [988334, 350]],
  ['dd6275e8-d4ce-5c2a-b6da-4f55ba1f94a4', [879551, 128], [988368, 111]],
  ['e509219a-676b-5523-a84f-1479ccedb49c', [879583, 74], [988400, 53]],
  ['f1286a7a-ec7b-55b6-b252-9606092d40cd', [879630, 957], [988447, 931]],
  ['f2dcbf38-4da5-597d-b555-82b061fa4347', [879676, 209], [988493, 259]],
  ['facea3c8-6af6-5018-ab06-06ee2347f0d2', [879712, 129], [988529, 115]],
] as const;
const support = topics.find(([id]) => id === '61600610-d9a1-5a50-bb9d-a036200a56d4')!;
const edition = 'Anthropic Economic Index · release-2026-10 v1.0';
const commit = '031142af9fc9bc0bf3178a4e39fe02beaf93ff78';
const url = 'https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/' + commit + '/v1.0/1p_api.csv';
const sha256 = '2896100089f7f78dd4f2f4ffc98fac3c3e8b4ea988aa30b4c559af4a1aa18ba8';
const scope = 'Global first-party API request–response pairs, sampled hourly, excluding Claude Code';
const percent = (bp: number) => (bp / 100).toFixed(2);

export const apiSamplePair = {id:'aei-support-2026-10', label:'Customer support · September and October 2026'};

// The catalog can be used before choosing. A reader can always request the
// retrospective separately. No prediction or eligibility is recorded here.
export const apiSampleQuestion = {
  id:apiSamplePair.id, kind:'retrospective', scope, edition,
  question:'Did the customer support share rise or fall in the full sample from September to October 2026?',
  baseline:{period:'2026-09', percent:percent(support[1][1])}, choices:['rise','fall','observe'],
};

function month(index: 1 | 2) {
  const [record, bp] = support[index];
  const total = topics.reduce((sum, row) => sum + row[index][1], 0);
  return {
    bp, total, period:index === 1 ? '2026-09' : '2026-10', record, sample:percent(bp),
    published:percent(total), within:(100 * bp / total).toFixed(3),
  };
}

// Bind a saved claim to the same two inputs used for the displayed figures.
export function apiSampleBasis() {
  const months = [month(1), month(2)];
  return {
    commit, sha256, topic:support[0], topics:topics.length,
    periods:months.map(m => m.period), support:months.map(m => m.bp), totals:months.map(m => m.total),
  };
}

export function reviewApiSample() {
  const sep = month(1), oct = month(2);
  const evidence: NewsWatchReviewEvidence[] = [sep, oct].map(m => ({
    edition, url, sha256, period:m.period, scope, publisher:'Anthropic', publicationDate:'2026-12-15',
    series:'1p_api · Customer Support & Service Operations', table:'1p_api.csv',
    row:m.record, locator:'Record '+m.record+' excluding header · global/GLOBAL · request · level 2 · pct · '+support[0],
    definition:'Percent of the full sample. The 20 published topics sum to '+m.published+
      '%. Dividing the published share by that sum gives '+m.within+'% within those topics.',
    unit:'percent of sampled exchanges', value:m.sample, subscription:'fixed edition', sourceKind:'curated',
    editionNote:'CC BY · rounded source values. Both months were published together. Fixed hourly samples overweight quiet hours.',
  }));
  const finding = 'Customer support fell from '+sep.sample+'% to '+oct.sample+'% of the full sample.';
  const check = 'Within the 20 published topics in the Anthropic direct API sample, the customer support share rose from about '+
    sep.within+'% in September to '+oct.within+'% in October 2026.';
  const calculation = 'The 20 published topics accounted for '+sep.published+'% and '+oct.published+
    '% of the corresponding samples. Divide each published share by its own month’s total for those topics.';
  const trigger = 'Find comparable counts for both months with the same scope and exclusions. A later share cannot settle the volume question.';
  const provenance = edition+' · CC BY · fixed retrospective. '+scope+'. '+calculation;
  const claims: NewsWatchSentenceReview['claims'] = [
    {id:'support-headline', disposition:'revise', before:'Customer support requests fell from September to October 2026.',
      after:'In the global Anthropic direct API sample excluding Claude Code, the customer support share fell from '+sep.sample+
        '% in September to '+oct.sample+'% in October 2026.', reason:finding+' '+check+' Neither share measures request volume.', evidence},
    {id:'support-topics', disposition:'keep', before:check, after:check, reason:calculation, evidence},
    {id:'support-volume', disposition:'hold', before:'Customer support request volume fell by more than 1% from September to October 2026.',
      after:null, reason:'Monthly request counts are unknown. '+trigger, evidence},
  ];
  const draft = {
    question:'Did the number of customer support requests fall from September to October 2026?',
    source:edition+' (CC BY), published 2026-12-15. '+scope+'. Fixed retrospective · '+apiSamplePair.id+
      '. Original question · '+apiSampleQuestion.question+' '+finding+' '+calculation+' '+check+
      ' Counts unknown. 1p_api.csv records '+sep.record+' and '+oct.record+' (1-based, excluding header). '+
      'GLOBAL/global · request · level 2 · pct · '+support[0]+'. SHA-256 '+sha256+'. '+url,
    trigger,
  };
  return {...apiSamplePair, provenance, claims, draft, markdown:newsWatchMarkdown(field => draft[field.name])};
}
