"use client";

import type { ProjectSelectionRevision } from "@/lib/vnext/project-selection";

import type { WorkComposerDraft } from "./work-composer-draft";
import { useWorkPreparationDeparture, useWorkPreparationLifetime } from "./work-preparation-departure";
import { readWorkExpectationDraft, workExpectationScopeKey } from "./work-expectation-draft";
import { ProjectClientScopeProvider, useProjectClientFetch, useProjectClientScope } from "./project-client-scope";
import { RetainedReviewLookupPanel } from "./retained-review-lookup";
import { CurrentWorkSourceComparison, CurrentWorkSourceExcerpt } from "./current-work-source-comparison";
import { WorkConditionPreview, WorkDecisionCriteria } from "./decision-criteria";
import { REVIEW_LOOKUP_NOTE_MARKER } from "@/types/vnext/review-lookup";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
} from "react";

import {
  AIWorkplaneShell,
  type AIWorkplaneShellStateV01,
} from "@/components/workbench/ai-workplane/ai-workplane-shell";
import { useProjectGuideBriefV02 } from "@/components/guide/use-project-guide-brief-v0-2";
import { ProductShell } from "@/components/product-shell";
import { projectClientHref } from "@/lib/vnext/project-client-href";
import { createRunResultReviewHrefV01 } from "@/lib/vnext/ai-workplane-review-href";
import { DelegatedWorkPanel } from "@/components/delegated-work/delegated-work-panel";
import { useDelegatedCodexWorkV01 } from "@/components/delegated-work/use-delegated-codex-work-v0-1";
import { projectExperienceTestObserverV1 } from "@/components/delegated-work/project-experience-test-observer";
import type { ProjectGuideBriefV02 } from "@/types/vnext/guide-brief";
import {
  buildAIWorkplaneHomeViewV01,
  compareAIWorkplaneGuideProjectV01,
} from "@/lib/vnext/ai-workplane/ai-workplane-view";
import { refreshAIWorkplaneAfterProjectApplicationV01 } from "@/lib/vnext/ai-workplane/ai-workplane-refresh";
import {
  OperatorSessionPanel,
  type OperatorSessionStateV01,
  type OperatorSessionViewV01,
} from "./operator-session-panel";
import { DecisionCenteredProposalDetail } from "./decision-centered-proposal-detail";
import { SemanticReviewProposalList } from "./proposal-list";
import { semanticReviewDetailEntryPresentationV01 } from "./semantic-review-entry-presentation";
import { WorkExpectationPreparation } from "./work-expectation";
import { SemanticReviewReadGuardV01 } from "./semantic-review-read-guard";
import { NewWorkComposer } from "./new-work-composer";
import { FirstWorkComposer } from "./first-work-composer";
import { HostedSnapshotExport } from "./hosted-snapshot-export";
import { CurrentWorkWebMcp } from "./current-work-webmcp";
import type { SelectedWorkSourceSelection } from "@/types/vnext/project-work-revision";
import type {
  ProjectWorkDefinitionV01,
  ProjectWorkInitializationV01,
} from "@/types/vnext/project-work-initialization";
import type {
  SemanticContextUseReviewRequestV01,
  SemanticReviewDecisionRequestV01,
  SemanticReviewDetailRouteResponseV01,
  SemanticReviewListRouteResponseV01,
  SemanticReviewRevisionRequestV01,
  SemanticReviewStrategicAnalysisRequestV01,
} from "./semantic-review-types";
import styles from "./semantic-review.module.css";

const SESSION_ROUTE = "/api/vnext/operator/session";
const SEMANTIC_REVIEW_ROUTE = "/api/vnext/operator/semantic-review";
const PROJECT_CONTINUITY_ROUTE = "/api/vnext/operator/project-continuity";

type PrivateSemanticReviewViewV01 =
  | { kind: "list"; value: SemanticReviewListRouteResponseV01 }
  | { kind: "detail"; value: SemanticReviewDetailRouteResponseV01 };

interface WorkRevisionEditorBindingV01 {
  workspace_id: string;
  project_id: string;
  active_selection_revision: ProjectSelectionRevision | null;
  project_work_binding: string;
  initialization: ProjectWorkInitializationV01;
  draft: WorkComposerDraft;
  current_packet_id: string;
  current_packet_fingerprint: string;
  current_lineage_kind: "initial_user_defined" | "pre_execution_user_revision" | "pre_execution_new_task" | "authored_successor_task";
  session_id: string;
  session_workspace_id: string;
  session_project_id: string;
  operator_id: string;
}

export function SemanticReviewSurface(props: { proposalId?: string; guide?: ProjectGuideBriefV02; projectId?: string | null }) {
  return <ProjectClientScopeProvider projectId={props.projectId ?? null}>
    <ScopedSemanticReviewSurface key={props.projectId ?? "default"} {...props} />
  </ProjectClientScopeProvider>;
}

function ScopedSemanticReviewSurface({
  proposalId,
  guide: initialGuide,
}: {
  proposalId?: string;
  guide?: ProjectGuideBriefV02;
}) {
  const router = useRouter();
  const fetch = useProjectClientFetch();
  const projectId = useProjectClientScope();
  const guideState = useProjectGuideBriefV02(initialGuide, projectId);
  const privateReadGuard = useRef(new SemanticReviewReadGuardV01());
  const requestDiagnosticIdentity = useRef<object>({});
  const requestDiagnostic = projectExperienceTestObserverV1(requestDiagnosticIdentity.current);
  const [sessionState, setSessionState] = useState<OperatorSessionStateV01>({
    status: "checking",
    session: null,
    error_code: null,
  });
  const updateSessionState = useCallback((next: OperatorSessionStateV01) => {
    privateReadGuard.current.setSession(
      next.status === "authenticated" ? next.session : null,
    );
    if (next.status !== "authenticated") setLoadingPrivateView(false);
    setSessionState(next);
    requestDiagnostic?.auth(next.status);
  }, [requestDiagnostic]);
  const [privateView, setPrivateView] =
    useState<PrivateSemanticReviewViewV01 | null>(null);
  const [loadingPrivateView, setLoadingPrivateView] = useState(false);
  const [privateError, setPrivateError] = useState<string | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<string | null>(null);
  const [busyCandidateId, setBusyCandidateId] = useState<string | null>(null);
  const [selectedCandidateBinding, setSelectedCandidateBinding] = useState<{
    proposal_id: string;
    candidate_id: string;
  } | null>(null);
  const [strategicAnalysisBusy, setStrategicAnalysisBusy] = useState(false);
  const [firstWorkBusy, setFirstWorkBusy] = useState(false);
  const initialEditorCompleted = useRef(false);
  const [initialEditor, setInitialEditor] = useState<{ initialization: ProjectWorkInitializationV01; operator_id: string; draft: WorkComposerDraft } | null>(null);
  const expectationDrafts = useRef(new Map<string, WorkComposerDraft>());
  const [newTaskMode, setNewTaskMode] = useState(false);
  const [revisionEditorBinding, setRevisionEditorBinding] =
    useState<WorkRevisionEditorBindingV01 | null>(null);
  const [workRevisionBusy, setWorkRevisionBusy] = useState(false);
  const isMounted = useWorkPreparationLifetime();
  const currentEditors = useRef({ initialEditor, revisionEditorBinding });
  currentEditors.current = { initialEditor, revisionEditorBinding };
  const confirmPreparationDeparture = useWorkPreparationDeparture(() => [
    initialEditor?.draft, revisionEditorBinding?.draft, ...expectationDrafts.current.values(),
  ]);
  const revisionButtonRef = useRef<HTMLButtonElement>(null);
  const currentWorkLinkFollowed = useRef(false);
  const focusLinkedWorkHeading = useCallback((heading: HTMLHeadingElement | null) => {
    // The protected heading can appear after the browser has resolved the URL fragment.
    if (!heading || currentWorkLinkFollowed.current || window.location.hash !== `#${heading.id}`) return;
    currentWorkLinkFollowed.current = true;
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "start", behavior: "instant" });
  }, []);
  const operatorMutationInFlight = useRef(false);
  const lastGuideSyncKey = useRef<string | null>(null);
  const lastTrustedResultRef = useRef<string | null>(null);
  const delegatedState = useDelegatedCodexWorkV01(
    sessionState.status === "authenticated" && !proposalId,
    requestDiagnostic,
  );

  const loadPrivateView = useCallback(async (options?: {
    announceLoading?: boolean;
    preserveFeedback?: boolean;
  }) => {
    const read = privateReadGuard.current.beginRead();
    if (!read) return;
    const announceLoading = options?.announceLoading ?? true;
    if (announceLoading) setLoadingPrivateView(true);
    if (!options?.preserveFeedback) setPrivateError(null);
    try {
      const url = proposalId
        ? `${SEMANTIC_REVIEW_ROUTE}?${new URLSearchParams({
            proposal_id: proposalId,
          }).toString()}`
        : SEMANTIC_REVIEW_ROUTE;
      const response = await fetch(url, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const body = (await response.json()) as SemanticReviewReadResponseV01;
      if (!privateReadGuard.current.isCurrentRead(read)) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          if (response.status === 401) requestDiagnostic?.refusalConsumed(response);
          setPrivateView(null);
          updateSessionState({
            status: "locked",
            session: null,
            error_code: publicErrorCode(body.error_code),
          });
          return;
        }
        throw new Error(publicErrorCode(body.error_code));
      }
      if (body.project && !privateReadGuard.current.matchesProject(body.project)) {
        throw new Error("semantic_review_project_scope_changed");
      }
      if (body.status === "proposal_list" && body.project && body.proposals) {
        if (body.work_initialization &&
          !privateReadGuard.current.matchesProject(body.work_initialization)) {
          throw new Error("semantic_review_project_scope_changed");
        }
        setPrivateView({
          kind: "list",
          value: body as SemanticReviewListRouteResponseV01,
        });
        return;
      }
      if (body.status === "proposal_detail" && body.project && body.proposal) {
        setPrivateView({
          kind: "detail",
          value: body as SemanticReviewDetailRouteResponseV01,
        });
        return;
      }
      throw new Error("semantic_review_response_invalid");
    } catch (error) {
      if (!privateReadGuard.current.isCurrentRead(read)) return;
      setPrivateView(null);
      setPrivateError(
        error instanceof Error
          ? publicErrorCode(error.message)
          : "semantic_review_request_failed",
      );
    } finally {
      if (privateReadGuard.current.isCurrentRead(read)) {
        setLoadingPrivateView(false);
      }
    }
  }, [proposalId, updateSessionState, fetch]);

  const checkSession = useCallback(async (isCurrent: () => boolean) => {
    if (!isCurrent()) return;
    updateSessionState({ status: "checking", session: null, error_code: null });
    setPrivateView(null);
    setPrivateError(null);
    try {
      const response = await fetch(SESSION_ROUTE, {
        method: "GET",
        cache: "no-store",
        credentials: "same-origin",
      });
      const body = (await response.json()) as SessionCheckResponseV01;
      if (!isCurrent()) return;
      if (response.status === 404) {
        updateSessionState({
          status: "disabled",
          session: null,
          error_code: "not_found",
        });
        return;
      }
      if (!response.ok || body.status !== "authenticated" || !body.session) {
        const errorCode = publicErrorCode(body.error_code);
        updateSessionState({
          status: "locked",
          session: null,
          error_code:
            errorCode === "operator_session_cookie_missing" ? null : errorCode,
        });
        return;
      }
      updateSessionState({
        status: "authenticated",
        session: body.session,
        error_code: null,
      });
      await loadPrivateView();
    } catch {
      if (!isCurrent()) return;
      updateSessionState({
        status: "locked",
        session: null,
        error_code: "operator_session_request_failed",
      });
    }
  }, [loadPrivateView, updateSessionState, fetch]);

  useEffect(() => {
    let active = true;
    // Let a synchronously disposed/replayed effect retire before issuing its
    // read. A later disposal also prevents its body/error from adopting state.
    queueMicrotask(() => { if (active) void checkSession(() => active); });
    return () => { active = false; };
  }, [checkSession]);

  async function recordDecision(request: SemanticReviewDecisionRequestV01) {
    if (
      sessionState.status !== "authenticated" ||
      operatorMutationInFlight.current
    ) {
      return;
    }
    operatorMutationInFlight.current = true;
    setSelectedCandidateBinding({
      proposal_id: request.proposal_id,
      candidate_id: request.candidate_id,
    });
    setBusyCandidateId(request.candidate_id);
    setDecisionStatus(null);
    setPrivateError(null);
    try {
      const response = await fetch(SEMANTIC_REVIEW_ROUTE, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = (await response.json()) as SemanticReviewDecisionResponseV01;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setPrivateView(null);
          updateSessionState({
            status: "locked",
            session: null,
            error_code: publicErrorCode(body.error_code),
          });
          return;
        }
        setPrivateError(
          body.error_code === "operator_pilot_decision_time_conflict"
            ? "Decision not saved. The previous decision still stands. Refresh the review and retry once the local clock is past that decision’s time."
            : publicErrorCode(body.error_code),
        );
        return;
      }
      if (body.status !== "inserted" && body.status !== "exact_replay") {
        setPrivateError("semantic_review_decision_response_invalid");
        return;
      }
      setDecisionStatus(
        body.status === "exact_replay"
          ? "Existing decision reused. No duplicate was saved."
          : body.transition_requested
            ? "Decision saved. The project has not changed yet."
            : "Decision saved. No project change was requested.",
      );
      await loadPrivateView({ announceLoading: false });
      await guideState.refresh();
    } catch {
      setPrivateError("semantic_review_decision_request_failed");
    } finally {
      operatorMutationInFlight.current = false;
      setBusyCandidateId(null);
    }
  }

  async function recordRevision(request: SemanticReviewRevisionRequestV01) {
    if (
      sessionState.status !== "authenticated" ||
      operatorMutationInFlight.current
    ) {
      return;
    }
    operatorMutationInFlight.current = true;
    setBusyCandidateId(request.candidate_id);
    setDecisionStatus(null);
    setPrivateError(null);
    try {
      const response = await fetch(SEMANTIC_REVIEW_ROUTE, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = (await response.json()) as SemanticReviewRevisionResponseV01;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setPrivateView(null);
          updateSessionState({
            status: "locked",
            session: null,
            error_code: publicErrorCode(body.error_code),
          });
          return;
        }
        setPrivateError(publicErrorCode(body.error_code));
        return;
      }
      if (
        !(body.status === "inserted" || body.status === "exact_replay") ||
        !body.proposal_id
      ) {
        setPrivateError("semantic_review_revision_response_invalid");
        return;
      }
      setDecisionStatus(
        body.status === "exact_replay"
          ? "Existing clarified change reused."
          : "A clarified change is ready for separate review. The original suggestion is unchanged.",
      );
      if (!confirmPreparationDeparture()) return;
      router.push(semanticReviewProposalHref(body.proposal_id) + (projectId ? `?project_id=${encodeURIComponent(projectId)}` : ""));
      router.refresh();
    } catch {
      setPrivateError("semantic_review_revision_request_failed");
    } finally {
      operatorMutationInFlight.current = false;
      setBusyCandidateId(null);
    }
  }

  async function requestStrategicAnalysis(
    request: SemanticReviewStrategicAnalysisRequestV01,
  ) {
    if (
      sessionState.status !== "authenticated" ||
      operatorMutationInFlight.current
    ) {
      return;
    }
    operatorMutationInFlight.current = true;
    setStrategicAnalysisBusy(true);
    setDecisionStatus(null);
    setPrivateError(null);
    try {
      const response = await fetch(SEMANTIC_REVIEW_ROUTE, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      const body =
        (await response.json()) as SemanticReviewStrategicAnalysisResponseV01;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setPrivateView(null);
          updateSessionState({
            status: "locked",
            session: null,
            error_code: publicErrorCode(body.error_code),
          });
          return;
        }
        setPrivateError(publicErrorCode(body.error_code));
        return;
      }
      if (
        (body.status === "inserted" || body.status === "exact_replay") &&
        body.proposal_id
      ) {
        setDecisionStatus(
          body.status === "exact_replay"
            ? "Existing strategic review reused; no duplicate was created."
            : "Strategic implications are ready as a separate suggested change. The source suggestion is unchanged.",
        );
        if (!confirmPreparationDeparture()) return;
        router.push(semanticReviewProposalHref(body.proposal_id) + (projectId ? `?project_id=${encodeURIComponent(projectId)}` : ""));
        router.refresh();
        return;
      }
      if (
        body.status === "unavailable" ||
        body.status === "model_denied" ||
        body.status === "model_timeout" ||
        body.status === "model_cancelled" ||
        body.status === "model_failed" ||
        body.status === "malformed_output" ||
        body.status === "source_conflict" ||
        body.status === "stale_base" ||
        body.status === "proposal_admission_failed"
      ) {
        setDecisionStatus(
          `Optional strategic analysis ${body.status.replaceAll("_", " ")}: ${publicStrategicReason(body.reason)}. Normal zero-model proposal review remains available.`,
        );
        await loadPrivateView();
        return;
      }
      setPrivateError("semantic_review_strategic_response_invalid");
    } catch {
      setPrivateError("semantic_review_strategic_request_failed");
    } finally {
      operatorMutationInFlight.current = false;
      setStrategicAnalysisBusy(false);
    }
  }

  async function recordContextUseReview(
    request: SemanticContextUseReviewRequestV01,
  ) {
    if (
      sessionState.status !== "authenticated" ||
      operatorMutationInFlight.current
    ) {
      return;
    }
    operatorMutationInFlight.current = true;
    setDecisionStatus(null);
    setPrivateError(null);
    try {
      const response = await fetch(PROJECT_CONTINUITY_ROUTE, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(request),
      });
      const body = (await response.json()) as SemanticReviewMutationResponseV01;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          locked(publicErrorCode(body.error_code));
          return;
        }
        setPrivateError(publicErrorCode(body.error_code));
        return;
      }
      if (!(body.status === "inserted" || body.status === "exact_replay")) {
        setPrivateError("context_use_review_response_invalid");
        return;
      }
      setDecisionStatus(
        body.status === "exact_replay"
          ? "Existing context feedback reused."
          : "Context feedback saved. It did not change the project or future work context.",
      );
      await loadPrivateView();
      await guideState.refresh();
    } catch {
      setPrivateError("context_use_review_request_failed");
    } finally {
      operatorMutationInFlight.current = false;
    }
  }

  async function saveFirstWork(
    definition: ProjectWorkDefinitionV01,
  ): Promise<void> {
    const ownsEditor = () => isMounted() && currentEditors.current.initialEditor === initialEditor;
    const initialization = initialEditor?.initialization ?? null;
    if (
      sessionState.status !== "authenticated" ||
      !initialization ||
      preparationInvalidated ||
      initialization.state !== "not_defined" ||
      !initialization.mutation_eligible ||
      !initialization.project_work_binding ||
      sessionState.session.project_id !== initialization.project_id ||
      sessionState.session.workspace_id !== initialization.workspace_id ||
      sessionState.session.operator_id !== initialEditor?.operator_id ||
      operatorMutationInFlight.current
    ) {
      return;
    }
    operatorMutationInFlight.current = true;
    setFirstWorkBusy(true);
    setDecisionStatus(null);
    setPrivateError(null);
    try {
      const response = await fetch(PROJECT_CONTINUITY_ROUTE, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "define_initial_project_work",
          workspace_id: initialization.workspace_id,
          project_id: initialization.project_id,
          expected_active_project_id: initialization.project_id,
          expected_project_work_binding: initialization.project_work_binding,
          expected_active_selection_revision:
            initialization.active_selection_revision,
          expected_initialization_state: "not_defined",
          ...definition,
        }),
      });
      const body = (await response.json()) as FirstWorkMutationResponseV01;
      if (!ownsEditor()) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          locked(publicErrorCode(body.error_code));
          return;
        }
        await loadPrivateView({ announceLoading: false, preserveFeedback: true });
        if (!ownsEditor()) return;
        setPrivateError(firstWorkErrorCopyV01(body.error_code) + " Your draft is retained below.");
        return;
      }
      if ((body.status !== "inserted" && body.status !== "exact_replay") ||
        body.execution_started !== false || body.run_created !== false) {
        await loadPrivateView({ announceLoading: false, preserveFeedback: true });
        if (!ownsEditor()) return;
        setPrivateError("First work could not be confirmed. Your draft is retained. Review current work before retrying.");
        return;
      }
      initialEditorCompleted.current = true;
      setInitialEditor(null);
      setDecisionStatus(
        body.status === "exact_replay"
          ? "First work was already defined. No duplicate was created and no execution started."
          : "First work defined. No execution has started.",
      );
      await loadPrivateView({ announceLoading: false });
      await guideState.refresh();
      await delegatedState.refresh();
      if (isMounted()) router.refresh();
    } catch {
      if (!ownsEditor()) return;
      await loadPrivateView({ announceLoading: false, preserveFeedback: true });
      if (!ownsEditor()) return;
      setPrivateError("The save response could not be confirmed. Your draft is retained. Review current work before retrying; a save may have committed.");
    } finally {
      operatorMutationInFlight.current = false;
      if (isMounted()) setFirstWorkBusy(false);
    }
  }

  async function saveWorkRevision(
    definition: ProjectWorkDefinitionV01,
    sourceSelection?: SelectedWorkSourceSelection,
  ): Promise<void> {
    const initialization =
      privateView?.kind === "list"
        ? privateView.value.work_initialization ?? null
        : null;
    const currentBinding = workRevisionEditorBindingV01({
      session:
        sessionState.status === "authenticated" ? sessionState.session : null,
      initialization,
    });
    const submittedBinding = revisionEditorBinding;
    const ownsEditor = () => isMounted() && currentEditors.current.revisionEditorBinding === submittedBinding;
    if (
      sessionState.status !== "authenticated" ||
      !initialization ||
      preparationInvalidated ||
      !submittedBinding ||
      !currentBinding ||
      workRevisionEditorBindingKeyV01(submittedBinding) !==
        workRevisionEditorBindingKeyV01(currentBinding) ||
      operatorMutationInFlight.current
    ) {
      if (submittedBinding) setPrivateError("Current work changed. Your draft is retained. Review current work before retrying.");
      return;
    }
    operatorMutationInFlight.current = true;
    setWorkRevisionBusy(true);
    setDecisionStatus(null);
    setPrivateError(null);
    try {
      const response = await fetch(PROJECT_CONTINUITY_ROUTE, {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "revise_pre_execution_project_work",
          workspace_id: submittedBinding.workspace_id,
          project_id: submittedBinding.project_id,
          expected_active_project_id: submittedBinding.project_id,
          expected_project_work_binding: submittedBinding.project_work_binding,
          expected_active_selection_revision:
            submittedBinding.active_selection_revision,
          expected_current_packet_id: submittedBinding.current_packet_id,
          expected_current_packet_fingerprint:
            submittedBinding.current_packet_fingerprint,
          expected_current_lineage_kind: submittedBinding.current_lineage_kind,
          ...definition,
          ...sourceSelection,
        }),
      });
      const body = (await response.json()) as FirstWorkMutationResponseV01;
      if (!ownsEditor()) return;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          locked(publicErrorCode(body.error_code));
          return;
        }
        if (body.error_code === "project_direction_history_bound") {
          setPrivateError("There is no room to record this edit against the selected project direction. Your draft is still open. You can reopen the last saved revision.");
          return;
        }
        const conflictCopy = workRevisionErrorCopyV01(body.error_code);
        if (workRevisionConflictV01(body.error_code)) {
          await loadPrivateView({ announceLoading: false, preserveFeedback: true });
          await guideState.refresh();
          await delegatedState.refresh();
        }
        if (!ownsEditor()) return;
        setPrivateError(conflictCopy + " Your draft is retained. Review current work before retrying.");
        return;
      }
      if (
        (body.status !== "inserted" && body.status !== "exact_replay") ||
        body.execution_started !== false ||
        body.run_created !== false
      ) {
        await loadPrivateView({ announceLoading: false, preserveFeedback: true });
        if (!ownsEditor()) return;
        setPrivateError(
          "The revision response could not prove that execution remained stopped. Your draft is retained. Review current work before continuing.",
        );
        return;
      }
      setRevisionEditorBinding(null);
      setDecisionStatus("Work definition revised. No execution has started.");
      await loadPrivateView({ announceLoading: false });
      await guideState.refresh();
      await delegatedState.refresh();
      if (isMounted()) router.refresh();
    } catch {
      if (!ownsEditor()) return;
      await loadPrivateView({ announceLoading: false, preserveFeedback: true });
      if (!ownsEditor()) return;
      setPrivateError(
        "The save response could not be confirmed. Your draft is retained. Review current work before retrying; a save may have committed.",
      );
    } finally {
      operatorMutationInFlight.current = false;
      if (isMounted()) setWorkRevisionBusy(false);
    }
  }

  function cancelWorkRevision(): void {
    const sourceKey = revisionEditorBinding
      ? workRevisionEditorBindingKeyV01(revisionEditorBinding)
      : null;
    setRevisionEditorBinding(null);
    setPrivateError(null);
    window.requestAnimationFrame(() => {
      const button = revisionButtonRef.current;
      if (
        sourceKey &&
        sourceKey === currentRevisionEditorBindingKey &&
        button?.isConnected &&
        !button.disabled
      ) {
        button.focus();
      }
    });
  }

  function authenticated(session: OperatorSessionViewV01) {
    setPrivateView(null);
    updateSessionState({
      status: "authenticated",
      session,
      error_code: null,
    });
    void loadPrivateView();
  }

  function locked(errorCode?: string) {
    setPrivateView(null);
    setDecisionStatus(null);
    updateSessionState({
      status: "locked",
      session: null,
      error_code: errorCode ? publicErrorCode(errorCode) : null,
    });
  }

  async function refreshExactReviewMaterial(): Promise<void> {
    await loadPrivateView({ announceLoading: false });
  }

  async function refreshAfterProjectApplication(): Promise<void> {
    await refreshAIWorkplaneAfterProjectApplicationV01({
      refresh_exact_review: refreshExactReviewMaterial,
      refresh_guide_brief: guideState.refresh,
    });
  }

  useEffect(() => {
    const delegated = delegatedState.projection;
    if (!delegated || proposalId) return;
    const guideDelegated = guideState.guide?.coordinate.delegated_work ?? null;
    const exactKey = [
      delegated.stage,
      delegated.current.latest_checkpoint ?? "",
      delegated.current.trusted_result_available ? "result" : "no-result",
      delegated.control_revision,
    ].join("\u0000");
    const guideKey = guideDelegated
      ? [
          guideDelegated.stage,
          guideDelegated.latest_checkpoint ?? "",
          guideDelegated.trusted_result_available ? "result" : "no-result",
        ].join("\u0000")
      : "";
    const comparableExactKey = [
      delegated.stage,
      delegated.current.latest_checkpoint ?? "",
      delegated.current.trusted_result_available ? "result" : "no-result",
    ].join("\u0000");
    if (
      comparableExactKey !== guideKey &&
      lastGuideSyncKey.current !== exactKey
    ) {
      lastGuideSyncKey.current = exactKey;
      void guideState.refresh();
    }
  }, [
    delegatedState.projection,
    guideState.guide,
    guideState.refresh,
    proposalId,
  ]);

  const authenticatedSession = sessionState.status === "authenticated"
    ? sessionState.session
    : null;
  const preparationInvalidated = privateReadGuard.current.preparationInvalidated(
    authenticatedSession,
    delegatedState.projection,
  );

  useEffect(() => {
    if (proposalId || !authenticatedSession) return;
    if (privateReadGuard.current.observeExecution(delegatedState.projection)) {
      // Keep the editor draft; execution admission only disables saving.
      // One admission refresh per authenticated scope, not one per polling tick.
      // A concurrent stale submission must retain the writer's refusal message.
      void loadPrivateView({ announceLoading: false, preserveFeedback: true });
    }
  }, [authenticatedSession, delegatedState.projection, loadPrivateView, proposalId]);

  useEffect(() => {
    const resultRef = delegatedState.projection?.result?.receipt_ref ?? null;
    if (
      !resultRef ||
      resultRef === lastTrustedResultRef.current ||
      sessionState.status !== "authenticated" ||
      !delegatedState.projection ||
      !privateReadGuard.current.matchesProject(delegatedState.projection) ||
      proposalId
    ) {
      return;
    }
    lastTrustedResultRef.current = resultRef;
    void loadPrivateView({ announceLoading: false });
  }, [
    delegatedState.projection,
    loadPrivateView,
    proposalId,
    sessionState.status,
  ]);

  useEffect(() => {
    if (!revisionEditorBinding) return;
    const refreshRevisionSources = () => {
      void loadPrivateView({ announceLoading: false });
      void delegatedState.refresh();
    };
    const refreshVisibleRevisionSources = () => {
      if (document.visibilityState === "visible") refreshRevisionSources();
    };
    window.addEventListener("focus", refreshRevisionSources);
    document.addEventListener(
      "visibilitychange",
      refreshVisibleRevisionSources,
    );
    return () => {
      window.removeEventListener("focus", refreshRevisionSources);
      document.removeEventListener(
        "visibilitychange",
        refreshVisibleRevisionSources,
      );
    };
  }, [delegatedState.refresh, loadPrivateView, revisionEditorBinding]);

  const privateMaterialVisible =
    sessionState.status === "authenticated" && privateView !== null;
  const guideConsistency = compareAIWorkplaneGuideProjectV01(
    guideState.guide,
    privateView?.value.project.project_id ?? null,
  );
  const exactReviewAvailable =
    privateMaterialVisible && !guideConsistency.blocks_actions;
  const homeView = buildAIWorkplaneHomeViewV01({
    access: sessionState.status,
    loading:
      loadingPrivateView ||
      (sessionState.status === "authenticated" &&
        privateView === null &&
        !privateError),
    guide: guideState.guide,
    proposals: privateView?.kind === "list" ? privateView.value.proposals : [],
    continuity:
      privateView?.kind === "list"
        ? privateView.value.project_continuity
        : privateView?.kind === "detail"
          ? privateView.value.proposal.project_continuity
          : null,
    delegated_work: !proposalId ? delegatedState.projection : null,
    work_initialization:
      privateView?.kind === "list"
        ? privateView.value.work_initialization ?? null
        : null,
  });
  const firstWorkInitialization =
    !proposalId && privateView?.kind === "list"
      ? privateView.value.work_initialization ?? null
      : null;
  const firstWorkOwnsFocus =
    exactReviewAvailable &&
    !preparationInvalidated &&
    firstWorkInitialization?.state === "not_defined" &&
    firstWorkInitialization.mutation_eligible;
  const currentRevisionEditorBinding = exactReviewAvailable && !preparationInvalidated
    ? workRevisionEditorBindingV01({
        session:
          sessionState.status === "authenticated" ? sessionState.session : null,
        initialization: firstWorkInitialization,
      })
    : null;
  const currentRevisionEditorBindingKey = currentRevisionEditorBinding
    ? workRevisionEditorBindingKeyV01(currentRevisionEditorBinding)
    : null;
  const revisionAvailable = currentRevisionEditorBinding !== null;
  const workDefinitionIsUnstarted = Boolean(
    exactReviewAvailable &&
      !preparationInvalidated &&
      sessionState.status === "authenticated" &&
      firstWorkInitialization?.current_work &&
      firstWorkInitialization.current_packet &&
      sessionState.session.workspace_id ===
        firstWorkInitialization.workspace_id &&
      sessionState.session.project_id === firstWorkInitialization.project_id &&
      firstWorkInitialization.revision_eligibility.current_packet_id ===
        firstWorkInitialization.current_packet.packet_id &&
      firstWorkInitialization.revision_eligibility
        .current_packet_fingerprint ===
        firstWorkInitialization.current_packet.packet_fingerprint &&
      (firstWorkInitialization.revision_eligibility.eligible ||
        firstWorkInitialization.revision_eligibility.status ===
          "revision_limit_reached"),
  );
  const delegatedOwnsFocus =
    !proposalId &&
    Boolean(
      delegatedState.projection &&
        (delegatedState.projection.stage !== "not_started" ||
          (delegatedState.projection.start_eligible &&
            homeView.state === "delegated_ready")),
    );
  const entryPresentation = aiWorkplaneEntryPresentation(
    sessionState,
    privateView,
    homeView.state,
    selectedCandidateBinding,
  );
  const projectHref = privateView
    ? `/projects/${encodeURIComponent(privateView.value.project.project_id)}`
    : projectClientHref("/", projectId);

  useEffect(() => {
    if (!initialEditorCompleted.current && !initialEditor && authenticatedSession && firstWorkOwnsFocus && firstWorkInitialization) {
      setInitialEditor({ initialization: firstWorkInitialization, operator_id: authenticatedSession.operator_id, draft: new Map() });
    }
  }, [initialEditor, authenticatedSession, firstWorkOwnsFocus, firstWorkInitialization]);
  const revisionDraftAuthorized = Boolean(revisionEditorBinding && authenticatedSession &&
    revisionEditorBinding.workspace_id === authenticatedSession.workspace_id &&
    revisionEditorBinding.project_id === authenticatedSession.project_id &&
    revisionEditorBinding.operator_id === authenticatedSession.operator_id);
  const revisionDraftCurrent = Boolean(revisionEditorBinding && currentRevisionEditorBindingKey === workRevisionEditorBindingKeyV01(revisionEditorBinding));
  const initialDraftAuthorized = Boolean(initialEditor && authenticatedSession &&
    initialEditor.initialization.workspace_id === authenticatedSession.workspace_id &&
    initialEditor.initialization.project_id === authenticatedSession.project_id && initialEditor.operator_id === authenticatedSession.operator_id);
  const initialDraftCurrent = initialEditor?.initialization.project_work_binding === firstWorkInitialization?.project_work_binding && firstWorkOwnsFocus;
  const expectationDraft = firstWorkInitialization
    ? readWorkExpectationDraft(expectationDrafts.current, firstWorkInitialization, authenticatedSession) : undefined;

  return (
    <ProductShell
      primaryZone="ai-workplane"
      projectId={projectId}
      projectContext={homeView.project_name
        ? {
          label: guideState.guide?.identity.project_context === "current" ? "Current project" : "Viewed project",
          name: homeView.project_name,
        }
        : null}
      railSupport={<a href="/#project-settings" data-workspace-project-management="true">Manage workspace default</a>}
    >
      <CurrentWorkWebMcp
        initialization={exactReviewAvailable && !loadingPrivateView ? firstWorkInitialization : null}
        sessionKey={authenticatedSession?.session_id ?? null}
      />
      <main
        className={styles.page}
        data-vnext-semantic-review="v0.1"
        data-vnext-private-material-rendered={String(privateMaterialVisible)}
        data-vnext-semantic-review-state={
          sessionState.status === "authenticated"
            ? privateView
              ? "authenticated_loaded"
              : "authenticated_loading"
            : sessionState.status
        }
      >
      <AIWorkplaneShell
        guide={guideState.projection}
        guideLoading={guideState.status === "loading"}
        guideRequestCount={guideState.requestCountRef.current}
        priorityContent={
          initialDraftAuthorized && initialEditor ? (
            <>
              {!initialDraftCurrent ? <div role="alert" data-work-draft-conflict>
                <p>Current work changed. Your first-work draft is retained. Review the saved work before continuing.</p>
                <p>{firstWorkInitialization?.current_work?.goal}</p>
                <button type="button" onClick={() => void loadPrivateView({ announceLoading: false, preserveFeedback: true })}>Refresh current work</button>
                {firstWorkOwnsFocus ? <button type="button" onClick={() => setInitialEditor({ ...initialEditor, initialization: firstWorkInitialization! })}>Use refreshed project binding</button> : null}
                <button type="button" onClick={() => { initialEditorCompleted.current = true; setInitialEditor(null); }}>Discard draft and view saved work</button>
              </div> : null}
              <FirstWorkComposer draft={initialEditor.draft} initialization={initialEditor.initialization}
                busy={firstWorkBusy || !initialDraftCurrent} onAccessRefused={locked} onRefreshCurrentWork={refreshExactReviewMaterial} onSave={saveFirstWork} />
            </>
          ) : revisionDraftAuthorized && revisionEditorBinding ? (
            <>
              {!revisionDraftCurrent ? <div role="alert" data-work-draft-conflict>
                <p>Current work changed. Your text and source selections are retained. Refresh and review the latest saved work before applying your draft.</p>
                <p data-work-draft-current-goal>{firstWorkInitialization?.current_work?.goal}</p>
                <ul>{firstWorkInitialization?.selected_source_context?.map(entry => <li key={entry.entry_id}>{entry.bounded_summary}</li>)}</ul>
                <button type="button" onClick={() => void loadPrivateView({ announceLoading: false, preserveFeedback: true })}>Refresh current work</button>
                {currentRevisionEditorBinding ? <button type="button" data-work-draft-action="rebase" onClick={() => {
                  // Refresh is explicit; it never submits or overwrites current work.
                  revisionEditorBinding.draft.delete("sourceSelection");
                  revisionEditorBinding.draft.delete("comparison");
                  revisionEditorBinding.draft.delete("newWorkPreview");
                  revisionEditorBinding.draft.set("sourcesPending", true);
                  setRevisionEditorBinding({ ...currentRevisionEditorBinding, draft: revisionEditorBinding.draft });
                }}>Use current work as the revision base and compare sources again</button> : null}
                <button type="button" onClick={cancelWorkRevision}>Discard draft and view saved work</button>
              </div> : null}
              {newTaskMode ? <NewWorkComposer
                key={workRevisionEditorBindingKeyV01(revisionEditorBinding)}
                draft={revisionEditorBinding.draft} disabled={!revisionDraftCurrent}
                initialization={revisionEditorBinding.initialization} onCancel={cancelWorkRevision}
                onRefused={async (status, errorCode) => {
                  if (!isMounted() || currentEditors.current.revisionEditorBinding !== revisionEditorBinding) return;
                  if (status === 401 || status === 403) { locked(publicErrorCode(errorCode)); return; }
                  await loadPrivateView({ announceLoading: false, preserveFeedback: true });
                  await guideState.refresh();
                }}
                onCommitted={async () => {
                  if (!isMounted() || currentEditors.current.revisionEditorBinding !== revisionEditorBinding) return;
                  setRevisionEditorBinding(null);
                  setDecisionStatus("Different task prepared. Prior work was not marked complete; nothing has started.");
                  await loadPrivateView({ announceLoading: false });
                  await guideState.refresh(); await delegatedState.refresh();
                  if (isMounted()) router.refresh();
                }} /> : <FirstWorkComposer
                key={workRevisionEditorBindingKeyV01(revisionEditorBinding)}
                draft={revisionEditorBinding.draft}
                initialization={revisionEditorBinding.initialization}
                busy={workRevisionBusy || !revisionDraftCurrent}
                mode="revision"
                onAccessRefused={locked} onRefreshCurrentWork={refreshExactReviewMaterial}
                initialDefinition={revisionEditorBinding.initialization.current_work!}
                onSave={saveWorkRevision}
                onCancel={cancelWorkRevision}
              />}
            </>
          ) : exactReviewAvailable &&
          privateView?.kind === "list" ? (
            <>
              {delegatedState.projection ? (
                <DelegatedWorkPanel
                  projection={delegatedState.projection}
                  status={delegatedState.status}
                  error={delegatedState.error}
                  requestCount={delegatedState.requestCountRef.current}
                  ownsPrimaryAction={delegatedOwnsFocus}
                  onAction={delegatedState.act}
                />
              ) : null}
              {!firstWorkBusy && !workRevisionBusy && expectationDraft && delegatedState.projection && firstWorkInitialization?.current_packet && firstWorkInitialization.current_work &&
                (["initial_user_defined", "pre_execution_user_revision", "pre_execution_new_task"].includes(firstWorkInitialization.current_packet.lineage_kind) ||
                  firstWorkInitialization.revision_eligibility.current_lineage_kind === "authored_successor_task") ? (
                <WorkExpectationPreparation key={workExpectationScopeKey(authenticatedSession!)} draft={expectationDraft}
                  initialization={firstWorkInitialization} onAccessRefused={locked} onRefreshCurrentWork={refreshExactReviewMaterial} />
              ) : null}
              {firstWorkInitialization?.current_work ? (
                <CurrentWorkDefinitionPanel
                  key={`${authenticatedSession?.session_id}:${firstWorkInitialization.project_id}:${firstWorkInitialization.current_packet?.packet_fingerprint}`}
                  headingRef={focusLinkedWorkHeading}
                  definition={firstWorkInitialization.current_work}
                  decisionCriteria={firstWorkInitialization.decision_criteria}
                  conditionPreview={firstWorkInitialization.temporal_condition_preview}
                  selectedSources={firstWorkInitialization.selected_source_context}
                  packetFingerprint={firstWorkInitialization.current_packet?.packet_fingerprint} onAccessRefused={locked}
                  previousPreparation={firstWorkInitialization.previous_preparation}
                  projectId={firstWorkInitialization.project_id}
                  resultBasis={firstWorkInitialization.prepared_from_result}
                  onPrepareNew={() => { if (currentRevisionEditorBinding) { setNewTaskMode(true); setRevisionEditorBinding(currentRevisionEditorBinding); setPrivateError(null); setDecisionStatus(null); } }}
                  snapshotExport={<HostedSnapshotExport initialization={firstWorkInitialization}
                    disabled={loadingPrivateView || !privateReadGuard.current.matchesProject(firstWorkInitialization)} />}
                  isUnstarted={workDefinitionIsUnstarted}
                  revisionAvailable={revisionAvailable}
                  newTaskAvailable={currentRevisionEditorBinding?.current_lineage_kind !== "authored_successor_task"}
                  revisionButtonRef={revisionButtonRef}
                  onRevise={() => {
                    if (!currentRevisionEditorBinding) return;
                    setNewTaskMode(false);
                    setDecisionStatus(null);
                    setPrivateError(null);
                    setRevisionEditorBinding(currentRevisionEditorBinding);
                  }}
                />
              ) : null}
            </>
          ) : null
        }
        title={proposalId ? "Review suggested change" : homeView.heading}
        description={
          proposalId
            ? "Understand what would change, what was verified, what remains uncertain, and the decision that is yours."
            : homeView.situation
        }
        state={guideConsistency.blocks_actions ? "blocked" : entryPresentation.state}
        stateLabel={
          guideConsistency.blocks_actions
            ? "Current project sources do not agree"
            : entryPresentation.label
        }
        projectHref={projectHref}
        exactDetailsHref={
          privateView?.kind === "detail"
            ? privateView.value.inspector_href
            : undefined
        }
      >
        <OperatorSessionPanel
          state={sessionState}
          onAuthenticated={authenticated}
          onLocked={locked}
        />

        {sessionState.status === "authenticated" && loadingPrivateView ? (
          <section className={styles.panel} aria-live="polite">
            <p className={styles.copy}>Loading protected project review…</p>
          </section>
        ) : null}

        {privateError && sessionState.status === "authenticated" ? (
          <p className={styles.error} role="alert">
            {privateError}
          </p>
        ) : null}

        {guideConsistency.blocks_actions ? (
          <section
            className={`${styles.panel} ${styles.workplaneFocus}`}
            role="alert"
            data-ai-workplane-guide-consistency={guideConsistency.status}
          >
            <h2>Check the current project before continuing</h2>
            <p className={styles.copy}>{guideConsistency.message}</p>
            <a
              className={styles.button}
              href={projectClientHref("/", projectId)}
              data-ai-workplane-primary-action="open-blank-state"
              data-augnes-primary-action="open-blank-state"
            >
              Open Continuities
            </a>
          </section>
        ) : null}

        {decisionStatus && exactReviewAvailable ? (
          <p className={styles.success} role="status">
            {decisionStatus}
          </p>
        ) : null}

        {exactReviewAvailable && privateView.kind === "list" ? (
          <SemanticReviewProposalList
            proposals={privateView.value.proposals}
            reconciliation={privateView.value.project_verify_reconciliation}
            continuity={privateView.value.project_continuity}
            view={homeView}
            showCurrentFocus={!delegatedOwnsFocus && !firstWorkOwnsFocus}
          />
        ) : null}

        {exactReviewAvailable && privateView.kind === "detail" ? (
          <DecisionCenteredProposalDetail
            read={privateView.value.proposal}
            guide={guideState.guide}
            selectedCandidateId={
              selectedCandidateBinding?.proposal_id ===
              privateView.value.proposal.proposal.proposal_id
                ? selectedCandidateBinding.candidate_id
                : null
            }
            onSelectedCandidateChange={(candidateId) =>
              setSelectedCandidateBinding({
                proposal_id:
                  privateView.value.proposal.proposal.proposal_id,
                candidate_id: candidateId,
              })
            }
            busyCandidateId={busyCandidateId}
            onDecision={recordDecision}
            onRevision={recordRevision}
            onStrategicAnalysis={requestStrategicAnalysis}
            strategicAnalysisBusy={strategicAnalysisBusy}
            onContextUseReview={recordContextUseReview}
            onSessionInvalid={(errorCode) => locked(errorCode)}
            onExactReviewMaterialChanged={refreshExactReviewMaterial}
            onProjectApplicationCompleted={refreshAfterProjectApplication}
            tryBeginOperatorMutation={() => {
              if (operatorMutationInFlight.current) return false;
              operatorMutationInFlight.current = true;
              return true;
            }}
            endOperatorMutation={() => {
              operatorMutationInFlight.current = false;
            }}
          />
        ) : null}

        {sessionState.status !== "authenticated" ? (
          <p className={styles.muted}>
            Protected project review is not loaded until local review access is
            established for the current project.
          </p>
        ) : null}
      </AIWorkplaneShell>
      </main>
    </ProductShell>
  );
}

function workRevisionEditorBindingV01(input: {
  session: OperatorSessionViewV01 | null;
  initialization: ProjectWorkInitializationV01 | null;
}): WorkRevisionEditorBindingV01 | null {
  // Revision eligibility already checks authoritative lineage and run history;
  // it remains available independently of the managed-execution projection.
  const { session, initialization } = input;
  const packet = initialization?.current_packet;
  const eligibility = initialization?.revision_eligibility;
  if (
    !session?.authenticated ||
    !initialization?.current_work ||
    !packet ||
    !eligibility?.eligible ||
    !eligibility.current_packet_id ||
    !eligibility.current_packet_fingerprint ||
    !eligibility.current_lineage_kind ||
    session.workspace_id !== initialization.workspace_id ||
    session.project_id !== initialization.project_id ||
    !initialization.project_work_binding ||
    eligibility.current_packet_id !== packet.packet_id ||
    eligibility.current_packet_fingerprint !== packet.packet_fingerprint ||
    eligibility.current_lineage_kind !== packet.lineage_kind
  ) {
    return null;
  }
  return {
    workspace_id: initialization.workspace_id,
    project_id: initialization.project_id,
    active_selection_revision: initialization.active_selection_revision,
    project_work_binding: initialization.project_work_binding,
    initialization,
    draft: new Map(),
    current_packet_id: eligibility.current_packet_id,
    current_packet_fingerprint: eligibility.current_packet_fingerprint,
    current_lineage_kind: eligibility.current_lineage_kind,
    session_id: session.session_id,
    session_workspace_id: session.workspace_id,
    session_project_id: session.project_id,
    operator_id: session.operator_id,
  };
}

function workRevisionEditorBindingKeyV01(
  binding: WorkRevisionEditorBindingV01,
): string {
  return JSON.stringify([
    binding.workspace_id,
    binding.project_id,
    binding.project_work_binding,
    binding.current_packet_id,
    binding.current_packet_fingerprint,
    binding.current_lineage_kind,
    binding.session_workspace_id,
    binding.session_project_id,
    binding.operator_id,
  ]);
}

function CurrentWorkDefinitionPanel({
  headingRef,
  previousPreparation, onPrepareNew,
  projectId, resultBasis,
  definition,
  decisionCriteria,
  conditionPreview,
  selectedSources,
  packetFingerprint, onAccessRefused,
  snapshotExport,
  isUnstarted,
  revisionAvailable,
  newTaskAvailable,
  revisionButtonRef,
  onRevise,
}: {
  headingRef: (heading: HTMLHeadingElement | null) => void;
  previousPreparation: ProjectWorkInitializationV01["previous_preparation"];
  projectId: string;
  resultBasis: ProjectWorkInitializationV01["prepared_from_result"];
  onPrepareNew: () => void;
  definition: ProjectWorkDefinitionV01;
  decisionCriteria: ProjectWorkInitializationV01["decision_criteria"];
  conditionPreview: ProjectWorkInitializationV01["temporal_condition_preview"];
  selectedSources: ProjectWorkInitializationV01["selected_source_context"];
  packetFingerprint?: string;
  onAccessRefused: (code?: string) => void;
  snapshotExport: React.ReactNode;
  isUnstarted: boolean;
  revisionAvailable: boolean;
  newTaskAvailable: boolean;
  revisionButtonRef: RefObject<HTMLButtonElement | null>;
  onRevise: () => void;
}) {
  return (
    <section
      className={styles.panel}
      aria-labelledby="current-work-definition-title"
      data-current-work-definition="read-only"
      data-current-work-definition-phase={
        isUnstarted ? "pre_execution" : "current_context"
      }
    >
      <div className={styles.panelHeader}>
        <p className={styles.kicker}>
          {isUnstarted ? "Unstarted work" : "Work definition"}
        </p>
        <h2 id="current-work-definition-title" className={styles.currentWorkHeading} ref={headingRef} tabIndex={-1}>
          Current work definition
        </h2>
      </div>
      <div className={styles.materialCard}>
        <strong>Goal</strong>
        <p data-current-work-goal>{definition.goal}</p>
      </div>
      {decisionCriteria && <WorkDecisionCriteria criteria={decisionCriteria} notes={selectedSources ?? []} />}
      {conditionPreview && <WorkConditionPreview preview={conditionPreview} notes={selectedSources ?? []} />}
      <div className={styles.materialCard}>
        <strong>Success criteria</strong>
        <ul>
          {definition.success_criteria.map((criterion) => (
            <li key={criterion}>{criterion}</li>
          ))}
        </ul>
      </div>
      <div className={styles.materialCard}>
        <strong>Out of scope</strong>
        {definition.non_goals.length > 0 ? (
          <ul>
            {definition.non_goals.map((nonGoal) => (
              <li key={nonGoal}>{nonGoal}</li>
            ))}
          </ul>
        ) : (
          <p>No out-of-scope entries were defined.</p>
        )}
      </div>
      <details className={styles.disclosure} data-current-work-sources="read-only">
        <summary>Current selected source notes ({selectedSources?.length ?? 0})</summary>
        {resultBasis && (
          <div className={styles.materialCard} data-current-work-result-basis>
            <strong>Result used to prepare this work</strong>
            <p>
              <a href={projectClientHref(createRunResultReviewHrefV01(resultBasis.receipt_id), projectId)}>
                {resultBasis.goal}
              </a>
            </p>
            <p>
              Receipt execution {resultBasis.execution_status} · Receipt verification {resultBasis.verification_status.replaceAll("_", " ")}
              {" · Recorded "}<time dateTime={resultBasis.recorded_at}>{resultBasis.recorded_at}</time>
            </p>
            {resultBasis.omitted_sources.length > 0 && (
              <>
                <p>Sources left out when this work was prepared on <time dateTime={resultBasis.prepared_at}>{resultBasis.prepared_at}</time></p>
                <ul>
                  {resultBasis.omitted_sources.map(note => (
                    <li key={note.source_binding}><strong>{note.source}</strong> — {note.reason}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
        <p className={styles.muted}>
          Saved selected excerpts for this work. Selection does not verify or
          accept their claims or authorize execution. Original source availability
          is not verified; earlier revisions are outside this view.
        </p>
        {selectedSources?.length ? selectedSources.map((entry) => (
          <article key={entry.entry_id} id={entry.entry_id} tabIndex={-1} className={styles.materialCard} data-current-work-source>
            <CurrentWorkSourceExcerpt note={entry} comparing={Boolean(decisionCriteria)} />
            {packetFingerprint && entry.source_ref && entry.trust_class === "imported_unverified" &&
              /^note_ref:augnes-review:[a-f0-9]{64}$/u.test(entry.compatibility_source_ref?.external_id ?? "") &&
              entry.bounded_summary?.endsWith(`\n${REVIEW_LOOKUP_NOTE_MARKER}`) && (
              <RetainedReviewLookupPanel projectId={projectId} packetFingerprint={packetFingerprint}
                sourceBinding={entry.source_ref} selectedSources={selectedSources} onAccessRefused={onAccessRefused} />
            )}
          </article>
        )) : <p className={styles.muted}>No source notes are selected in this current work.</p>}
      </details>
      {selectedSources && <CurrentWorkSourceComparison notes={selectedSources} />}
      {previousPreparation ? <p data-previous-preparation>
        Prior preparation: {previousPreparation.goal}. It was not executed or marked complete. Its unresolved matters remain in its history.
      </p> : null}
      {snapshotExport}
      {revisionAvailable ? (
        <div className={styles.buttonRow}>
          <button
            ref={revisionButtonRef}
            type="button"
            className={styles.secondaryButton}
            data-work-revision-action="open"
            onClick={onRevise}
          >
            Revise work definition
          </button>
          {newTaskAvailable ? <button type="button" className={styles.secondaryButton} data-new-work-action="open" onClick={onPrepareNew}>Prepare a different task</button> : null}
        </div>
      ) : null}
    </section>
  );
}

interface SessionCheckResponseV01 {
  status?: string;
  error_code?: string | null;
  session?: OperatorSessionViewV01;
}

interface SemanticReviewRouteErrorV01 {
  error_code?: string | null;
}

interface SemanticReviewReadResponseV01 extends SemanticReviewRouteErrorV01 {
  status?: string;
  project?: SemanticReviewListRouteResponseV01["project"];
  work_initialization?: SemanticReviewListRouteResponseV01["work_initialization"];
  proposals?: SemanticReviewListRouteResponseV01["proposals"];
  proposal?: SemanticReviewDetailRouteResponseV01["proposal"];
}

interface SemanticReviewDecisionResponseV01 {
  status?: string;
  error_code?: string | null;
  transition_requested?: boolean;
}

interface SemanticReviewRevisionResponseV01 {
  status?: string;
  error_code?: string | null;
  proposal_id?: string;
}

interface SemanticReviewStrategicAnalysisResponseV01 {
  status?:
    | "inserted"
    | "exact_replay"
    | "unavailable"
    | "model_denied"
    | "model_timeout"
    | "model_cancelled"
    | "model_failed"
    | "malformed_output"
    | "source_conflict"
    | "stale_base"
    | "proposal_admission_failed";
  error_code?: string | null;
  proposal_id?: string | null;
  reason?: string | null;
  retryable?: boolean;
  model_invocation_count?: 0 | 1;
  source_proposal_unchanged?: true;
}

interface SemanticReviewMutationResponseV01 {
  status?: string;
  error_code?: string | null;
}

interface FirstWorkMutationResponseV01 {
  status?: "inserted" | "exact_replay" | "error";
  error_code?: string | null;
  execution_started?: false;
  run_created?: false;
}

function publicErrorCode(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 96) {
    return "semantic_review_request_failed";
  }
  return /^[a-z0-9_:-]+$/.test(value)
    ? value
    : "semantic_review_request_failed";
}

function publicStrategicReason(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value.length > 160) {
    return "bounded request unavailable";
  }
  return /^[a-z0-9_:-]+$/.test(value)
    ? value.replaceAll("_", " ")
    : "bounded request unavailable";
}

function firstWorkErrorCopyV01(value: unknown): string {
  return value === "first_work_active_selection_conflict"
    ? "The current project changed before first work was saved. Reload and review the current project."
    : value === "first_work_root_unavailable"
      ? "The project folder is unavailable. Reconnect it from Continuities before defining work."
      : value === "first_work_already_defined" ||
          value === "first_work_state_changed"
        ? "Project work changed before this definition was saved. Reload to continue from the current work."
        : value === "first_work_goal_invalid"
          ? "Enter a goal between 1 and 2,000 characters."
          : value === "first_work_definition_too_large" ||
              value === "first_work_packet_budget_exceeded"
            ? "Shorten the complete definition before saving."
          : value === "first_work_success_criteria_invalid"
            ? "Add 1 to 12 success criteria, each no longer than 500 characters."
            : value === "first_work_non_goals_invalid"
              ? "Use no more than 12 out-of-scope entries, each no longer than 500 characters."
              : "First work could not be saved. Nothing was started; review the fields and try again.";
}

function workRevisionConflictV01(value: unknown): boolean {
  return [
    "work_revision_current_packet_changed",
    "work_revision_execution_started",
    "work_revision_history_changed",
    "work_revision_active_selection_conflict",
    "work_revision_root_unavailable",
    "work_revision_project_binding_changed",
    "work_revision_source_comparison_changed",
    "work_revision_not_eligible",
    "work_revision_limit_reached",
  ].includes(String(value));
}

function workRevisionErrorCopyV01(value: unknown): string {
  return value === "work_revision_project_binding_changed" || value === "work_revision_source_comparison_changed"
    ? "This project's folder, direction or selected work sources changed before saving."
    : value === "work_revision_current_packet_changed"
    ? "Another revision was saved first. The current work definition has been reloaded."
    : value === "work_revision_execution_started" ||
        value === "work_revision_history_changed"
      ? "Work started or blocking work history appeared before this revision was saved. Continue through the review and decision flow."
      : value === "work_revision_active_selection_conflict"
        ? "The active project changed before this revision was saved. The current project sources have been reloaded."
        : value === "work_revision_root_unavailable"
          ? "The project folder became unavailable. Reconnect it from Continuities before revising work."
          : value === "work_revision_limit_reached"
            ? "This project reached the bounded pre-execution revision limit. Start the current work or continue through the later review flow."
            : value === "first_work_goal_invalid"
              ? "Enter a goal between 1 and 2,000 characters."
              : value === "first_work_success_criteria_invalid"
                ? "Add 1 to 12 success criteria, each no longer than 500 characters."
                : value === "first_work_non_goals_invalid"
                  ? "Use no more than 12 out-of-scope entries, each no longer than 500 characters."
                  : value === "first_work_definition_too_large" ||
                      value === "work_revision_packet_invalid"
                    ? "Shorten the complete work definition before saving."
                    : "The work definition could not be revised. Nothing was started; reload and review the current work.";
}

function semanticReviewProposalHref(proposalId: string | undefined): string {
  return proposalId && /^episode-delta-proposal:[a-f0-9]{24}$/.test(proposalId)
    ? `/workbench/semantic-review/${proposalId.replace(":", "~")}`
    : "/workbench/semantic-review";
}

function aiWorkplaneEntryPresentation(
  sessionState: OperatorSessionStateV01,
  privateView: PrivateSemanticReviewViewV01 | null,
  homeState: ReturnType<typeof buildAIWorkplaneHomeViewV01>["state"],
  selectedCandidateBinding: {
    proposal_id: string;
    candidate_id: string;
  } | null,
): { state: AIWorkplaneShellStateV01; label: string } {
  if (sessionState.status !== "authenticated") {
    return sessionState.status === "checking"
      ? { state: "loading", label: "Checking local review access" }
      : { state: "access_required", label: "Local review access required" };
  }
  if (!privateView) {
    return { state: "loading", label: "Loading current review" };
  }
  if (privateView.kind === "list") {
    return {
      state: homeState,
      label:
        homeState === "change_completion"
          ? "Decision saved · project unchanged"
          : homeState === "change_decision"
            ? "Needs your decision"
            : homeState === "delegated_approval"
              ? "Waiting for your approval"
              : homeState === "delegated_resume"
                ? "Codex work interrupted"
                : homeState === "delegated_cancelling"
                  ? "Codex work stopping"
                  : homeState === "delegated_ready"
                    ? "Ready to delegate"
            : homeState === "result_ready"
              ? "Result ready"
              : homeState === "work_in_progress"
                ? "Work in progress"
                : homeState === "no_project"
                  ? "No current project"
                : homeState === "guidance_unavailable"
                  ? "Current guidance unavailable"
                  : homeState === "first_work_definition"
                    ? "First work not defined"
                    : homeState === "work_instructions_unavailable"
                      ? "Current work needs refresh"
                    : "No current decision",
    };
  }
  const exact = semanticReviewDetailEntryPresentationV01(
    privateView.value.proposal,
    selectedCandidateBinding?.proposal_id ===
      privateView.value.proposal.proposal.proposal_id
      ? selectedCandidateBinding.candidate_id
      : null,
  );
  return exact.state === "pending_proposal"
    ? { state: "change_decision", label: exact.label }
    : exact.state === "decided_proposal" ||
        exact.state === "transition_blocked"
      ? {
          state: "change_completion",
          label: exact.label,
        }
      : { state: "change_applied", label: exact.label };
}
