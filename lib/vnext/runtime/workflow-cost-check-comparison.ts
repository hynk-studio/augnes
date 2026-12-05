import type { ExternalRefV01 } from "@/types/vnext/external-ref";
import { AUTHORED_SUCCESSOR_CONTEXT_V01, AUTHORED_SUCCESSOR_TASK_V01 } from "@/types/vnext/project-work-initialization";
import type { ProjectRunCheckComparisonV01, ProjectRunCheckObservationV01 } from "@/types/vnext/project-run-result";
import type { RunReceiptV01 } from "@/types/vnext/run-receipt";
import {
  WORKFLOW_COST_CHECK_RUN_REF, workflowCostCheckRunFingerprint, workflowCostSelectionFromPacket,
  type WorkflowCostSelection,
} from "../native-host/workflow-cost-verification-adapter";
import { canonicalizeProtocolValueV01 as canonical } from "../protocol-primitives";
import { WORKFLOW_COST_ADAPTER, WORKFLOW_COST_CHECKS, WORKFLOW_COST_PROFILE } from "../workflow-cost-verifier";
import { WORKFLOW_COST_VERIFIER_SOURCE } from "../workflow-cost-verifier-identity";
import type { ProjectRunResultSourceBindingV01 as Binding } from "./project-run-result-read-model";

const digest = /^sha256:[a-f0-9]{64}$/u;
const runtimeLabel = /^node\/[\w.+-]+ v8\/[\w.+-]+ [a-z0-9]+\/[a-z0-9_]+$/u;
type Group = ProjectRunCheckComparisonV01["rows"][number]["group"];

function singleRef(refs: ExternalRefV01[], type: string) {
  const matches = refs.filter(ref => ref.ref_type === type);
  return matches.length === 1 ? matches[0] : undefined;
}

function fixedRun({ run, receipt }: Binding) {
  const meta = run?.metadata;
  return meta?.adapter_version === WORKFLOW_COST_ADAPTER && meta.capability_version === WORKFLOW_COST_PROFILE &&
    meta.adapter_execution_profile === "deterministic_zero_model" && meta.adapter_provider_egress === "forbidden" &&
    meta.terminal_receipt_persisted === true && meta.reconciliation_required === false &&
    meta.run_receipt_id === receipt.receipt_id && meta.run_receipt_fingerprint === receipt.integrity.fingerprint;
}

// Match the retained immediate predecessor in both the admitted packet and the run's lineage.
// An arbitrary selected evidence note or a prior result in the same project is insufficient.
function predecessorRef({ run, packet, receipt }: Binding): ExternalRefV01 | null {
  if (run?.metadata.packet_lineage_kind !== "authored_successor_task" ||
      !packet?.compatibility.source_contracts.includes(AUTHORED_SUCCESSOR_CONTEXT_V01)) return null;
  const entries = packet.selected_context.filter(entry => entry.entry_id.startsWith("successor-predecessor:"));
  const entry = entries[0];
  const ref = entry?.external_ref;
  const lineage = singleRef(receipt.external_refs.filter(ref => ref.compatibility_namespace === AUTHORED_SUCCESSOR_TASK_V01), "run_receipt");
  if (entries.length !== 1 || entry?.entry_kind !== "evidence_ref" || entry.trust_class !== "direct_local_observation" ||
      ref?.ref_type !== "run_receipt" || ref.trust_class !== "direct_local_observation" ||
      !digest.test(ref.source_ref ?? "") || entry.source_ref !== ref.source_ref ||
      entry.entry_id !== `successor-predecessor:${ref.external_id}` || !lineage || canonical(lineage) !== canonical(ref)) return null;
  return ref;
}

function profileRef(ref: ExternalRefV01 | undefined | null) {
  return ref?.compatibility_namespace === WORKFLOW_COST_PROFILE && ref.trust_class === "direct_local_observation";
}

function reportRef(receipt: RunReceiptV01) {
  const ref = singleRef(receipt.artifact_refs, "workflow_cost_candidate_report");
  return profileRef(ref) && digest.test(ref?.source_ref ?? "") ? ref : undefined;
}

interface ExecutionBasis {
  selection: WorkflowCostSelection;
  physicalRoot: string;
  runtime: string;
}

function readBasis(binding: Binding, predecessor: ExternalRefV01 | null): ExecutionBasis | null {
  const { receipt, packet, run } = binding;
  if (!packet || !run || receipt.execution.status !== "completed" || receipt.execution.basis !== "observed" ||
      receipt.host_ref?.external_id !== WORKFLOW_COST_ADAPTER || receipt.host_ref.ref_type !== "native_host_adapter" ||
      !profileRef(receipt.host_ref) || receipt.host_ref.source_ref !== WORKFLOW_COST_VERIFIER_SOURCE ||
      receipt.reporter_ref.ref_type !== "native_host_orchestrator" || receipt.reporter_ref.trust_class !== "direct_local_observation" ||
      (run.metadata.packet_lineage_kind === "authored_successor_task" && !predecessor)) return null;
  let selection: WorkflowCostSelection;
  try { selection = workflowCostSelectionFromPacket(packet); } catch { return null; }
  const physicalRoot = run.metadata.root_physical_identity_fingerprint;
  const basis = singleRef(receipt.artifact_refs, "workflow_cost_input_basis");
  const report = reportRef(receipt);
  const observations = receipt.capability_coverage.filter(entry => entry.capability === WORKFLOW_COST_CHECK_RUN_REF);
  const proof = observations.length === 1 && observations[0]?.coverage_level === "observed" ? observations[0].source_ref : null;
  if (typeof physicalRoot !== "string" || !digest.test(physicalRoot) || run.metadata.root_fingerprint !== selection.root ||
      !profileRef(basis) || basis?.external_id !== selection.basis.path || basis.source_ref !== selection.basis.digest ||
      !report || report.external_id !== selection.report.path || report.source_ref !== selection.report.digest ||
      proof?.ref_type !== WORKFLOW_COST_CHECK_RUN_REF || !profileRef(proof) || !runtimeLabel.test(proof.external_id) ||
      proof.source_ref !== workflowCostCheckRunFingerprint(packet, receipt.run_id, selection, physicalRoot, proof.external_id, predecessor)) return null;
  return { selection, physicalRoot, runtime: proof.external_id };
}

function compareBasis(before: ExecutionBasis | null, after: ExecutionBasis | null): ProjectRunCheckComparisonV01["basis"] {
  const target = before && after && before.selection.report.path === after.selection.report.path ? after.selection.report.path : null;
  let reason: string;
  if (!before || !after) reason = "One or both runs lack an exact record of the checker, runtime, or selected files.";
  else if (before.runtime !== after.runtime) reason = "The recorded runtimes differ.";
  else if (before.selection.root !== after.selection.root || before.physicalRoot !== after.physicalRoot) reason = "The runs used different project roots.";
  else if (!target) reason = "The selected reports have different paths.";
  else if (canonical(before.selection.basis) !== canonical(after.selection.basis)) reason = "The selected numeric input changed.";
  else return { status: "matched", target, reason: `Both runs used the same checker, numeric input, project root, report path, and runtime (${after.runtime}).` };
  return { status: "not_comparable", target, reason };
}

function readCheck(receipt: RunReceiptV01, id: string): { value: ProjectRunCheckObservationV01; bound: boolean } {
  const checks = receipt.checks.filter(check => check.check_id === id);
  const skipped = receipt.skipped_checks.filter(check => check.check_id === id);
  if (checks.length + skipped.length > 1) return {
    value: { status: "unknown", basis: null, detail: "The receipt contains more than one entry for this check." }, bound: false,
  };
  const check = checks[0];
  if (check) {
    const observedOutcome = check.status === "passed" || check.status === "failed";
    const bound = !observedOutcome || (check.required && check.basis === "observed" && check.source_refs.length === 1 &&
      canonical(check.source_refs[0]) === canonical(receipt.reporter_ref));
    return { value: { status: check.status, detail: check.summary, basis: check.basis }, bound };
  }
  const skip = skipped[0];
  return { value: skip ? { status: "skipped", detail: skip.reason, basis: skip.basis } : { status: "missing", detail: null, basis: null }, bound: true };
}

function groupChecks(before: ReturnType<typeof readCheck>, after: ReturnType<typeof readCheck>, matched: boolean): Group {
  if (!matched || !before.bound || !after.bound) return "not_comparable";
  const old = before.value.status, next = after.value.status;
  if ((old !== "passed" && old !== "failed") || (next !== "passed" && next !== "failed")) return "unobserved";
  if (old === "failed") return next === "passed" ? "recovered" : "persistent_failure";
  return next === "passed" ? "still_passing" : "new_failure";
}

/** A read-only view of two exact original receipts, limited to the fixed verifier's own checks. */
export function readWorkflowCostCheckComparison(
  after: Binding, readReceipt: (receiptId: string) => Binding, inspectorHref: (receipt: RunReceiptV01) => string,
): ProjectRunCheckComparisonV01 | undefined {
  if (!fixedRun(after)) return;
  const ref = predecessorRef(after);
  if (!ref || ref.external_id === after.receipt.receipt_id) return;
  let before: Binding;
  try { before = readReceipt(ref.external_id); } catch { return; } // An unreadable predecessor leaves the current result available.
  if (!fixedRun(before) || before.receipt.receipt_id !== ref.external_id || before.receipt.integrity.fingerprint !== ref.source_ref ||
      before.receipt.workspace_id !== after.receipt.workspace_id || before.receipt.project_id !== after.receipt.project_id) return;
  const basis = compareBasis(readBasis(before, predecessorRef(before)), readBasis(after, ref));
  const source = (receipt: RunReceiptV01) => ({ receipt_id: receipt.receipt_id, receipt_fingerprint: receipt.integrity.fingerprint,
    inspector_href: inspectorHref(receipt), source_digest: reportRef(receipt)?.source_ref ?? null });
  return {
    before: source(before.receipt), after: source(after.receipt), basis,
    rows: WORKFLOW_COST_CHECKS.map(check_id => {
      const old = readCheck(before.receipt, check_id), next = readCheck(after.receipt, check_id);
      return { check_id, before: old.value, after: next.value, group: groupChecks(old, next, basis.status === "matched") };
    }),
  };
}
