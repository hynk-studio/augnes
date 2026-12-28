// A fragment is a complete selection for one view of one frozen input.
// Derive the allowed positions from that input, never from query strings.
function viewLinks(edition, {signals, economy, activity, choice}, topics) {
  const bits = ['0', '1'];
  const views = ['home', 'chat', 'money', 'api', 'labs', 'first', 'notes'];
  const windows = ['7', '30', String(economy.days.length)];

  function axis(s) {
    if (s.view === 'chat' && s.type === 'month')
      return ['chat', 'month', signals.months];
    if (s.view === 'money')
      return ['money', 'collected', windows.includes(s.window) ? economy.days.slice(-Number(s.window)) : []];
    if (s.view === 'labs')
      return ['labs', 'date', activity.daily.map(d => d.date)];
    if (s.view === 'first' && s.choice === 'wiki')
      return ['wiki', 'min', choice.wiki.filter(r => r.both === (s.both === '1')).map(r => String(r.min))];
    if (s.view === 'first')
      return ['first', 'links', choice.bins.map(b => b.label)];
    return null;
  }

  function fields(s) {
    const rules = {edition: [edition], lang: ['ko', 'en'], view: views};
    if (s.view === 'chat') {
      rules.type = ['month', 'region'];
      if (s.type === 'region') {
        rules.region = signals.regions.map(r => r.geo);
        rules.reg = ['d26', 'diff'];
      } else {
        rules.geo = ['GLOBAL', 'KR'];
        rules.scope = ['all', 'work'];
        rules.topic = signals.topics.map((_, i) => String(i));
      }
    } else if (s.view === 'money') {
      rules.window = windows;
    } else if (s.view === 'labs') {
      rules.lab = ['first', 'hits'];
    } else if (s.view === 'first') {
      rules.choice = ['match', 'wiki'];
      if (s.choice === 'wiki') rules.both = bits;
    } else if (s.view === 'api') {
      Object.assign(rules, {
        lens: ['0', '1', '2'], basis: bits, tab: bits, order: bits,
        reversals: bits, metric: ['0', '1', '2'],
        detail: ['none', 'article', 'guide', 'source', ...topics.map(t => t.topic)],
      });
    }
    const point = axis(s);
    if (point) rules[point[1]] = point[2];
    if (s.view === 'labs') rules.tables = ['00', '01', '10', '11'];
    else if (point || s.view === 'chat') rules.tables = bits;
    return rules;
  }

  function encode(s) {
    const params = new URLSearchParams();
    for (const [key, valid] of Object.entries(fields(s))) {
      const value = key === 'edition' ? edition : String(s[key]);
      if (!valid.includes(value)) throw new Error('Invalid reading field: ' + key);
      params.set(key, value);
    }
    return '#' + params;
  }

  function parse(hash) {
    if (!hash.startsWith('#') || hash.length > 1024) return null;
    const params = new URLSearchParams(hash.slice(1));
    const s = Object.fromEntries(params);
    const rules = fields(s);
    if (params.size !== Object.keys(rules).length ||
        !Object.entries(rules).every(([key, allowed]) => allowed.includes(s[key]))) return null;
    return s;
  }
  return {axis, encode, parse};
}
if (typeof module !== 'undefined') module.exports = viewLinks;
