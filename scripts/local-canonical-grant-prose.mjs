// Read affirmative, unconditional grants from their original text. Every clause
// must be understood. A quote, condition, negation or additional limit matters.
const names = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const korean = { 한: 1, 두: 2, 세: 3, 네: 4, 다섯: 5 };
const count = '(\\d+|' + [...names.slice(1), ...Object.keys(korean)].join('|') + ')';
const number = word => Object.hasOwn(korean, word) ? korean[word] : names.includes(word) ? names.indexOf(word) : Number(word);
const expression = value => new RegExp('^' + value + '$', 'u');

const englishOne = /^(?:i (?:approve|authorize)|i grant permission for|please (?:run|perform)) (?:one|1) (?:additional|more|further) (full|changed|canonical) (?:verification(?: run)?|run|attempt)$/u;
const englishLimit = expression('(?:(?:the )?(?:cumulative|total) (?:limit|allowance|budget)(?: is| of)?|with a (?:cumulative|total) (?:limit|allowance|budget) of) ' + count + '(?: (?:attempts?|runs?))?');
const englishBudget = expression('(?:i (?:approve|authorize)|you may run) (?:up to|a total of) ' + count + ' (full|changed|canonical) (?:verification(?: runs?| attempts?)?|runs?|attempts?)(?: in total)?');
const koreanOne = expression('(full|changed|정식|전체|변경)\\s*검증(?:을|을 다시|을 추가로|을 한 번 더)?\\s*' + count + '\\s*(?:회|번)\\s*(?:더|추가로?|추가)?\\s*(?:실행을?\\s*)?(?:승인|허용)(?:해|합니다|한다|할게|함)?');
const koreanLimit = expression('(?:누적|총)\\s*(?:실행\\s*)?(?:한도|허용량|횟수)?(?:는|은)?\\s*' + count + '\\s*(?:회|번)(?:야|다|입니다|까지)?');
const koreanBudget = expression('(full|changed|정식|전체|변경)\\s*검증(?:을)?\\s*(?:누적|총|최대)\\s*' + count + '\\s*(?:회|번)(?:까지)?\\s*(?:승인|허용)(?:해|합니다|한다|할게|함)?');
const spentEn = expression('(?:the first attempt (?:is|was) (?:already )?spent|(?:' + count + ') (?:attempts?|runs?) (?:is|are|was|were|have been|has been) (?:already )?(?:spent|consumed))');
const spentKo = expression('(?:최초|기존|이미|이전)?\\s*' + count + '\\s*(?:회|번)(?:는|은|를|를 이미|는 이미|은 이미)?\\s*(?:이미\\s*)?(?:소모|소비)(?:했고|됐고|되었고|됨|했다|했어|됐어|했습니다)?');
const modeOf = word => ({ 전체: 'full', 변경: 'changed', 정식: 'changed', canonical: 'changed' })[word] ?? word;

export function readOrdinaryGrant(body, target) {
  if (typeof body !== 'string' || !body.length || body.length > 8192) return null;
  const heads = new Set(), prs = new Set();
  let text = body.toLowerCase().replace(/\r\n/gu, '\n').trim();
  // Inline code around an identifier is normal on GitHub. Quoted or fenced
  // instructions never become an affirmative instruction by stripping markup.
  text = text.replace(/(^|[^a-z0-9`])`([0-9a-f]{40}|#\d+)`(?!`)/gu, '$1$2');
  text = text.replace(/(?<![a-z0-9])([0-9a-f]{40})(?![a-z0-9])/gu, (_, id) => { heads.add(id); return '@head'; });
  text = text.replace(/(?:pr\s*)?#([1-9]\d*)/gu, (_, id) => { prs.add(Number(id)); return '@pr'; });
  if (heads.size > 1 || prs.size > 1 || (prs.size && !prs.has(target.pullRequest)) ||
      (heads.size && !heads.has(target.head)) || (!heads.size && !target.reviewAtHead)) return null;
  // Only remove references that are part of the subject of the authorization.
  const clauses = text.replace(/(?:for |on )?@pr (?:at|on|head|commit) @head/gu, ' @target ')
    .replace(/@pr(?:의|에서|번)?\s*(?:후보|커밋|head)?\s*@head(?:에서|에|의|를|에 대해)?/gu, ' @target ')
    .replace(/(?:for |on )?@pr|(?:at |on |commit )?@head(?:에서|에)?/gu, ' @target ')
    .split(/[.,;\n]+/u).map(x => x.replace(/\s+/gu, ' ').trim()).filter(Boolean);
  let grant, maximum, spent;
  for (let line of clauses) {
    line = line.replace(/^(?:@target\s*)+/u, '').replace(/(?:\s*@target)+$/u, '').trim();
    if (!line) continue;
    const one = englishOne.exec(line) ?? koreanOne.exec(line);
    const budget = englishBudget.exec(line);
    const koBudget = koreanBudget.exec(line);
    const limit = englishLimit.exec(line) ?? koreanLimit.exec(line);
    const used = spentEn.exec(line) ?? spentKo.exec(line);
    if (one && !grant && (!one[2] || number(one[2]) === 1)) grant = { mode: modeOf(one[1]), additional: true };
    else if ((budget || koBudget) && !grant && maximum === undefined) {
      maximum = number(budget ? budget[1] : koBudget[2]);
      grant = { mode: modeOf(budget ? budget[2] : koBudget[1]), additional: false };
    } else if (limit && maximum === undefined) maximum = number(limit[1]);
    else if (used && spent === undefined) spent = used[1] ? number(used[1]) : 1;
    else return null;
  }
  if (!grant || (maximum === undefined ? !grant.additional : !Number.isSafeInteger(maximum) || maximum < 1) ||
      (spent !== undefined && (!Number.isSafeInteger(spent) || spent < 0 || spent >= (maximum ?? Infinity)))) return null;
  return { ...grant, maximum: maximum ?? null, spent };
}
