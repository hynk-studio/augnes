import type { NewsWatchReviewEvidence, NewsWatchSentenceReview } from './news-watch-sentence-review';
import { hash } from './contract';
import captured from './news-watch-drought-archive.json';

export const droughtComparisonPath = '/api/project/news-watch/comparison';
export const droughtQuestion = {
  id: 'conus-d1-weekly-area',
  label: 'How did the share of the contiguous U.S. in moderate drought or worse change in one week?',
};

// Exact digests recorded at capture. The CSV strings preserve the original CRLF bytes.
const editions = {
  '2026-12-01': {
    validEnd: '2026-12-07',
    cumulative: 'c060dc798acf0ee306b159866c354829abbf326235295222f6946e0af8610c4f',
    exclusive: 'dd60946708d13048a0ed343bedf4168288d0b087f8c5e56b9ca3224261757ace',
  },
  '2026-12-08': {
    validEnd: '2026-12-14',
    cumulative: 'eab20084fc025db831b4fb11f871fc8465ada3472ea21ad036fd2c7de05fc085',
    exclusive: 'eda865db58e32d7f6f8052fc88fb04358a1673da035239f075d7509655796603',
  },
};
type MapDate = keyof typeof editions;
type Role = 'cumulative' | 'exclusive';
type Source = {url: string; csv: string};
type Archive = Partial<Record<MapDate, Partial<Record<Role, Source>>>>;

export const droughtDates = Object.keys(editions);
const scope = {
  source: 'U.S. Drought Monitor',
  geography: 'Contiguous United States (CONUS)',
  denominator: 'total CONUS area',
  measure: 'Moderate drought or worse (D1–D4)',
  unit: 'percent of area',
};
const population = {
  measure: 'Share of CONUS residents in D1–D4', status: 'unmeasured', value: null,
  explanation: 'These tables measure area. The share of residents exposed to drought remains unmeasured.',
};
const header = 'MapDate,AreaOfInterest,None,D0,D1,D2,D3,D4,ValidStart,ValidEnd,StatisticFormatID';
const areaService = 'https://usdmdataservices.unl.edu/api/USStatistics/GetDroughtSeverityStatisticsByAreaPercent';

class EvidenceIssue extends Error {}

function readTable(date: MapDate, role: Role, source: Source | undefined) {
  const table = date + ' ' + (role === 'cumulative' ? 'cumulative' : 'mutually exclusive') + ' table';
  if (typeof source?.csv !== 'string' || !source.csv) throw new EvidenceIssue('The ' + table + ' is missing.');
  const [year, month, day] = date.split('-');
  const dayParam = encodeURIComponent([month, day, year].join('/'));
  const format = role === 'cumulative' ? '1' : '2';
  const official = areaService + '?aoi=conus&startdate=' + dayParam + '&enddate=' + dayParam + '&statisticsType=' + format;
  if (source.url !== official) throw new EvidenceIssue('Check the official CONUS area-percent source for the ' + table + '.');

  const lines = source.csv.split('\r\n');
  if (lines.length !== 3 || lines[0] !== header || lines[2] !== '')
    throw new EvidenceIssue('The columns or rows of the ' + table + ' have changed.');
  const row = lines[1].split(',');
  if (row.length !== 11 || row[0] !== date.replaceAll('-', '') || row[1] !== 'CONUS' ||
      row[8] !== date || row[9] !== editions[date].validEnd || row[10] !== format)
    throw new EvidenceIssue('Check the map date, coverage period, region and statistic format of the ' + table + '.');
  // Integer hundredths keep the published precision through summation and subtraction.
  const values = row.slice(2, 8).map(cell => {
    const hundredths = Number(cell.replace('.', ''));
    if (!/^(?:0|[1-9]\d?|100)\.\d{2}$/.test(cell) || hundredths > 10000)
      throw new EvidenceIssue('Check the reported area percentages in the ' + table + '.');
    return hundredths;
  });
  return {values, evidence: {map_date: date, role, official_url: official, sha256: editions[date][role], csv: source.csv}};
}

function checkEdition(date: MapDate, sources: Archive) {
  const cumulative = readTable(date, 'cumulative', sources[date]?.cumulative);
  const exclusive = readTable(date, 'exclusive', sources[date]?.exclusive);
  const classes = exclusive.values, thresholds = cumulative.values;
  const total = classes.reduce((sum, n) => sum + n, 0);
  // Each displayed class was rounded to the nearest hundredth of a point.
  // A sum of k classes can differ from a rounded cumulative value by at most (k + 1)/2 hundredths.
  const consistent = Math.abs(total - 10000) <= classes.length / 2 &&
    thresholds[0] === classes[0] && thresholds[5] === classes[5] &&
    Math.abs(thresholds[0] + thresholds[1] - 10000) <= 1 &&
    thresholds.slice(1).every((value, i) => {
      const tail = classes.slice(i + 1);
      return (i === 0 || value <= thresholds[i]) &&
        Math.abs(value - tail.reduce((sum, n) => sum + n, 0)) <= (tail.length + 1) / 2;
    });
  if (!consistent) throw new EvidenceIssue('The cumulative and mutually exclusive area percentages for ' + date + ' disagree beyond rounding.');
  const evidence = [cumulative.evidence, exclusive.evidence];
  for (const item of evidence) {
    if (hash(item.csv) !== 'sha256:' + item.sha256)
      throw new EvidenceIssue('The ' + date + ' ' + item.role + ' CSV differs from its archived SHA-256.');
  }
  return {
    d1Hundredths: thresholds[2], evidence,
    edition: {map_date: date, valid_through: editions[date].validEnd, d1_plus_percent: thresholds[2] / 100},
  };
}

const choices = {path: droughtComparisonPath, method: 'GET', question: droughtQuestion, map_dates: droughtDates,
  parameters: ['question', 'previous', 'current']};
const review = (message: string) => ({status: 'review_required' as const, message, choices, comparison: null});

export function readDroughtComparison(params: URLSearchParams, sources: Archive = captured) {
  if (params.size !== choices.parameters.length || choices.parameters.some(key => params.getAll(key).length !== 1))
    return review('Select the reporting question, previous map date and current map date.');
  if (params.get('question') !== droughtQuestion.id)
    return review('This check covers only the weekly CONUS drought area question.');
  const previous = params.get('previous')!, current = params.get('current')!;
  if (!Object.hasOwn(editions, previous) || !Object.hasOwn(editions, current))
    return review('Select two map dates from the archived U.S. Drought Monitor editions.');
  if (Date.parse(current) - Date.parse(previous) !== 7 * 86400000)
    return review('The current map date must be one week after the previous map date.');
  try {
    const earlier = checkEdition(previous as MapDate, sources);
    const later = checkEdition(current as MapDate, sources);
    const delta = (later.d1Hundredths - earlier.d1Hundredths) / 100;
    const direction = delta < 0 ? 'decreased' : delta > 0 ? 'increased' : 'unchanged';
    const movement = delta === 0 ? 'was unchanged' : direction + ' by ' + Math.abs(delta).toFixed(2) + ' percentage points';
    return {
      status: 'draft_for_review' as const, question: droughtQuestion,
      message: 'The share of CONUS area in moderate drought or worse ' + movement + '.',
      comparison: {
        ...scope, previous: earlier.edition, current: later.edition, change: {value: delta, unit: 'percentage points', direction},
        method: 'Subtract the previous cumulative D1 percentage from the current one. Check each map against the sum of its mutually exclusive D1 through D4 classes at the published precision.',
        population_exposure: population, evidence: [...earlier.evidence, ...later.evidence],
      },
    };
  } catch (error) {
    if (error instanceof EvidenceIssue) return review(error.message);
    throw error;
  }
}

export const droughtSentencePair = {
  id: 'usdm-weekly',
  label: 'U.S. Drought Monitor · December 1 and 8, 2026',
};

// A read-only example of published source material. It has no project,
// owner decisions or local article draft attached.
export function publicDroughtExample() {
  const [previous,current]=droughtDates;
  return readDroughtComparison(new URLSearchParams({question:droughtQuestion.id,previous,current}));
}

export function reviewDroughtSentences(): NewsWatchSentenceReview {
  const previous = '2026-12-01', current = '2026-12-08';
  const result = publicDroughtExample();
  const provenance = 'Archived U.S. Drought Monitor area tables, checked against the separate class totals.';
  if (!result.comparison) return {...droughtSentencePair, provenance: result.message, claims: []};
  const comparison = result.comparison;
  const evidence: NewsWatchReviewEvidence[] = comparison.evidence.filter(item => item.role === 'cumulative').map(item => {
    const edition = item.map_date === previous ? comparison.previous : comparison.current;
    return {
      edition: comparison.source + ' · ' + edition.map_date, url: item.official_url, sha256: item.sha256,
      locator: 'Cumulative thresholds, CONUS row, D1 column', period: edition.map_date,
      publisher: comparison.source, series: comparison.measure, table: 'Cumulative area thresholds',
      subscription: item.map_date === previous ? 'previous edition' : 'current edition',
      scope: comparison.geography, unit: 'percent of total CONUS area',
      value: edition.d1_plus_percent.toFixed(2), sourceKind: 'curated',
    };
  });
  const onCurrentMap = (value: number) =>
    'The current map puts ' + value.toFixed(2) + '% of the contiguous U.S. area in moderate drought or worse.';
  const earlier = comparison.previous.d1_plus_percent;
  const later = comparison.current.d1_plus_percent;
  const historical = 'On December 1, 2026, moderate drought or worse covered ' + earlier.toFixed(2) + '% of the contiguous U.S. area.';
  return {...droughtSentencePair, provenance, claims: [
    {id: 'current-area', before: onCurrentMap(earlier), after: onCurrentMap(later),
      disposition: earlier === later ? 'keep' : 'revise',
      reason: 'The current map in this pair changed from ' + previous + ' to ' + current + '. Both observations measure the same area share.',
      evidence},
    {id: 'historical-area', before: historical, after: historical, disposition: 'keep',
      reason: 'The sentence cites the December 1 observation. The December 8 map covers a later week.',
      evidence: [{...evidence[0], subscription: 'fixed edition'}]},
    {id: 'resident-share', before: 'On the current map, ' + earlier.toFixed(2) + '% of residents of the contiguous U.S. are in moderate drought or worse.',
      after: null, disposition: 'hold', reason: comparison.population_exposure.explanation, evidence},
  ]};
}
