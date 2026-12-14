import assert from "node:assert/strict";
import type Database from "better-sqlite3";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createVNextOperatorContextUseReviewHandlerV01 } from "../app/api/vnext/operator/project-continuity/handlers";
import { ReviewLookupReadout } from "../components/workbench/semantic-review/retained-review-lookup";
import { buildSelectedWorkSourceEntry, selectedWorkSourceInput } from "../lib/intake/selected-work-source-comparison";
import { readRetainedReviewLookup } from "../lib/vnext/runtime/retained-review-lookup";
import { readProjectWorkInitializationV01 } from "../lib/vnext/runtime/project-work-initialization";
import { consumeVNextLocalOperatorBootstrapV01, issueVNextLocalOperatorBootstrapV01,
  VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01 } from "../lib/vnext/runtime/local-operator-session";
import type { RetainedReviewLookup } from "../types/vnext/review-lookup";

type Scope = { workspace_id: string; project_id: string };

/** Exercise the Browser read against an actual deliberately saved review response note. */
export async function checkRetainedReviewLookup(db: Database.Database, scope: Scope, foreign: Scope, sourceBinding: string) {
  const config = { ...scope, database_path: db.name, operator_id: "operator:lookup-browser", enabled: true } as const;
  const environment = { NODE_ENV: "test" as const, AUGNES_VNEXT_OPERATOR_PILOT_ENABLED: "1", AUGNES_DB_PATH: db.name,
    AUGNES_VNEXT_OPERATOR_WORKSPACE_ID: scope.workspace_id, AUGNES_VNEXT_OPERATOR_PROJECT_ID: scope.project_id,
    AUGNES_VNEXT_OPERATOR_ID: config.operator_id };
  const cookieFor = (s: Scope) => {
    const c = { ...config, ...s }, bootstrap = issueVNextLocalOperatorBootstrapV01(db, { config: c });
    return `${VNEXT_LOCAL_OPERATOR_SESSION_COOKIE_V01}=${consumeVNextLocalOperatorBootstrapV01(db,
      { config: c, bootstrap_token: bootstrap.bootstrap_token }).cookie_value}`;
  };
  const cookie = cookieFor(scope), foreignCookie = cookieFor(foreign);
  const handler = createVNextOperatorContextUseReviewHandlerV01({ environment });
  const work = readProjectWorkInitializationV01(db, scope);
  const selected = work.selected_source_context!.find(entry => entry.source_ref === sourceBinding)!;
  const request = (credentials: string, projectId: string, binding: string, packet = work.current_packet!.packet_fingerprint) =>
    handler(new Request("http://127.0.0.1/api/vnext/operator/project-continuity", { method: "POST",
      headers: { host: "127.0.0.1", origin: "http://127.0.0.1", cookie: credentials, "Augnes-Project-Id": projectId, "content-type": "application/json" },
      body: JSON.stringify({ action: "read_retained_review_lookup", expected_project_id: projectId,
        expected_current_packet_fingerprint: packet, source_binding: binding }) }));
  const response = await request(cookie, scope.project_id, sourceBinding);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.projection_is_read_only, true);
  const lookup = body.lookup as RetainedReviewLookup;
  assert.deepEqual(Object.keys(lookup).sort(), ["lookup_paths", "reviewed_packet_ref", "source_refs"]);
  const steps = lookup.lookup_paths[0]!.steps, origin = steps[0]!.from_source_binding, terminal = steps.at(-1)!.to_source_binding;
  assert.deepEqual(lookup.source_refs, [terminal]);
  assert(!lookup.source_refs.includes(origin), "The connecting source was only followed");
  const html = renderToStaticMarkup(createElement(ReviewLookupReadout, { lookup, selectedSources: work.selected_source_context }));
  assert(html.indexOf("Sources cited by the reviewer") < html.indexOf("Lookup paths recorded by Augnes"));
  for (const text of [terminal, origin, ...steps.map(step => step.reference)]) assert(html.includes(text));
  assert(!JSON.stringify(lookup).includes(selected.bounded_summary!), "Selected review bodies are outside this metadata response");
  assert.equal((await request("", scope.project_id, sourceBinding)).status, 401);
  assert.equal((await request(foreignCookie, scope.project_id, sourceBinding)).status, 403);
  assert.equal((await request(cookie, scope.project_id, sourceBinding, `sha256:${"f".repeat(64)}`)).status, 409);
  const other = readProjectWorkInitializationV01(db, foreign);
  assert.equal((await request(foreignCookie, foreign.project_id, sourceBinding, other.current_packet!.packet_fingerprint)).status, 404);

  const input = selectedWorkSourceInput(selected);
  const forged = buildSelectedWorkSourceEntry(scope, { ...input, text: input.text.replace("\n", "\nUnattributed replacement.\n") });
  assert.equal(readRetainedReviewLookup(db, { ...work, selected_source_context: [forged] }, forged.source_ref!), null);

  const responseRef = `sha256:${input.source.slice("note_ref:augnes-review:".length)}`;
  db.exec("SAVEPOINT browser_lookup_corruption");
  try {
    db.prepare("UPDATE vnext_review_requests SET response_json=json_set(response_json, '$.lookup_paths[0].steps[0].reference','forged') WHERE response_ref=?").run(responseRef);
    assert.throws(() => readRetainedReviewLookup(db, work, sourceBinding), /review_saved_state_inspection_failed/);
  } finally {
    db.exec("ROLLBACK TO browser_lookup_corruption; RELEASE browser_lookup_corruption");
  }
}
