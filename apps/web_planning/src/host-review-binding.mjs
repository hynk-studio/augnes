// The ordered prefix is also the original Palmer v1 preimage. Only its digest
// needs to leave the project for a recording review.
export async function reviewChallenge(format, target, evidence) {
  const {origin,workspace_id,project_id,work_id,revision,fingerprint} = target;
  const basis = [format,origin,workspace_id,project_id,work_id,revision,fingerprint,...evidence];
  const hash = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(basis)));
  return 'sha256:' + Array.from(new Uint8Array(hash),byte => byte.toString(16).padStart(2,'0')).join('');
}
