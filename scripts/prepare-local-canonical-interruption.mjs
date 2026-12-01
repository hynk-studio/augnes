import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { readVerificationSelection, selectionDigest } from './canonical-verification-selection.mjs';
import { AUTHORIZED_GITHUB_REPOSITORY, createGitHubObserverAuthorizationTransport,
  GITHUB_TRANSPORT_TIMEOUT_MS, GITHUB_TRANSPORT_MAX_BYTES } from './github-main-branch-transport.mjs';
import { assertCorrectionTask, inspectAttemptHistory } from './local-canonical-attempts.mjs';
import { collectRepositoryIdentity, runGit } from './local-canonical-environment.mjs';
import { assertTaskCapacity, checkPullRequestTarget, INTERRUPTION_BOOT_SCHEMA, INTERRUPTION_SCHEMA,
  interruptionGrantText, verificationTask } from './local-canonical-interruption-authority.mjs';
import { inspectInterruptionWitness, inspectPriorBootInterruptionWitness } from './local-canonical-interruption-witness.mjs';
import { admitVerificationContext, verificationAnchorRoot } from './local-canonical-verification-context.mjs';
import { admitAndResolveVerificationPlan, buildPhasePlan } from './run-local-canonical-verification.mjs';

// Use a verifier-only GET. The shared transport and its existing callers do
// not acquire any new API surface or runtime dependency.
export function observeAssociatedPullRequests(commit) {
  if (!/^[a-f0-9]{40}$/u.test(commit ?? "")) throw new Error("Invalid predecessor commit");
  try {
    return JSON.parse(execFileSync("gh", ["api", `repos/${AUTHORIZED_GITHUB_REPOSITORY}/commits/${commit}/pulls`,
      "--hostname", "github.com", "--method", "GET", "--header", "Cache-Control: no-cache"], {
      encoding:"utf8", timeout:GITHUB_TRANSPORT_TIMEOUT_MS, maxBuffer:GITHUB_TRANSPORT_MAX_BYTES,
      stdio:["ignore", "pipe", "pipe"],
    }));
  } catch {
    throw Object.assign(new Error("GitHub predecessor PR association could not be observed"), {code:"github_predecessor_pr_unavailable"});
  }
}

// Preparation observes the same target and predecessor for both admission formats.
// Only the family reservation consumes an invocation.
export function prepareVerificationTask({ anchorRoot, repositoryRoot, identity, pr, target, previousCheckout, taskScope = null, legacy = false, sourceCorrection = null, associatedPullRequests = null }) {
  // The ordinary integration-base contract verifies the declared range. An
  // older comment-bound grant also requires the PR's current base SHA.
  checkPullRequestTarget(pr, target.pull_request, legacy ? target.base : null, target.head, identity.branch ?? null);
  if (identity.worktree_dirty || identity.head_sha !== target.head || (previousCheckout != null && !path.isAbsolute(previousCheckout)))
    throw new Error('Use the clean worktree for the open pull request');
  const scope = { ...target, branch:pr.head.ref, tree:runGit(repositoryRoot, ['rev-parse', 'HEAD^{tree}']).trim() };
  const history = inspectAttemptHistory({ anchorRoot, repositoryRoot, branch:scope.branch, allowMissing:true });
  const task = verificationTask(scope, taskScope ?? (sourceCorrection ? 'exact' : history?.verification_task?.scope ?? 'exact'));
  if (sourceCorrection) {
    if (legacy || previousCheckout != null || !history?.completion_present || history.restricted_history ||
        history.attempt_id !== sourceCorrection.prior_attempt_id || sourceCorrection.branch !== scope.branch ||
        sourceCorrection.head !== scope.head || sourceCorrection.tree !== scope.tree)
      throw new Error('The correction needs its settled predecessor and current PR target');
    const previous = history.previous;
    const finish = (predecessorPr = null) => {
      assertCorrectionTask(history.verification_task, history.consumed_attempts, task, sourceCorrection, previous, predecessorPr);
      return { branch:scope.branch, task, predecessorPr };
    };
    if (history.verification_task || !associatedPullRequests) return finish();
    // GitHub establishes the old head's PR association, not permission. The
    // explicit current task supplies that; no old reservation is rewritten.
    return Promise.resolve(associatedPullRequests(previous.head)).then(rows => {
      const associated = Array.isArray(rows) && rows.some(row => row?.number === pr.number &&
        row.base?.ref === "main" && row.base?.repo?.full_name === AUTHORIZED_GITHUB_REPOSITORY &&
        row.head?.ref === scope.branch && row.head?.repo?.full_name === AUTHORIZED_GITHUB_REPOSITORY);
      return finish(associated ? {source:"github-associated-pull-request", repository:AUTHORIZED_GITHUB_REPOSITORY,
        pull_request:scope.pull_request, branch:scope.branch, head:previous.head} : null);
    });
  }
  if (!history && !legacy && previousCheckout == null) return { branch:scope.branch, task };
  if (!history || !identity.detached || history.restricted_history || history.completion_present)
    throw new Error('A detached successor needs the latest ordinary reservation without a completion');
  if (!legacy) {
    const prior = history.verification_task;
    if (!prior || prior.scope !== task.scope || prior.target_sha256 !== task.target_sha256 ||
        (scope.maximum_total_attempts !== null && scope.maximum_total_attempts !== prior.maximum_total_attempts))
      throw new Error('This target or allowance is outside the recorded verification task');
    scope.maximum_total_attempts = prior.maximum_total_attempts;
  }
  assertTaskCapacity(history.verification_task, history.consumed_attempts);
  assertTaskCapacity(scope, history.consumed_attempts);
  const subject = { anchorRoot, repositoryRoot, previous:history.previous };
  let boundary;
  if (previousCheckout == null) {
    const witness = inspectPriorBootInterruptionWitness(subject);
    boundary = { schema:INTERRUPTION_BOOT_SCHEMA, prior_boot_seconds:witness.prior_boot_seconds, anchor_fingerprint:witness.anchor_fingerprint };
  } else {
    const witness = inspectInterruptionWitness({ ...subject, predecessorRoot:previousCheckout });
    boundary = { schema:INTERRUPTION_SCHEMA, prior_checkout_fingerprint:witness.checkout_fingerprint };
  }
  return { proof:{ ...boundary, kind:'interruption_successor', ...scope, prior_family_id:history.family_id, prior_number:history.number,
    prior_attempt_id:history.attempt_id, prior_reservation_sha256:history.prior_reservation_sha256,
    consumed_attempts:history.consumed_attempts, ...(legacy ? { grant_comment_id:null } : { authority:'task' }) } };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) try {
  const { values } = parseArgs({ options:{
    'pull-request':{type:'string'}, 'previous-checkout':{type:'string'}, 'maximum-total-attempts':{type:'string'},
    selection:{type:'string'}, mode:{type:'string',default:'changed'},
  } });
  const number = Number(values['pull-request']), maximum = Number(values['maximum-total-attempts']);
  if (!Number.isSafeInteger(maximum) || maximum < 1 || !['changed', 'full'].includes(values.mode) ||
      (values.mode === 'full' && values.selection)) throw new Error('Expected --pull-request NUMBER --maximum-total-attempts NUMBER [--previous-checkout PATH] [--mode changed|full] [--selection FILE]');
  const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const context = admitVerificationContext({ repositoryRoot, kind:'isolated-worktree' });
  const identity = collectRepositoryIdentity(repositoryRoot, { verificationContext:context });
  const pr = await createGitHubObserverAuthorizationTransport(number).pullRequest();
  const baseSha = pr.base.sha, headSha = pr.head.sha, mode = values.mode;
  const selection = values.selection ? readVerificationSelection(values.selection) : null;
  const { plan, integrationBase } = await admitAndResolveVerificationPlan({ mode, baseSha, headSha, root:repositoryRoot, selection });
  if (integrationBase?.status !== 'admitted' || !['full-canonical', 'owner-targeted'].includes(plan.selected_plan))
    throw new Error('The target has no admitted deciding verification plan');
  const phases = buildPhasePlan({ mode, selectedPlan:plan.selected_plan, baseSha, headSha,
    browserPhaseIds:plan.planner_browser_phase_ids, targetedPhaseIds:plan.planner_targeted_phase_ids, selection:plan.verification_selection });
  const { proof } = prepareVerificationTask({ anchorRoot:verificationAnchorRoot(context), repositoryRoot, identity, pr,
    target:{ pull_request:number, base:baseSha, head:headSha, phase_ids:phases.map(phase => phase.id),
      selection_sha256:plan.verification_selection ? selectionDigest(plan.verification_selection) : null, maximum_total_attempts:maximum },
    previousCheckout:values['previous-checkout'], legacy:true });
  console.log(JSON.stringify(proof, null, 2));
  console.error(interruptionGrantText(proof));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
