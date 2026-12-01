import { execFileSync } from 'node:child_process';

const marker = 'scripts/local-canonical-legacy-admission.mjs';
const fail = code => { throw Object.assign(new Error(code), { code }); };

// Compare GitHub issuance with the first adoption of this policy on main.
// The candidate's own timestamp, checkout and proposed integration base do
// not set the deadline. Historical receipt readers never call this function.
export function assertExistingLegacyGrant(repositoryRoot, currentMain, issuedAt) {
  if (!/^[0-9a-f]{40}$/u.test(currentMain ?? '') || !Number.isFinite(Date.parse(issuedAt)))
    fail('legacy_commission_authority_unavailable');
  const git = args => execFileSync('git', ['--no-replace-objects', ...args], {
    cwd: repositoryRoot, encoding: 'utf8', timeout: 15_000, stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
  if (git(['rev-parse', '--is-shallow-repository']) !== 'false') fail('legacy_commission_adoption_unavailable');
  const times = git(['log', '--first-parent', '--diff-merges=first-parent', '--diff-filter=A', '--format=%ct',
    currentMain, '--', marker]).split('\n');
  if (times.length === 1 && times[0] === '') return; // main predates adoption.
  const adoption = Number(times.at(-1));
  if (!Number.isSafeInteger(adoption) || adoption <= 0) fail('legacy_commission_adoption_unavailable');
  if (Date.parse(issuedAt) >= adoption * 1000) fail('qualification_route_retired');
}
