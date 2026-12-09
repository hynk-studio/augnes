import {matchesPublishedHostReview} from '../../apps/web_planning/src/palmer-review-basis.mjs';

const scopes = ['all', '2007', '2008', '2009', 'synthetic-sex'];
// The fifth comparison is the single public-fixture edit in palmer.py.
const hypotheticalEdition = '1b05c33bf4ef4b4dcf92b182f6c85510c45441089a4b93ca84675d0713c55089';
const statusLabels = {
  supported: 'Supported in this scope',
  counterexample: 'Counterexample in this scope',
  undetermined: 'Undetermined in this scope',
};
const actionLabels = {
  carry: 'Reuse the cited numerical support',
  recheck: 'Recheck the affected citations',
  review_scope: 'Assess this survey scope separately',
};

function compatible(review, comparison) {
  if (!matchesPublishedHostReview(review) || comparison?.source_sha256 !== review.source.sha256 ||
      comparison.method_revision !== review.method_revision || comparison.baseline_year !== null ||
      !Array.isArray(comparison.views) || comparison.views.length !== scopes.length) return false;
  const evidence = review.evidence.map(row => row.id);
  return scopes.every(key => {
    const view = comparison.views.find(item => item?.key === key);
    const year = ['all', 'synthetic-sex'].includes(key) ? null : key;
    if (!view || view.year !== year || view.target_sha256 !== (key === 'synthetic-sex' ? hypotheticalEdition : review.source.sha256) ||
        typeof view.label !== 'string' || typeof view.reason !== 'string' ||
        !Array.isArray(view.carry) || !Array.isArray(view.recheck) || !Array.isArray(view.claims) ||
        view.claims.length !== review.claims.length) return false;
    const assignments = [...view.carry, ...view.recheck];
    return assignments.length === evidence.length && evidence.every(id => assignments.includes(id)) &&
      review.claims.every(claim => {
        const item = view.claims.find(value => value?.id === claim.id);
        const changed = claim.evidence_ids.filter(id => view.recheck.includes(id));
        const action = year ? 'review_scope' : changed.length ? 'recheck' : 'carry';
        return item && Object.hasOwn(statusLabels, item.status) && typeof item.reason === 'string' &&
          item.action === action && Array.isArray(item.changed_evidence) && item.changed_evidence.length === changed.length &&
          changed.every(id => item.changed_evidence.includes(id));
      });
  });
}

function element(tag, text) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  return item;
}

// The caller supplies the public review returned by the Workbench's verified
// saved-attachment reader. No Work fields, fetch, persistence or form inputs.
export function mountWorkbenchComparison(container, review, comparison) {
  const panel = element('details');
  panel.dataset.yearComparison = '';
  panel.append(element('summary', 'Compare survey years and a hypothetical edit · research prototype'));
  container.append(panel);
  if (!compatible(review, comparison)) {
    panel.append(element('p', 'Comparison unavailable. The survey results must match this verified review, its source edition and its method.'));
    return;
  }

  const controls = element('div');
  controls.setAttribute('role', 'group');
  controls.setAttribute('aria-label', 'Comparison with the saved all-years review');
  const result = element('section');
  result.setAttribute('aria-live', 'polite');
  const buttons = new Map();

  function select(view) {
    for (const [key, button] of buttons) button.setAttribute('aria-pressed', String(key === view.key));
    result.replaceChildren(element('h4', view.key === 'all' ? 'Saved all-years scope' : 'Saved all years compared with ' + view.label),
      element('p', view.reason));
    for (const [label, ids] of [['Measurements that carry over', view.carry], ['Measurements to recheck', view.recheck]]) {
      const line = element('p');
      line.append(element('strong', label + ' (' + ids.length + ')'), document.createTextNode(' · ' + (ids.join(', ') || 'None')));
      result.append(line);
    }
    for (const outcome of view.claims) {
      const claim = review.claims.find(item => item.id === outcome.id);
      const article = element('div');
      article.dataset.claim = claim.id;
      article.dataset.status = outcome.status;
      article.dataset.action = outcome.action;
      article.append(element('p', claim.after), element('strong', actionLabels[outcome.action]),
        element('p', statusLabels[outcome.status] + ' · ' + outcome.reason));
      if (outcome.changed_evidence.length) article.append(element('p', 'Changed citations · ' + outcome.changed_evidence.join(', ')));
      result.append(article);
    }
    const identity = element('details');
    identity.append(element('summary', 'Comparison source and method'), element('p', 'Saved Palmer CSV SHA-256 · ' + review.source.sha256),
      element('p', 'Compared CSV SHA-256 · ' + view.target_sha256), element('p', 'Method · ' + review.method_revision));
    result.append(identity);
    result.dataset.scope = view.key;
  }

  for (const key of scopes) {
    const view = comparison.views.find(item => item.key === key);
    const button = element('button', view.label);
    button.type = 'button';
    button.dataset.scopeChoice = key;
    button.addEventListener('click', () => select(view));
    controls.append(button);
    buttons.set(key, button);
  }
  panel.append(controls, result);
  select(comparison.views.find(view => view.key === 'all'));
}
