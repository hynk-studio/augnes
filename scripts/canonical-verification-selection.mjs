import { CODEX_REUSE_PHASE_IDS } from "./codex-reuse-verification-ownership.mjs";
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, openSync, readSync } from "node:fs";

export const GUIDE_BRIEF_COMPONENT_TEST = "scripts/test-vnext-guide-brief-interaction-component.ts";
export const RECIPIENT_BROWSER = "web-succession-browser";
export const RECIPIENT_CHECKS = Object.freeze({
  "web-recipient-typecheck": { args: ["run", "web:typecheck"], npm: true, timeoutMs: 300_000 },
  "web-recipient-build": { args: ["scripts/build-web-planning.mjs", "verify-recipient"], timeoutMs: 120_000 },
  "web-continuation-client": { args: ["scripts/verify-recipient-continuation-client.mjs"], timeoutMs: 60_000 },
  [RECIPIENT_BROWSER]: { args: ["scripts/run-web-planning.mjs", "succession-browser"], timeoutMs: 240_000 },
});
export const RECIPIENT_CHECK_IDS = Object.freeze(Object.keys(RECIPIENT_CHECKS));
export const TARGETED_DEPENDENCIES = Object.freeze(["dependencies-root", "dependencies-nested", "dependencies-web-planning"]);

export function targetedDependencies(checks) {
  // The common runner loads tsx from root. Companion discovery also loads the
  // Apps SDK. The isolated Web checks use the root tools and Web packages.
  const needs = new Set();
  for (const id of checks) {
    if (id === "web-continuation-client") continue; // Node built-ins and a tracked source file.
    if (CODEX_REUSE_PHASE_IDS.includes(id)) {
      needs.add("dependencies-root");
      needs.add("dependencies-nested");
    } else if (RECIPIENT_CHECK_IDS.includes(id) && id !== RECIPIENT_BROWSER) {
      needs.add("dependencies-root");
      needs.add("dependencies-web-planning");
    } else {
      return TARGETED_DEPENDENCIES;
    }
  }
  return TARGETED_DEPENDENCIES.filter(id => needs.has(id));
}

const recipientClient = "apps/web_planning/src/continuation-client.js.txt";
const recipientPage = "apps/web_planning/src/continuation-page.ts";
const recipientTests = new Set([
  "scripts/test-web-planning-continuation-client.mjs", "scripts/browser-web-planning-succession.mjs",
]);
const maxSelectionBytes = 4096;
const sha = /^[0-9a-f]{40}$/u;
const inlineSchema = "augnes.verification-selection.v1";
const compactSchema = "augnes.verification-selection.v2";

export function readVerificationSelection(file) {
  const fd = openSync(file, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > maxSelectionBytes) throw new Error("invalid verification selection file");
    const bytes = Buffer.alloc(maxSelectionBytes + 1);
    let size = 0;
    while (size < bytes.length) {
      const count = readSync(fd, bytes, size, bytes.length - size, null);
      if (!count) break;
      size += count;
    }
    if (size > maxSelectionBytes) throw new Error("verification selection exceeds the size limit");
    const value = JSON.parse(bytes.toString("utf8", 0, size));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid verification selection file");
    return value;
  } finally {
    closeSync(fd);
  }
}

function validReviewList(items) {
  return Array.isArray(items) && items.length > 0 &&
    items.every(item => typeof item === "string" && item && !/[\u0000-\u001f\u007f]/u.test(item)) &&
    new Set(items).size === items.length;
}

// The planner supplies its complete, unique, code-unit-sorted list. Bind the
// target too, so editing the outer SHAs cannot carry a review to a new diff.
export function reviewObligationsBinding({ baseSha, headSha, treeSha }, obligations) {
  if (!validReviewList(obligations)) return null;
  return { count: obligations.length, sha256: selectionDigest([compactSchema, baseSha, headSha, treeSha, obligations]) };
}

// Shape only. The planner independently recomputes the obligations before
// either the executor or the receipt reader can use a resolution.
export function hasResolvedReview(selection) {
  const resolved = selection?.resolved_review_obligations;
  if (selection?.schema === inlineSchema) return validReviewList(resolved);
  return selection?.schema === compactSchema && resolved !== null && typeof resolved === "object" &&
    !Array.isArray(resolved) && Object.keys(resolved).sort().join(",") === "count,sha256" &&
    Number.isSafeInteger(resolved.count) && resolved.count > 0 &&
    typeof resolved.sha256 === "string" && /^[0-9a-f]{64}$/u.test(resolved.sha256);
}

export function validateVerificationSelection(value, { baseSha, headSha, treeSha, allowedChecks }) {
  const resolved = value?.resolved_review_obligations;
  const keys = "base,checks,head,reason," + (resolved === undefined ? "" : "resolved_review_obligations,") + "schema,tree";
  if (!value || Object.keys(value).sort().join(",") !== keys ||
      (resolved === undefined ? value.schema !== inlineSchema : !hasResolvedReview(value)) ||
      ![baseSha, headSha, treeSha].every(v => sha.test(v)) ||
      value.base !== baseSha || value.head !== headSha || value.tree !== treeSha ||
      typeof value.reason !== "string" || !value.reason.trim() || value.reason.length > 640 ||
      /[\u0000-\u001f\u007f]/u.test(value.reason) || !Array.isArray(value.checks) ||
      !value.checks.length || value.checks.length > allowedChecks.length ||
      new Set(value.checks).size !== value.checks.length || value.checks.some(id => !allowedChecks.includes(id))) {
    throw Object.assign(new Error("invalid or stale exact-target verification selection"), { code: "invalid_verification_selection" });
  }
  return { schema: value.schema, base: baseSha, head: headSha, tree: treeSha,
    checks: allowedChecks.filter(id => value.checks.includes(id)), reason: value.reason,
    ...(resolved === undefined ? {} : { resolved_review_obligations: Array.isArray(resolved)
      ? [...resolved].sort() : { count: resolved.count, sha256: resolved.sha256 } }) };
}

export function selectionDigest(selection) {
  return createHash("sha256").update(JSON.stringify(selection)).digest("hex");
}

// A proposal selects registered checks. The mixed client and page also need a
// reviewer to inspect changes to transport, grants, storage and reconciliation.
export function reviewedPathOwner(file, selection = null) {
  if (file === GUIDE_BRIEF_COMPONENT_TEST) {
    return { kind: "targeted", ownerId: "reviewed-guide-brief-unit", phaseIds: ["unit"] };
  }
  if (recipientTests.has(file)) {
    return { kind: selection ? "targeted" : "review", ownerId: "reviewed-recipient-presentation",
      reason: "select_registered_recipient_checks:" + file, phaseIds: RECIPIENT_CHECK_IDS };
  }
  if (file === recipientClient || file === recipientPage) {
    return { kind: "review", ownerId: "recipient-client-and-access",
      reason: "inspect_recipient_view_transport_and_grants:" + file, phaseIds: RECIPIENT_CHECK_IDS };
  }
  return null;
}
