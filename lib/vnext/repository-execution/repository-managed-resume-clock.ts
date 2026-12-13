import type Database from "better-sqlite3";
import { readAutonomyRunLedgerRecord, updateAutonomyRunLedgerFields } from "@/lib/autonomy/runner-ledger";
import {
  transitionRepositoryManagedResumeAttemptInsideTransactionV01,
  transitionRepositoryManagedResumeRuntimeClaimInsideTransactionV01,
} from "@/lib/vnext/persistence/repository-execution-store";
import type {
  RepositoryManagedResumeAttemptV01,
  RepositoryManagedResumeRuntimeClaimV01,
} from "@/types/vnext/repository-managed-resume";

export function resumeClockOrderedV01(
  attempt: RepositoryManagedResumeAttemptV01,
  claim: RepositoryManagedResumeRuntimeClaimV01 | null,
  observedAt: string,
): boolean {
  const now = Date.parse(observedAt);
  return now >= Date.parse(attempt.admitted_at) &&
    now >= Date.parse(attempt.updated_at) &&
    (!attempt.provider_invocation_started_at || now >= Date.parse(attempt.provider_invocation_started_at)) &&
    (!claim || (now >= Date.parse(claim.claimed_at) && now >= Date.parse(claim.updated_at)));
}

// Keep the last ordered timestamps and the actual, earlier observation separate.
// Commit this in the same transaction that refused the transition. Never infer
// a provider invocation, settlement, retry or new grant from a clock rollback.
export function reconcileManagedResumeInsideTransactionV01(
  db: Database.Database,
  attempt: RepositoryManagedResumeAttemptV01,
  claim: RepositoryManagedResumeRuntimeClaimV01 | null,
  observedAt: string,
): void {
  const ordered = resumeClockOrderedV01(attempt, claim, observedAt);
  const run = readAutonomyRunLedgerRecord(attempt.run_id, { db });
  // Launch and controller cleanup can both report the same refusal.
  if (attempt.attempt_state === "reconciliation_required" && claim?.claim_lifecycle === "released" &&
    run?.metadata.repository_resume_attempt_fingerprint === attempt.attempt_fingerprint &&
    run.metadata.reconciliation_required === true
  ) return;
  if (
    !run || run.metadata.repository_resume_attempt_fingerprint !== attempt.attempt_fingerprint ||
    attempt.attempt_state === "settled" ||
    !transitionRepositoryManagedResumeAttemptInsideTransactionV01(db, {
      attempt_fingerprint: attempt.attempt_fingerprint,
      from: [attempt.attempt_state],
      to: "reconciliation_required",
      updated_at: ordered ? observedAt : attempt.updated_at,
    })
  ) throw new Error("repository_managed_resume_attempt_drift");
  if (claim && (claim.claim_lifecycle === "claimed" || claim.claim_lifecycle === "invocation_started") &&
    !transitionRepositoryManagedResumeRuntimeClaimInsideTransactionV01(db, {
      attempt_fingerprint: attempt.attempt_fingerprint,
      claim_revision: claim.claim_revision,
      runtime_instance_fingerprint: claim.runtime_instance_fingerprint,
      runtime_generation_fingerprint: claim.runtime_generation_fingerprint,
      from: claim.claim_lifecycle,
      to: "released",
      updated_at: ordered ? observedAt : claim.updated_at,
    })
  ) throw new Error("repository_managed_resume_claim_drift");
  const finished = ["completed", "failed", "cancelled", "timed_out"].includes(run.status);
  if (finished && ordered) return;
  updateAutonomyRunLedgerFields(run.run_id, {
    ...(!finished && {
      status: "paused" as const,
      stop_reason: "native_host_reconciliation_required",
    }),
    ...(ordered && { updated_at: observedAt }),
    metadata: {
      ...run.metadata,
      reconciliation_required: true,
      public_reason: ordered ? "repository_resume_attempt_ambiguous" : "repository_resume_clock_regressed",
      ...(!ordered && { repository_resume_clock_regression_observed_at: observedAt }),
    },
  }, { db });
}
