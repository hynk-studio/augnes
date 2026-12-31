import originals from '../../../examples/conditional-evidence-review/release-editions/sources.json' with {type: 'json'};
import { apiSamplePair, apiSampleQuestion, reviewApiSample } from './news-watch-api-sample';
import { droughtSentencePair, reviewDroughtSentences } from './news-watch-drought';

export const newsWatchSentenceReviewPath = '/api/project/news-watch/sentence-review';

type SourceKind = 'curated' | 'supplied';
type Subscription = 'previous edition' | 'current edition' | 'fixed edition';
export type NewsWatchReviewEvidence = {
  edition: string; url: string; locator: string; period: string; scope: string;
  unit: string; value: string | null; sha256: string; sourceKind?: SourceKind;
  publisher?: string; series?: string; basis?: string; definition?: string; geography?: string;
  table?: string; releaseDate?: string; publicationDate?: string; editionNote?: string; archiveDisposition?: string;
  row?: number | null; column?: number | null; subscription?: Subscription; preliminary?: boolean;
};
export type NewsWatchReviewClaim = {
  id: string; before: string; after: string | null; disposition: 'revise' | 'keep' | 'hold';
  reason: string; evidence: NewsWatchReviewEvidence[];
};
export type NewsWatchSentenceReview = {
  id: string; label: string; provenance: string; claims: NewsWatchReviewClaim[];
  draft?: {question:string; source:string; trigger:string};
  markdown?: string;
};
export class NewsWatchReviewInputError extends Error {}

const pairs = [
  {id: 'bls-routine', label: 'BLS payroll revision · June 2024', previous: originals['bls-jul'], current: originals['bls-aug']},
  {id: 'bls-correction', label: 'BLS payroll correction · April 2020', previous: originals['bls-original'], current: originals['bls-corrected']},
  {id: 'eurostat-turnover', label: 'Eurostat unemployment · EA19 to EA20', previous: originals['euro-feb'], current: originals['euro-mar']},
] as const;
const missingIssue = {id: 'bls-missing-issue', label: 'BLS archive · October 2025 issue'};

export function newsWatchReviewCatalog() {
  return {
    comparisons: [...pairs.map(({id, label}) => ({id, label})), {...droughtSentencePair}, {...missingIssue}, {...apiSamplePair}],
    exercise: apiSampleQuestion,
    example: structuredClone({previous: originals['bls-jul'], current: originals['bls-aug']}),
    eurostatExample: structuredClone({previous: originals['euro-feb'], current: originals['euro-mar']}),
    instructions: 'Supply two dated BLS payroll or Eurostat unemployment table extracts in the example format. An optional period (YYYY-MM) selects a month in the earlier edition. Give the original URL, digest, printed precision and table coordinates for each edition.',
  };
}

type Publisher = 'BLS' | 'Eurostat';
type Row = {scope: string; label: string; position: number; values: (string | null)[]};
type Edition = {
  publisher: Publisher; series: string; unit: string; basis: string; table: string; definition: string;
  edition: string; url: string; sha256: string; locator: string; releaseDate: string; publicationDate: string;
  editionNote: string; geography: string; headline: string; periods: string[]; rows: Row[];
  preliminary: string[]; sourceKind: SourceKind;
};

function invalid(message: string): never { throw new NewsWatchReviewInputError(message); }
function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function textField(value: unknown, key: string) {
  if (typeof value !== 'string' || value.trim() !== value || !value || value.length > 4096)
    invalid('Supply a nonempty ' + key + ' for each edition.');
  return value;
}
function optionalText(value: unknown, key: string) { return value === undefined ? '' : textField(value, key); }
function checkKeys(value: Record<string, unknown>, keys: string[]) {
  const extra = Object.keys(value).find(key => !keys.includes(key));
  if (extra !== undefined) invalid('Unsupported input field “' + extra + '”. Use the edition table format in the example.');
}
function month(value: unknown): string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(value))
    invalid('Supply observation periods as calendar months (YYYY-MM).');
  return value;
}
function date(value: unknown, key: string): string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value) ||
      new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value)
    invalid('Supply a valid ' + key + ' in YYYY-MM-DD format.');
  return value;
}
function sourceUrl(input: unknown, publisher: Publisher) {
  let url: URL;
  try { url = new URL(textField(input, 'source URL')); } catch { return invalid('Supply an HTTPS URL for the original publisher or archive.'); }
  const hosts = publisher === 'BLS' ? ['www.bls.gov', 'bls.gov', 'fraser.stlouisfed.org'] : ['ec.europa.eu'];
  if (url.protocol !== 'https:' || !hosts.includes(url.hostname) || url.port || url.username || url.password)
    invalid('Use the official ' + publisher + ' publication URL or its supported archive.');
  return url.href;
}
function distinct(items: (string | number)[], what: string) {
  if (new Set(items).size !== items.length) invalid('The printed table has an ambiguous duplicate ' + what + '.');
}
function printedValue(value: unknown, unit: string, publisher: Publisher): string | null {
  if (value === null) return null;
  if (typeof value !== 'string') invalid('Supply each printed number as a string to preserve its precision, or null for an unavailable cell.');
  if (publisher === 'BLS' && unit === originals['bls-jul'].unit) {
    if (!/^(0|[1-9]\d{0,12})$/.test(value) || !Number.isSafeInteger(Number(value) * 1000))
      invalid('BLS payroll levels must be nonnegative whole thousands of jobs, within exact integer precision.');
  } else if (publisher === 'Eurostat' && unit === originals['euro-feb'].unit) {
    if (!/^(0|[1-9]\d{0,2})\.\d$/.test(value) || Number(value) > 100)
      invalid('Eurostat rates must be between 0.0 and 100.0 at the published one-decimal precision.');
  } else if (!/^-?(0|[1-9]\d{0,14})(\.\d{1,8})?$/.test(value)) {
    invalid('Supply the numeric text printed in each table cell.');
  }
  return value;
}

function parseEdition(raw: unknown, sourceKind: SourceKind): Edition {
  if (!record(raw)) invalid('Supply both the previous and current edition objects.');
  checkKeys(raw, ['publisher', 'series', 'unit', 'basis', 'table', 'definition', 'edition', 'release_date',
    'correction_date', 'reissue_date', 'edition_note', 'url', 'sha256', 'locator', 'archive_record',
    'periods', 'rows', 'headline', 'geography', 'preliminary_periods']);
  const publisher = raw.publisher;
  if (publisher !== 'BLS' && publisher !== 'Eurostat') invalid('Select a supported BLS or Eurostat edition.');
  const releaseDate = date(raw.release_date, 'release date');
  const publicationDate = raw.correction_date === undefined ? releaseDate : date(raw.correction_date, 'correction date');
  if (publicationDate < releaseDate || (raw.reissue_date !== undefined && date(raw.reissue_date, 'reissue date') < publicationDate))
    invalid('Check the publication order of the release, correction and reissue.');
  const edition = textField(raw.edition, 'edition title');
  if (/^\d{4}-\d{2}-\d{2}\s*\|/.test(edition) && edition.slice(0, 10) !== releaseDate)
    invalid('The release date disagrees with the date printed in the edition title.');
  const sha256 = textField(raw.sha256, 'source digest');
  if (!/^[a-f\d]{64}$/i.test(sha256)) invalid('Supply the 64 hexadecimal characters of the original publication SHA-256.');
  if (!Array.isArray(raw.periods) || raw.periods.length > 120 || !Array.isArray(raw.rows) || raw.rows.length > 128)
    invalid('Supply a table extract with at most 120 period columns and 128 rows.');
  const periods = Array.from(raw.periods, month);
  distinct(periods, 'period');
  if (periods.some(period => period > publicationDate.slice(0, 7))) invalid('An observation period follows its edition date.');
  const unit = optionalText(raw.unit, 'unit');
  const headline = optionalText(raw.headline, 'headline scope');
  if (headline && publisher !== 'Eurostat') invalid('A headline membership applies to Eurostat unemployment tables.');
  const rows = Array.from(raw.rows, (row): Row => {
    if (!record(row)) invalid('Supply the printed scope, label, position and cells for each row.');
    checkKeys(row, ['scope', 'label', 'position', 'values']);
    const {position, values} = row;
    if (typeof position !== 'number' || !Number.isSafeInteger(position) || position < 1)
      invalid('Supply the positive, one-based printed row position.');
    if (!Array.isArray(values) || values.length !== periods.length) invalid('Each row needs one cell for every printed period.');
    return {scope: textField(row.scope, 'row scope'), label: textField(row.label, 'row label'), position,
      values: Array.from(values, value => printedValue(value, unit, publisher))};
  });
  distinct(rows.map(row => row.scope), 'scope');
  distinct(rows.map(row => row.position), 'row position');
  const preliminary = raw.preliminary_periods ?? [];
  if (!Array.isArray(preliminary) || preliminary.some(value => !periods.includes(month(value))))
    invalid('A preliminary-period marker must identify a printed month.');
  distinct(preliminary, 'preliminary period');
  return {publisher, edition, releaseDate, publicationDate, sourceKind, sha256: sha256.toLowerCase(),
    url: sourceUrl(raw.url, publisher), table: textField(raw.table, 'table'), locator: textField(raw.locator, 'table locator'),
    unit, series: optionalText(raw.series, 'series'), basis: optionalText(raw.basis, 'adjustment basis'),
    definition: optionalText(raw.definition, 'measure definition'), geography: optionalText(raw.geography, 'geographical coverage'),
    headline, editionNote: optionalText(raw.edition_note, 'edition note'),
    periods, rows, preliminary};
}

const monthFormat = new Intl.DateTimeFormat('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'});
const dateFormat = new Intl.DateTimeFormat('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const jobFormat = new Intl.NumberFormat('en-US');
function displayMonth(period: string) { return monthFormat.format(new Date(period + '-01T00:00:00Z')); }
function displayDate(day: string) { return dateFormat.format(new Date(day + 'T00:00:00Z')); }
function earlierMonth(period: string, count: number) {
  const at = new Date(period + '-01T00:00:00Z');
  at.setUTCMonth(at.getUTCMonth() - count);
  return at.toISOString().slice(0, 7);
}

const identityFields = [
  ['publisher', 'publisher'], ['series', 'series'], ['unit', 'unit'], ['basis', 'adjustment basis'],
  ['definition', 'measure and population definition'], ['geography', 'geographical coverage'], ['table', 'table identity'],
] as const;
function geographyIdentity(source: Edition) {
  // BLS encodes national coverage in the series definition and the US row of Table B-1.
  if (source.publisher === 'BLS' && (!source.geography ||
      /^(?:U\.?S\.?(?:A\.?)?|(?:the )?United States(?: of America)?)$/i.test(source.geography))) return 'US';
  return source.geography;
}
function euroAreaScope(scope: string) { return /^EA[1-9]\d$/.test(scope); }
function supportedBaseline(previous: Edition) {
  const model = previous.publisher === 'BLS' ? originals['bls-jul'] : originals['euro-feb'];
  for (const key of ['series', 'unit', 'basis', 'definition', 'table'] as const) {
    if (previous[key] !== model[key]) invalid('The earlier ' + previous.publisher + ' edition needs the supported ' + key + ' from the example source.');
  }
  if (previous.publisher === 'BLS' && geographyIdentity(previous) !== 'US')
    invalid('The earlier BLS total nonfarm row needs U.S. coverage. For a national extract, use “US” or omit the optional geography field.');
  if (previous.publisher === 'Eurostat' && !previous.geography) invalid('Supply the geographical coverage for the earlier Eurostat edition.');
  if (previous.headline && (!euroAreaScope(previous.headline) ||
      !previous.rows.some(row => row.scope === previous.headline && populationLabel('Eurostat', row))))
    invalid('The earlier Eurostat headline needs a printed euro-area membership row such as EA19 or EA20 with its matching label.');
}
function populationLabel(publisher: Publisher, row: Row) {
  if (publisher === 'BLS') return row.scope === 'US' && row.label === 'Total nonfarm';
  if (row.scope === 'EU27') return row.label === 'EU' || row.label === 'EU27' || row.label === 'European Union (EU27)';
  return euroAreaScope(row.scope) && row.label === 'Euro area (' + row.scope + ')';
}

type RequestCell = {scope: string; period: string};
type Observation = NewsWatchReviewEvidence & {issue: string | null};
function observe(source: Edition, request: RequestCell, subscription: Subscription): Observation {
  const {period} = request;
  const scope = request.scope === 'headline' ? source.headline || 'euro-area headline (membership unspecified)' : request.scope;
  const row = source.rows.find(r => r.scope === scope);
  const index = source.periods.indexOf(period);
  const value = row && index >= 0 ? row.values[index] : null;
  let issue: string | null = null;
  if (request.scope === 'headline' && !euroAreaScope(scope))
    issue = 'The ' + subscription + ' gives ' + (source.headline || 'no membership') + ' for the ' + displayMonth(period) +
      ' headline. A euro-area unemployment rate needs a named EA membership row.';
  else if (!row) issue = 'The ' + subscription + ' table lacks an identifiable ' + scope + ' row for ' + displayMonth(period) + '.';
  else if (!populationLabel(source.publisher, row)) issue = 'The printed row label “' + row.label + '” does not establish the requested ' + scope + ' population.';
  else if (index < 0) issue = displayMonth(period) + ' falls outside the months printed in the ' + subscription + ' table for ' + scope + '.';
  else if (value === null) issue = 'The ' + subscription + ' table supplies no value for ' + scope + ' in ' + displayMonth(period) + '.';
  const rowLocation = row ? 'Row ' + row.position + ' (' + row.label + ').' : 'Requested row ' + scope + '.';
  const colLocation = index < 0 ? 'Requested ' + period + '. The table lists ' + (source.periods.join(', ') || 'no periods') + '.'
    : 'Column ' + (index + 1) + ' of the selected block (' + period + ').';
  return {edition: source.edition, releaseDate: source.releaseDate, publicationDate: source.publicationDate, editionNote: source.editionNote,
    publisher: source.publisher, series: source.series, basis: source.basis, definition: source.definition, geography: source.geography,
    url: source.url, sha256: source.sha256, sourceKind: source.sourceKind, table: source.table,
    locator: [source.locator, rowLocation, colLocation].join(' '), period, scope, unit: source.unit, value,
    row: row?.position ?? null, column: index < 0 ? null : index + 1, preliminary: source.preliminary.includes(period), subscription, issue};
}

type Render = (values: number[]) => string;
type Explain = (before: number[], after: number[]) => string;
type Pair = {previous: Edition; current: Edition};
function readClaim(pair: Pair, id: string, requests: RequestCell[], render: Render, explain: Explain, pinned = false): NewsWatchReviewClaim | null {
  const {previous, current} = pair;
  const oldCells = requests.map(request => observe(previous, request, pinned ? 'fixed edition' : 'previous edition'));
  // An article match needs a factual earlier sentence. Never manufacture one from missing inputs.
  if (oldCells.some(cell => cell.issue)) return null;
  const numbers = (cells: Observation[]) => cells.map(cell => previous.publisher === 'Eurostat'
    ? Number(cell.value!.replace('.', '')) : Number(cell.value));
  const oldValues = numbers(oldCells);
  const before = render(oldValues);
  if (pinned) return {id, before, after: before, disposition: 'keep', reason: 'This sentence explicitly cites the ' +
    displayDate(previous.publicationDate) + ' edition. Its original cells still support the wording.', evidence: oldCells};
  const newCells = requests.map(request => observe(current, request, 'current edition'));
  const evidence = [...oldCells, ...newCells];
  const dimension = identityFields.find(([key]) => key === 'geography'
    ? geographyIdentity(previous) !== geographyIdentity(current) : previous[key] !== current[key]);
  const scopeChange = oldCells.findIndex((cell, i) => cell.scope !== newCells[i].scope);
  let reason = '';
  if (dimension) reason = 'The ' + dimension[1] + ' differs between editions for ' + oldCells[0].scope + ' in ' +
    displayMonth(oldCells[0].period) + '. Compare original tables with matching ' + dimension[1] + ' before using this sentence.';
  else if (scopeChange >= 0 && !newCells[scopeChange].issue) {
    const left = oldCells[scopeChange], right = newCells[scopeChange];
    const samePrint = left.value === right.value && right.value !== null ? 'Both editions print ' + left.value + '%. ' : '';
    const accession = left.scope === 'EA19' && right.scope === 'EA20' && current.geography.includes('Croatia')
      ? ' The current denominator includes Croatia.' : '';
    reason = samePrint + 'The ' + displayMonth(left.period) + ' headline uses ' + left.scope + ' in the earlier edition and ' +
      right.scope + ' in the current edition.' + accession + ' A rate comparison requires the same labour-force denominator.';
  } else reason = newCells.find(cell => cell.issue)?.issue ?? '';
  if (reason) return {id, before, after: null, disposition: 'hold', reason, evidence};
  const newValues = numbers(newCells);
  const after = render(newValues);
  return {id, before, after, disposition: before === after ? 'keep' : 'revise', reason: explain(oldValues, newValues), evidence};
}

function difference([target, prior]: number[]) { return target - prior; }
function movement(change: number) { return change < 0 ? 'fell' : change > 0 ? 'rose' : 'were unchanged'; }
function jobs(thousands: number) { return jobFormat.format(Math.abs(thousands) * 1000); }
function payrollChange(values: number[], period: string) {
  const delta = difference(values);
  return 'U.S. nonfarm payrolls ' + movement(delta) + (delta === 0 ? '' : ' by ' + jobs(delta) + ' jobs') + ' in ' + displayMonth(period) + '.';
}
function payrollClaims(pair: Pair, period: string, selected: boolean) {
  const {previous, current} = pair, claims: (NewsWatchReviewClaim | null)[] = [];
  const prior = earlierMonth(period, 1), during = ' in ' + displayMonth(period) + '.';
  const cells = [period, prior].map(period => ({scope: 'US', period}));
  const cellMath = (values: number[]) => jobFormat.format(values[0]) + ' − ' + jobFormat.format(values[1]) +
    ' = ' + jobFormat.format(difference(values)) + ' thousand jobs';
  const correction = current.publicationDate !== current.releaseDate && current.releaseDate === previous.releaseDate;
  const explain: Explain = (a, b) => 'Subtract the ' + displayMonth(prior) + ' level from ' + displayMonth(period) +
    ' in each edition. The earlier calculation is ' + cellMath(a) + '. The current calculation is ' + cellMath(b) + '.' +
    (correction ? ' The payroll correction was published on ' + displayDate(current.publicationDate) + '.' : '');
  claims.push(readClaim(pair, 'change', cells, values => payrollChange(values, period), explain));

  if (correction) {
    claims.push(readClaim(pair, 'rounded', cells, values => {
      const delta = difference(values);
      // Values are thousands of jobs. Round the magnitude to the nearest 100 thousand, including ties.
      const tenths = Math.floor((Math.abs(delta) + 50) / 100);
      if (!tenths) return 'The monthly change in U.S. nonfarm payrolls rounded to 0.0 million jobs' + during;
      return 'U.S. nonfarm payrolls ' + movement(delta) + ' by about ' + (tenths / 10).toFixed(1) + ' million jobs' + during;
    }, (a, b) => explain(a, b) + ' The sentence rounds each change to the nearest 0.1 million jobs.'));
  } else {
    claims.push(readClaim(pair, 'threshold', cells, values => 'The monthly change in U.S. nonfarm payrolls ' +
      (difference(values) > 200 ? 'exceeded' : 'was at most') + ' 200,000 jobs' + during,
    (a, b) => explain(a, b) + ' The threshold is strictly greater than 200,000 jobs.'));
  }
  // The correction and first printing share a release date. Only the
  // archived pair establishes which printing the attribution refers to.
  if (!correction || previous.sourceKind === 'curated') {
    claims.push(
      readClaim(pair, 'direction', cells, values => 'U.S. nonfarm payrolls ' + movement(difference(values)) + during,
        (a, b) => explain(a, b) + ' The sentence depends on the sign of the change.'),
      readClaim(pair, 'historical', cells, values => correction
        ? 'The first printing of the ' + displayDate(previous.publicationDate) + ' BLS release put the ' +
          displayMonth(period) + ' U.S. nonfarm payroll decline at ' + jobs(difference(values)) + ' jobs.'
        : 'In its ' + displayDate(previous.publicationDate) + ' edition, BLS reported that ' + payrollChange(values, period),
      explain, true),
    );
  }
  const older = earlierMonth(period, 2);
  const levelPeriod = !selected && previous.periods.includes(older) ? older : period;
  if (claims.every(claim => !claim) || current.releaseDate !== previous.releaseDate) {
    claims.push(readClaim(pair, 'level', [{scope: 'US', period: levelPeriod}],
      ([value]) => 'U.S. nonfarm payrolls totaled ' + jobs(value) + ' jobs in ' + displayMonth(levelPeriod) + '.',
      ([a], [b]) => 'The earlier and current tables print ' + jobFormat.format(a) + ' and ' + jobFormat.format(b) +
        ' thousand payroll jobs for ' + displayMonth(levelPeriod) + '.'));
  }
  return claims;
}

function rate(tenths: number) { return (tenths / 10).toFixed(1) + '%'; }
function euroClaims(pair: Pair, period: string, selected: boolean) {
  const {previous} = pair, claims: (NewsWatchReviewClaim | null)[] = [];
  const scopes = previous.rows.filter(row => populationLabel('Eurostat', row)).map(row => row.scope);
  function fixedRate(id: string, scope: string, period: string) {
    return readClaim(pair, id, [{scope, period}], ([value]) =>
      'The ' + scope + ' unemployment rate was ' + rate(value) + ' in ' + displayMonth(period) + '.', ([a], [b]) => {
      const delta = b - a;
      if (delta === 0) return 'Both editions print ' + rate(a) + ' for the same ' + scope + ' labour force in ' + displayMonth(period) + '.';
      return 'For the fixed ' + scope + ' labour force, the rate ' + (delta < 0 ? 'fell' : 'rose') + ' by ' +
        (Math.abs(delta) / 10).toFixed(1) + ' percentage ' + (Math.abs(delta) <= 10 ? 'point' : 'points') +
        ' between editions (' + rate(a) + ' to ' + rate(b) + ').';
    });
  }
  for (const scope of scopes) claims.push(fixedRate('rate-' + scope.toLowerCase(), scope, period));

  const twoBack = earlierMonth(period, 2);
  const headlinePeriod = !selected && previous.periods.includes(twoBack) ? twoBack : period;
  if (previous.headline) {
    claims.push(readClaim(pair, 'headline', [{scope: 'headline', period: headlinePeriod}], ([value]) =>
      'The headline euro-area unemployment rate was ' + rate(value) + ' in ' + displayMonth(headlinePeriod) + '.',
      ([a], [b]) => 'The ' + previous.headline + ' headline covers the same labour force in both editions. The printed rates are ' +
        rate(a) + ' and ' + rate(b) + '.'));
  }
  const focus = scopes.includes('EA19') ? 'EA19' : scopes.find(scope => scope === previous.headline) ?? scopes[0];
  if (focus) {
    const older = earlierMonth(period, 3);
    if (!selected && previous.periods.includes(older)) claims.push(fixedRate('earlier-rate', focus, older));
    const prior = earlierMonth(period, 1);
    const cells = [period, prior].map(period => ({scope: focus, period}));
    claims.push(readClaim(pair, 'trend', cells, values => {
      const delta = difference(values);
      return 'The ' + focus + ' unemployment rate ' + (delta > 0 ? 'rose' : delta < 0 ? 'fell' : 'was unchanged') +
        ' from ' + displayMonth(prior) + ' to ' + displayMonth(period) + '.';
    }, ([a, b], [c, d]) => 'The rates for ' + focus + ' run from ' + rate(b) + ' to ' + rate(a) +
      ' in the earlier edition and from ' + rate(d) + ' to ' + rate(c) + ' in the current edition.'));
  }
  return claims;
}

function reviewArchiveIssue(): NewsWatchSentenceReview {
  const archive = originals['bls-index'], period = '2025-10';
  const status = (archive.entries as Record<string, string>)[period];
  const reason = status === 'not published'
    ? 'The BLS archive explicitly records “' + archive.source_note + '”. A payroll-change figure cannot be attributed to this issue.'
    : 'The archive entry supplies no monthly payroll-change figure for this issue. Check the issue and its table before attributing a figure.';
  return {...missingIssue, provenance: 'The BLS archive records the publication status of the October 2025 issue.', claims: [{
    id: 'missing-issue', before: 'Did the October 2025 Employment Situation issue publish a monthly payroll change?',
    after: null, disposition: 'hold', reason, evidence: [{
      edition: archive.edition, publisher: archive.publisher, table: archive.table, url: archive.url,
      locator: archive.locator, sha256: archive.sha256, sourceKind: 'curated', period,
      scope: 'U.S. · October 2025 Employment Situation issue', unit: 'payroll jobs (requested monthly change)',
      value: null, archiveDisposition: status, editionNote: archive.source_note, subscription: 'fixed edition',
    }],
  }]};
}

export function reviewNewsWatchEditions(id: string, supplied?: unknown): NewsWatchSentenceReview {
  if (id === apiSamplePair.id && supplied === undefined) return reviewApiSample();
  if (id === droughtSentencePair.id && supplied === undefined) return reviewDroughtSentences();
  if (id === missingIssue.id && supplied === undefined) return reviewArchiveIssue();
  let previous: Edition, current: Edition, label: string, target: string | undefined;
  if (id === 'custom') {
    if (!record(supplied)) invalid('Supply the previous and current edition objects.');
    checkKeys(supplied, ['previous', 'current', 'period']);
    previous = parseEdition(supplied.previous, 'supplied');
    current = parseEdition(supplied.current, 'supplied');
    if (supplied.period !== undefined) target = month(supplied.period);
    label = previous.publisher + ' table review · ' + previous.publicationDate + ' to ' + current.publicationDate;
  } else {
    const pair = pairs.find(pair => pair.id === id);
    if (!pair || supplied !== undefined) invalid('Choose a listed edition pair or supply two table extracts for a custom review.');
    previous = parseEdition(pair.previous, 'curated');
    current = parseEdition(pair.current, 'curated');
    label = pair.label;
  }
  if (previous.publicationDate >= current.publicationDate || previous.sha256 === current.sha256)
    invalid('Choose distinct, identifiable editions with the current release or relevant correction published after the previous one.');
  supportedBaseline(previous);
  const period = target ?? [...previous.periods].sort().at(-1);
  if (!period || !previous.periods.includes(period)) invalid('Select an observation month printed in the earlier edition.');
  const pair = {previous, current};
  const candidates = previous.publisher === 'BLS' ? payrollClaims(pair, period, target !== undefined) : euroClaims(pair, period, target !== undefined);
  const claims = candidates.filter((claim): claim is NewsWatchReviewClaim => claim !== null);
  if (!claims.length) invalid('The earlier edition needs a printed value for an identifiable supported row and period.');
  const provenance = previous.sourceKind === 'curated'
    ? 'These curated table extracts were checked against the original publications. Each citation identifies the edition, source digest and printed location.'
    : 'These are editor-supplied, unverified transcriptions. The URLs, locators and SHA-256 digests are supplied by the editor. Check them against the original publications.';
  return {id, label, provenance, claims};
}
