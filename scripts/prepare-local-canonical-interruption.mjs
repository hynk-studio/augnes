import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readVerificationSelection, selectionDigest } from './canonical-verification-selection.mjs';
import { AUTHORIZED_GITHUB_REPOSITORY, createGitHubObserverAuthorizationTransport } from './github-main-branch-transport.mjs';
import { inspectAttemptHistory } from './local-canonical-attempts.mjs';
import { collectRepositoryIdentity, runGit } from './local-canonical-environment.mjs';
import { INTERRUPTION_BOOT_SCHEMA, INTERRUPTION_SCHEMA, interruptionGrantText } from './local-canonical-interruption-authority.mjs';
import { inspectInterruptionWitness, inspectPriorBootInterruptionWitness } from './local-canonical-interruption-witness.mjs';
import { admitVerificationContext, verificationAnchorRoot } from './local-canonical-verification-context.mjs';
import { admitAndResolveVerificationPlan, buildPhasePlan } from './run-local-canonical-verification.mjs';

// Work from the prospective candidate. Printing a proposal cannot reserve or spend a grant.
try {
  const { values } = parseArgs({ options: {
    'pull-request': { type: 'string' }, 'previous-checkout': { type: 'string' },
    'maximum-total-attempts': { type: 'string' }, selection: { type: 'string' },
    mode: { type: 'string', default: 'changed' },
  } });
  const number = Number(values['pull-request']);
  const maximum = Number(values['maximum-total-attempts']);
  const predecessorRoot = values['previous-checkout'];
  if (!Number.isSafeInteger(number) || number <= 0 || !Number.isSafeInteger(maximum) || maximum <= 0 ||
      (predecessorRoot !== undefined && !path.isAbsolute(predecessorRoot)) || !['changed', 'full'].includes(values.mode) ||
      (values.mode === 'full' && values.selection)) throw new Error('Expected --pull-request NUMBER --maximum-total-attempts NUMBER [--previous-checkout ABSOLUTE_PATH] [--mode changed|full] [--selection FILE]');
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const context = admitVerificationContext({ repositoryRoot, kind: 'isolated-worktree' });
  const anchorRoot = verificationAnchorRoot(context);
  const identity = collectRepositoryIdentity(repositoryRoot, { verificationContext: context });
  const pr = await createGitHubObserverAuthorizationTransport(number).pullRequest();
  if (pr.number !== number || pr.state !== 'open' || pr.base?.repo?.full_name !== AUTHORIZED_GITHUB_REPOSITORY || pr.base.ref !== 'main' ||
      pr.head?.repo?.full_name !== AUTHORIZED_GITHUB_REPOSITORY || identity.worktree_dirty || !identity.detached ||
      identity.head_sha !== pr.head.sha) throw new Error('Use a clean detached worktree at the open pull request head');
  const history = inspectAttemptHistory({ anchorRoot, repositoryRoot, branch: pr.head.ref });
  if (history.restricted_history) throw new Error('This attempt has a separate authorization contract.');
  if (history.completion_present) throw new Error('The predecessor has a completion. Reconcile its original receipt.');
  if (history.consumed_attempts >= maximum) throw new Error('The proposed cumulative budget has no remaining attempts');
  const subject = { anchorRoot, repositoryRoot, previous: history.previous };
  let boundary;
  if (predecessorRoot === undefined) {
    const witness = inspectPriorBootInterruptionWitness(subject);
    boundary = { schema: INTERRUPTION_BOOT_SCHEMA, prior_boot_seconds: witness.prior_boot_seconds,
      anchor_fingerprint: witness.anchor_fingerprint };
  } else {
    const witness = inspectInterruptionWitness({ ...subject, predecessorRoot });
    boundary = { schema: INTERRUPTION_SCHEMA, prior_checkout_fingerprint: witness.checkout_fingerprint };
  }
  const selection = values.selection ? readVerificationSelection(values.selection) : null;
  const baseSha = pr.base.sha, headSha = pr.head.sha;
  const { plan, integrationBase } = await admitAndResolveVerificationPlan({ mode: values.mode, baseSha, headSha, root: repositoryRoot, selection });
  if (integrationBase?.status !== 'admitted' || !['full-canonical', 'owner-targeted'].includes(plan.selected_plan))
    throw new Error('The target has no admitted deciding verification plan');
  const phases = buildPhasePlan({ mode: values.mode, selectedPlan: plan.selected_plan, baseSha, headSha,
    browserPhaseIds: plan.planner_browser_phase_ids, targetedPhaseIds: plan.planner_targeted_phase_ids, selection: plan.verification_selection });
  const proof = { ...boundary, kind: 'interruption_successor', pull_request: number, branch: pr.head.ref,
    base: baseSha, head: headSha, tree: runGit(repositoryRoot, ['rev-parse', 'HEAD^{tree}']).trim(),
    selection_sha256: plan.verification_selection ? selectionDigest(plan.verification_selection) : null,
    phase_ids: phases.map(phase => phase.id), prior_family_id: history.family_id, prior_number: history.number,
    prior_attempt_id: history.attempt_id, prior_reservation_sha256: history.prior_reservation_sha256,
    consumed_attempts: history.consumed_attempts,
    maximum_total_attempts: maximum, grant_comment_id: null };
  const grant = interruptionGrantText(proof);
  console.log(JSON.stringify(proof, null, 2));
  console.error(grant);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
