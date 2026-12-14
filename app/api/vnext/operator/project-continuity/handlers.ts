import { isHistoricalProjectSelectionRevision } from "@/lib/vnext/project-selection";
import { ProjectDirectionError } from "@/lib/vnext/persistence/project-direction-store";
import { inspectRevisableProjectWorkChainV01 } from "@/lib/vnext/runtime/project-work-revision";
import { NewProjectWorkPreparationErrorV01 } from "@/lib/vnext/runtime/new-project-work-preparation";
import { AuthoredSuccessorTaskErrorV01 } from "@/lib/vnext/authored-successor-task";
import { ProjectRunResultReadErrorV01 } from "@/lib/vnext/runtime/project-run-result-read-model";
import { WorkExpectationError } from "@/lib/vnext/work-expectation";
import { compareResultWorkSourcesV01, defineAuthoredSuccessorTaskV01, previewResultWorkV01, readResultWorkPreparationV01,
  type ResultWorkBindingV01, type DefineAuthoredSuccessorTaskRequestV01 } from "@/lib/vnext/runtime/authored-successor-task";
import type Database from "better-sqlite3";
import { NextResponse } from "next/server";
import { buildSelectedWorkSourceEntry, compareSelectedWorkSources, SelectedWorkSourceError } from "@/lib/intake/selected-work-source-comparison";
import { recallRetainedWorkSources, resolveRetainedWorkSources } from "@/lib/intake/retained-work-source-recall";
import { readRetainedReviewLookup } from "@/lib/vnext/runtime/retained-review-lookup";

import {
  VNextLocalOperatorSessionErrorV01,
  assertVNextLocalOperatorRequestBoundaryV01,
  authenticateVNextLocalOperatorSessionV01,
  openVNextLocalOperatorDatabaseV01,
  readBoundedVNextLocalOperatorBodyV01,
  readVNextLocalOperatorCredentialFromRequestV01,
  assertVNextLocalReviewEnabledV01,
  readVNextLocalReviewProfileV01,
  resolveVNextLocalReviewConfigV01,
  serializeVNextLocalOperatorSessionCookieV01,
  type VNextLocalOperatorPilotConfigV01,
  type VNextLocalOperatorSecretSourceV01,
} from "@/lib/vnext/runtime/local-operator-session";
import { readVNextLocalRuntimeClockNowV01, type VNextLocalRuntimeClockV01 } from "@/lib/vnext/runtime/local-runtime-clock";
import { buildHostedResearchProjectionV02, HostedResearchProjectionErrorV02 } from "@/lib/vnext/adapters/hosted-research-projection";
import { readCanonicalProjectIdentityV01 } from "@/lib/vnext/persistence/project-identity-registry";
import { readActiveProjectSelectionV01 } from "@/lib/vnext/persistence/project-lifecycle-registry";
import {
  VNextOperatorPilotContinuityErrorV01,
  projectVNextOperatorPilotContinuityV01,
  inspectVNextOperatorPilotPacketLineageV01,
} from "@/lib/vnext/runtime/operator-pilot-project-continuity";
import {
  VNextOperatorPilotContextUseReviewErrorV01,
  recordVNextOperatorPilotContextUseReviewV01,
} from "@/lib/vnext/runtime/operator-pilot-context-use-review";
import {
  defineInitialProjectWorkV01,
  isProjectWorkInitializationErrorV01,
  readProjectWorkInitializationV01,
} from "@/lib/vnext/runtime/project-work-initialization";
import {
  ProjectWorkRevisionErrorV01,
  revisePreExecutionProjectWorkV01,
  previewNewProjectWorkV01,
  readProjectWorkRevisionEligibilityStrictV01,
} from "@/lib/vnext/runtime/project-work-revision";
import { PreExecutionProjectWorkRevisionErrorV01 } from "@/lib/vnext/runtime/pre-execution-project-work-revision";

const ROUTE_VERSION = "vnext_operator_project_continuity_route.v0.1" as const;
const SECURITY_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  Pragma: "no-cache",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy": "frame-ancestors 'none'",
} as const;

interface HandlerOptionsV01 {
  environment?: NodeJS.ProcessEnv;
  clock?: VNextLocalRuntimeClockV01;
  secret_source?: VNextLocalOperatorSecretSourceV01;
  open_database?: (config: VNextLocalOperatorPilotConfigV01) => Database.Database;
}

export function createVNextOperatorProjectContinuityHandlerV01(
  options: HandlerOptionsV01 = {},
) {
  return async function GET(request: Request): Promise<NextResponse> {
    let db: Database.Database | null = null;
    try {
      const environment = options.environment ?? process.env;
      assertVNextLocalReviewEnabledV01(environment);
      const url = assertVNextLocalOperatorRequestBoundaryV01(request, {
        mutating: false,
      });
      if ([...url.searchParams.keys()].length > 0) {
        throw new VNextOperatorPilotContinuityErrorV01(
          "operator_pilot_continuity_query_forbidden",
          400,
        );
      }
      const credential = readVNextLocalOperatorCredentialFromRequestV01(request);
      const config = resolveVNextLocalReviewConfigV01({
        environment,
        credential,
        clock: options.clock,
      });
      db = (options.open_database ?? openVNextLocalOperatorDatabaseV01)(config);
      // All consumers of this current read share one SQLite snapshot. The
      // existing owners still determine scope, selection and packet lineage.
      const { continuity, work_initialization } = db.transaction(() => {
        const at = readVNextLocalRuntimeClockNowV01(options.clock, "project_continuity_read");
        const clock = { now: () => at };
        authenticateVNextLocalOperatorSessionV01(db!, { config, credential, clock });
        return {
          continuity: projectVNextOperatorPilotContinuityV01(db!, { config, clock }),
          work_initialization: readProjectWorkInitializationV01(db!, config, { evaluated_at: at }),
        };
      })();
      return jsonResponse({
        ok: true,
        route_version: ROUTE_VERSION,
        status: "project_continuity",
        project: {
          workspace_id: config.workspace_id,
          project_id: config.project_id,
        },
        continuity,
        work_initialization,
        projection_is_read_only: true,
        authentication_boundary:
          "local_secret_possession_only_not_external_identity",
        semantic_authority_granted: false,
      });
    } catch (error) {
      return errorResponse(error);
    } finally {
      db?.close();
    }
  };
}

export function createVNextOperatorContextUseReviewHandlerV01(
  options: HandlerOptionsV01 = {},
) {
  return async function POST(request: Request): Promise<NextResponse> {
    let db: Database.Database | null = null;
    let includePacketBudgetDiagnostics = false;
    try {
      const environment = options.environment ?? process.env;
      assertVNextLocalReviewEnabledV01(environment);
      const url = assertVNextLocalOperatorRequestBoundaryV01(request, {
        mutating: true,
      });
      if ([...url.searchParams.keys()].length > 0) {
        throw new VNextOperatorPilotContextUseReviewErrorV01(
          "operator_pilot_context_use_review_query_forbidden",
          400,
        );
      }
      const credential = readVNextLocalOperatorCredentialFromRequestV01(request);
      const config = resolveVNextLocalReviewConfigV01({
        environment,
        credential,
        clock: options.clock,
      });
      db = (options.open_database ?? openVNextLocalOperatorDatabaseV01)(config);
      // A native revision carries up to 32,000 selected-entry bytes plus the
      // bounded definition and bindings. Other operator routes retain 16 KiB.
      const body = await readBoundedVNextLocalOperatorBodyV01(request, 64_000);
      const companionPreparation = readVNextLocalReviewProfileV01(environment) === "companion_first_work_v1";
      if (companionPreparation && ![
        "define_initial_project_work",
        "compare_selected_work_sources",
        "lookup_retained_work_sources",
        "read_retained_review_lookup",
        "revise_pre_execution_project_work",
        "preview_new_project_work",
        "prepare_new_project_work",
        "export_hosted_snapshot",
        "read_result_work_preparation",
        "compare_result_work_sources",
        "preview_result_work",
        "prepare_result_work",
      ].includes(body.action as string)) {
        throw new VNextLocalOperatorSessionErrorV01("operator_pilot_disabled", 404);
      }
      if (body.action === "read_retained_review_lookup") {
        const keys = ["action", "expected_current_packet_fingerprint", "expected_project_id", "source_binding"];
        const { expected_current_packet_fingerprint, expected_project_id, source_binding } = body;
        if (Object.keys(body).sort().join(",") !== keys.join(",") || typeof expected_project_id !== "string" ||
          typeof expected_current_packet_fingerprint !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(expected_current_packet_fingerprint) ||
          typeof source_binding !== "string" || !/^sha256:[a-f0-9]{64}$/u.test(source_binding)) {
          throw new VNextOperatorPilotContinuityErrorV01("review_lookup_request_invalid", 400);
        }
        const lookup = db.transaction(() => {
          authenticateVNextLocalOperatorSessionV01(db!, { config, credential, clock: options.clock });
          const work = readProjectWorkInitializationV01(db!, config, { evaluated_at: options.clock?.now() });
          if (expected_project_id !== work.project_id || work.current_packet?.packet_fingerprint !== expected_current_packet_fingerprint) {
            throw new VNextOperatorPilotContinuityErrorV01("review_lookup_current_work_changed", 409);
          }
          return readRetainedReviewLookup(db!, work, source_binding);
        })();
        if (!lookup) throw new VNextOperatorPilotContinuityErrorV01("review_lookup_unavailable", 404);
        return jsonResponse({ ok: true, status: "retained_review_lookup", lookup, projection_is_read_only: true });
      }
      if (body.action === "export_hosted_snapshot") {
        const keys = ["action", "expected_active_project_id", "expected_active_selection_revision",
          "expected_current_packet_id", "expected_current_packet_fingerprint"];
        if (Object.keys(body).sort().join(",") !== keys.sort().join(",") ||
          typeof body.expected_active_project_id !== "string" ||
          !isHistoricalProjectSelectionRevision(body.expected_active_selection_revision) ||
          typeof body.expected_current_packet_id !== "string" ||
          typeof body.expected_current_packet_fingerprint !== "string") {
          throw new VNextOperatorPilotContinuityErrorV01("hosted_snapshot_request_invalid", 400);
        }
        // One SQLite read snapshot, including authentication. These existing
        // owners determine currentness; never mix captures or retry a subset.
        const projection = db.transaction(() => {
          authenticateVNextLocalOperatorSessionV01(db!, { config, credential, clock: options.clock });
          const project = readCanonicalProjectIdentityV01(db!, config);
          const captured_at = readVNextLocalRuntimeClockNowV01(options.clock, "hosted_snapshot_capture");
          const initialization = readProjectWorkInitializationV01(db!, config, { evaluated_at: captured_at });
          const active_selection = readActiveProjectSelectionV01(db!, config.workspace_id);
          if (!initialization.current_packet || !initialization.current_work) {
            throw new HostedResearchProjectionErrorV02("current_work_unavailable");
          }
          if (body.expected_active_project_id !== config.project_id ||
            active_selection?.project_id !== body.expected_active_project_id ||
            active_selection.selection_revision !== body.expected_active_selection_revision ||
            initialization.current_packet.packet_id !== body.expected_current_packet_id ||
            initialization.current_packet.packet_fingerprint !== body.expected_current_packet_fingerprint) {
            throw new HostedResearchProjectionErrorV02("current_read_binding_mismatch");
          }
          const packet_lineage = inspectVNextOperatorPilotPacketLineageV01(db!, {
            config, ...initialization.current_packet,
          });
          return buildHostedResearchProjectionV02({
            project, initialization, active_selection, packet_lineage,
            captured_at,
          });
        })();
        // Construct the complete file only after admission. No server-side file,
        // export record, session rotation, or product write is involved.
        return new NextResponse(`${JSON.stringify(projection, null, 2)}\n`, {
          headers: {
            ...SECURITY_HEADERS,
            "Content-Type": "application/json; charset=utf-8",
            "Content-Disposition": 'attachment; filename="augnes-hosted-research-projection.v0.2.json"',
          },
        });
      }
      if (["read_result_work_preparation", "compare_result_work_sources", "preview_result_work", "prepare_result_work"].includes(body.action as string)) {
        authenticateVNextLocalOperatorSessionV01(db, { config, credential, clock: options.clock });
        const fields = body.action === "read_result_work_preparation" ? ["action", "receipt_id"] :
          body.action === "compare_result_work_sources" ? ["action", "binding", "notes"] :
          body.action === "preview_result_work" ? ["action", "binding", "definition", "selected_sources"] : ["action", "request"];
        // Transport-only opt-in: never enters the authored request or packet.
        if (Object.hasOwn(body, "include_packet_budget_diagnostics")) {
          if (!["preview_result_work", "prepare_result_work"].includes(body.action as string) || body.include_packet_budget_diagnostics !== true)
            throw new AuthoredSuccessorTaskErrorV01("successor_task_request_fields");
          fields.push("include_packet_budget_diagnostics");
        }
        if (Object.keys(body).sort().join(",") !== fields.sort().join(",")) throw new AuthoredSuccessorTaskErrorV01("successor_task_request_fields");
        includePacketBudgetDiagnostics = body.include_packet_budget_diagnostics === true;
        if (body.action === "prepare_result_work") {
          const workRequest = body.request as DefineAuthoredSuccessorTaskRequestV01;
          if (!workRequest?.selected_sources) throw new AuthoredSuccessorTaskErrorV01("successor_task_source_selection_required");
          const result = await defineAuthoredSuccessorTaskV01(db, { config, credential, request: workRequest, clock: options.clock, secret_source: options.secret_source });
          return jsonResponse({ ok: true, status: result.status, packet_id: result.packet.packet_id,
            packet_fingerprint: result.packet.integrity.fingerprint, execution_started: false, run_created: false,
            semantic_state_changed: false, transition_created: false, execution_authority_granted: false }, 201,
          serializeVNextLocalOperatorSessionCookieV01({ request, value: result.session_admission.cookie_value,
            expires_at: result.session_admission.cookie_expires_at, max_age_seconds: result.session_admission.cookie_max_age_seconds, secure: url.protocol === "https:" }));
        }
        const result = db.transaction(() => {
          const shared = { config, clock: options.clock };
          if (body.action === "read_result_work_preparation") {
            if (typeof body.receipt_id !== "string") throw new AuthoredSuccessorTaskErrorV01("successor_task_request_binding");
            return { status: "result_work_preparation", ...readResultWorkPreparationV01(db!, { ...shared, receipt_id: body.receipt_id }) };
          }
          if (!body.binding || typeof body.binding !== "object") throw new AuthoredSuccessorTaskErrorV01("successor_task_request_binding");
          const binding = body.binding as ResultWorkBindingV01;
          if (body.action === "compare_result_work_sources") {
            if (!Array.isArray(body.notes) || body.notes.length > 8) throw new AuthoredSuccessorTaskErrorV01("successor_task_source_selection_invalid");
            return { status: "selected_source_comparison", comparison: compareResultWorkSourcesV01(db!, { ...shared, binding, notes: body.notes }) };
          }
          return { status: "result_work_preview", ...previewResultWorkV01(db!, { ...shared, session_id: credential.session_id, binding,
            definition: body.definition, selected_sources: body.selected_sources as DefineAuthoredSuccessorTaskRequestV01["selected_sources"] }) };
        })();
        return jsonResponse({ ok: true, ...result, projection_is_read_only: true });
      }
      if (body.action === "compare_selected_work_sources" || body.action === "lookup_retained_work_sources") {
        authenticateVNextLocalOperatorSessionV01(db, { config, credential, clock: options.clock });
        const lookup = body.action === "lookup_retained_work_sources";
        const retained = lookup || body.retained_source_refs !== undefined;
        const selectionBound = retained || companionPreparation || body.expected_project_work_binding !== undefined;
        const keys = ["action", "expected_current_packet_fingerprint", "expected_current_packet_id",
          ...(lookup ? ["query"] : ["notes"]),
          ...(selectionBound ? ["expected_active_project_id", "expected_active_selection_revision"] : []),
          ...(body.expected_project_work_binding !== undefined ? ["expected_project_work_binding"] : []),
          ...(!lookup && retained ? ["retained_source_refs"] : [])];
        if (Object.keys(body).sort().join(",") !== keys.sort().join(",") ||
          (!lookup && (!Array.isArray(body.notes) || body.notes.length > 8))) {
          throw new ProjectWorkRevisionErrorV01("selected_source_context_invalid", 400);
        }
        const result = db.transaction(() => {
          if (selectionBound) {
            const eligibility = readProjectWorkRevisionEligibilityStrictV01(db!, config, { evaluated_at: options.clock?.now() });
            const projectBound = body.expected_project_work_binding !== undefined;
            if (!eligibility.eligible || body.expected_active_project_id !== config.project_id ||
              (projectBound ? typeof body.expected_project_work_binding !== "string" ||
                body.expected_project_work_binding !== eligibility.project_work_binding
                : eligibility.active_project_id !== body.expected_active_project_id ||
                  eligibility.active_selection_revision !== body.expected_active_selection_revision)) {
              throw new ProjectWorkRevisionErrorV01("retained_source_work_selection_changed_or_unavailable", 409);
            }
          }
          const chain = inspectRevisableProjectWorkChainV01(db!, config);
          if (!chain.projection_current || chain.tip_packet.packet_id !== body.expected_current_packet_id ||
            chain.tip_packet.integrity.fingerprint !== body.expected_current_packet_fingerprint) {
            throw new ProjectWorkRevisionErrorV01("work_revision_current_packet_changed", 409);
          }
          if (lookup) return { recall: recallRetainedWorkSources(chain, body.query) };
          const sources = resolveRetainedWorkSources(chain, body.retained_source_refs ?? []);
          return { comparison: compareSelectedWorkSources(chain.tip_packet,
            [...(body.notes as unknown[]).map((note) => buildSelectedWorkSourceEntry(config, note)), ...sources.entries], sources.refs) };
        })();
        return jsonResponse({ ok: true, status: lookup ? "retained_source_recall" : "selected_source_comparison", ...result, projection_is_read_only: true });
      }
      if (body.action === "define_initial_project_work") {
        const result = defineInitialProjectWorkV01(db, {
          config,
          credential,
          request: body,
          clock: options.clock,
          secret_source: options.secret_source,
        });
        return jsonResponse(
          {
            ok: true,
            route_version: ROUTE_VERSION,
            status: result.status,
            work_initialization: readProjectWorkInitializationV01(db, config, { evaluated_at: options.clock?.now() }),
            definition: result.definition,
            run_created: result.run_created,
            execution_started: result.execution_started,
            provider_called: result.provider_called,
            project_files_written: result.project_files_written,
            proposal_created: result.proposal_created,
            review_decision_created: result.review_decision_created,
            transition_created: result.transition_created,
            semantic_state_changed: result.semantic_state_changed,
            semantic_authority_granted: false,
            execution_authority_granted: false,
          },
          result.status === "inserted" ? 201 : 200,
          serializeVNextLocalOperatorSessionCookieV01({ request,
            value: result.session_admission.cookie_value,
            expires_at: result.session_admission.cookie_expires_at,
            max_age_seconds:
              result.session_admission.cookie_max_age_seconds,
            secure: url.protocol === "https:",
          }),
        );
      }
      if (body.action === "preview_new_project_work") {
        const preview = db.transaction(() => {
          authenticateVNextLocalOperatorSessionV01(db!, { config, credential, clock: options.clock });
          return previewNewProjectWorkV01(db!, config, body, options.clock?.now());
        })();
        return jsonResponse({ ok: true, ...preview });
      }
      if (body.action === "revise_pre_execution_project_work" || body.action === "prepare_new_project_work") {
        const result = revisePreExecutionProjectWorkV01(db, {
          config,
          credential,
          request: body,
          clock: options.clock,
          secret_source: options.secret_source,
        });
        return jsonResponse(
          {
            ok: true,
            route_version: ROUTE_VERSION,
            status: result.status,
            work_initialization: readProjectWorkInitializationV01(db, config, { evaluated_at: options.clock?.now() }),
            definition: result.definition,
            run_created: result.run_created,
            execution_started: result.execution_started,
            provider_called: result.provider_called,
            project_files_written: result.project_files_written,
            proposal_created: result.proposal_created,
            review_decision_created: result.review_decision_created,
            transition_created: result.transition_created,
            semantic_state_changed: result.semantic_state_changed,
            semantic_authority_granted: false,
            execution_authority_granted: false,
          },
          result.status === "inserted" ? 201 : 200,
          serializeVNextLocalOperatorSessionCookieV01({ request,
            value: result.session_admission.cookie_value,
            expires_at: result.session_admission.cookie_expires_at,
            max_age_seconds:
              result.session_admission.cookie_max_age_seconds,
            secure: url.protocol === "https:",
          }),
        );
      }
      const result = recordVNextOperatorPilotContextUseReviewV01(db, {
        config,
        credential,
        request: body,
        clock: options.clock,
        secret_source: options.secret_source,
      });
      return jsonResponse(
        {
          ok: true,
          route_version: ROUTE_VERSION,
          status: result.status,
          review: result.review,
          semantic_state_changed: false,
          transition_created: false,
          packet_created: false,
          authentication_boundary:
            "local_secret_possession_only_not_external_identity",
          semantic_authority_granted: false,
        },
        result.status === "inserted" ? 201 : 200,
        serializeVNextLocalOperatorSessionCookieV01({ request,
          value: result.session_admission.cookie_value,
          expires_at: result.session_admission.cookie_expires_at,
          max_age_seconds: result.session_admission.cookie_max_age_seconds,
          secure: url.protocol === "https:",
        }),
      );
    } catch (error) {
      return errorResponse(error, includePacketBudgetDiagnostics);
    } finally {
      db?.close();
    }
  };
}

function errorResponse(error: unknown, includePacketBudgetDiagnostics = false): NextResponse {
  if (error instanceof AuthoredSuccessorTaskErrorV01 || error instanceof ProjectRunResultReadErrorV01) return jsonResponse({ ok: false, status: "error", error_code: error.code,
    ...(includePacketBudgetDiagnostics && error instanceof AuthoredSuccessorTaskErrorV01 && error.packet_budget
      ? { packet_budget: error.packet_budget } : {}),
    semantic_authority_granted: false, execution_authority_granted: false }, 409);
  if (error instanceof HostedResearchProjectionErrorV02) {
    return jsonResponse({
      ok: false, route_version: ROUTE_VERSION, status: "error",
      error_code: `hosted_snapshot_${error.code}`,
      semantic_authority_granted: false,
      execution_authority_granted: false,
    }, 409);
  }
  const known =
    error instanceof VNextLocalOperatorSessionErrorV01 ||
    (error instanceof ProjectDirectionError && error.code === "project_direction_history_bound") ||
    error instanceof VNextOperatorPilotContinuityErrorV01 ||
    error instanceof VNextOperatorPilotContextUseReviewErrorV01 ||
    error instanceof NewProjectWorkPreparationErrorV01 || error instanceof ProjectWorkRevisionErrorV01 ||
    error instanceof SelectedWorkSourceError || error instanceof WorkExpectationError ||
    error instanceof PreExecutionProjectWorkRevisionErrorV01 ||
    isProjectWorkInitializationErrorV01(error);
  const disabled =
    error instanceof VNextLocalOperatorSessionErrorV01 &&
    error.code === "operator_pilot_disabled";
  return jsonResponse(
    {
      ok: false,
      route_version: ROUTE_VERSION,
      status: disabled ? "not_found" : "error",
      error_code: disabled
        ? "not_found"
        : known
          ? error.code
          : "operator_pilot_continuity_read_failed",
      semantic_authority_granted: false,
    },
    disabled ? 404 : known ? error.status : 500,
  );
}

function jsonResponse(
  body: unknown,
  status = 200,
  cookie?: string,
): NextResponse {
  const headers = new Headers(SECURITY_HEADERS);
  if (cookie) headers.append("Set-Cookie", cookie);
  return NextResponse.json(body, {
    status,
    headers,
  });
}
