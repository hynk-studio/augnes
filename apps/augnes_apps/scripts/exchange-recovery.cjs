// Shared by the private Web clients and file-exchange CLI.
function exchangeScopeMatches(result, scope, body) {
  const seen = result?.receipt_scope;
  return !!seen && seen.workspace_id === scope.workspace_id && seen.project_id === scope.project_id &&
    seen.work_id === scope.work_id && seen.grant_id === (scope.grant_id ?? null) && seen.request_key === body.request_key;
}

// null means the store has not established whether another write is safe.
function exchangeRetryAllowed(result, scope, body) {
  if (result?.outcome !== 'unknown' || !exchangeScopeMatches(result, scope, body) ||
      result.replay_protection !== 'retained_work_revision' || typeof result.retry_allowed !== 'boolean' ||
      !Number.isSafeInteger(result.head?.revision) || !/^sha256:[0-9a-f]{64}$/.test(result.head.fingerprint)) return null;
  return result.retry_allowed && result.head.revision === body.expected.revision && result.head.fingerprint === body.expected.fingerprint;
}

function sameExchangeRef(a, b) {
  return a === null || b === null ? a === b : !!a && !!b &&
    a.work_id === b.work_id && a.revision === b.revision && a.fingerprint === b.fingerprint;
}

function sameExchangeMarker(item, marker) {
  return item?.request_key === marker.request_key && item.expected?.revision === marker.expected.revision &&
    item.expected.fingerprint === marker.expected.fingerprint && sameExchangeRef(item.basis, marker.basis) &&
    item.kind === marker.kind && item.message === marker.message.trim() && item.next_action === marker.next_action.trim() &&
    Array.isArray(item.files) && item.files.length === marker.files.length &&
    item.files.every((file, i) => ['name', 'bytes', 'digest', 'media_type'].every(key => file?.[key] === marker.files[i][key]));
}

function exchangeItemMatches(item, scope, body) {
  return item?.ref?.work_id === scope.work_id && item.ref.revision === body.expected.revision + 1 &&
    /^sha256:[0-9a-f]{64}$/.test(item.ref.fingerprint) && (item.contributor?.grant_id ?? null) === (scope.grant_id ?? null) &&
    (!item.contributor || (!item.contributor.project && /^sha256:[0-9a-f]{64}$/.test(item.contributor.principal_ref))) &&
    sameExchangeMarker(item, body);
}

if (typeof module !== 'undefined') module.exports = { exchangeScopeMatches, exchangeRetryAllowed, exchangeItemMatches };
