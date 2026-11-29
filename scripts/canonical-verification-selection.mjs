import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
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
const recipientClient = "apps/web_planning/src/continuation-client.js.txt";
const recipientPage = "apps/web_planning/src/continuation-page.ts";
const recipientTests = new Set([
  "scripts/test-web-planning-continuation-client.mjs", "scripts/browser-web-planning-succession.mjs",
]);
const maxSelectionBytes = 4096;
const sha = /^[0-9a-f]{40}$/u;
const schema = "augnes.verification-selection.v1";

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

export function validateVerificationSelection(value, { baseSha, headSha, treeSha, allowedChecks }) {
  if (!value || Object.keys(value).sort().join(",") !== "base,checks,head,reason,schema,tree" ||
      value.schema !== schema || ![baseSha, headSha, treeSha].every(v => sha.test(v)) ||
      value.base !== baseSha || value.head !== headSha || value.tree !== treeSha ||
      typeof value.reason !== "string" || !value.reason.trim() || value.reason.length > 640 ||
      /[\u0000-\u001f\u007f]/u.test(value.reason) || !Array.isArray(value.checks) ||
      !value.checks.length || value.checks.length > allowedChecks.length ||
      new Set(value.checks).size !== value.checks.length || value.checks.some(id => !allowedChecks.includes(id))) {
    throw Object.assign(new Error("invalid or stale exact-target verification selection"), { code: "invalid_verification_selection" });
  }
  return { schema, base: baseSha, head: headSha, tree: treeSha,
    checks: allowedChecks.filter(id => value.checks.includes(id)), reason: value.reason };
}

export function selectionDigest(selection) {
  return createHash("sha256").update(JSON.stringify(selection)).digest("hex");
}

// Retain the exact pre-existing transport, access decisions, grant and write
// handlers on both sides. Only the recipient view and its UI event hooks are
// reviewable. Missing or ambiguous anchors leave this mixed source on Full.
function splitOnce(source, anchor) {
  const index = source.indexOf(anchor);
  if (index < 0 || source.indexOf(anchor, index + 1) >= 0) return null;
  return [source.slice(0, index), source.slice(index + anchor.length)];
}

function clientContract(source) {
  const view = splitOnce(source, "\nfunction showFileDecision(");
  const helpers = view && splitOnce(view[0], "\nfunction sameFile(a,b){\n  return a && b && a.name===b.name && a.digest===b.digest && a.bytes===b.bytes && a.role===b.role;\n}");
  const render = view && splitOnce(view[1], "\nfunction show(value){");
  const brief = render && splitOnce(render[0], "\nfunction showRecipientBrief(");
  const events = render && splitOnce(render[1], "\n}else if(!readOnly){\n");
  const submit = events && splitOnce(events[1], "  $('update-form').onsubmit=");
  if (!helpers || !brief || !submit) return null;
  const cleanup = splitOnce(helpers[0], "    lost=true;current=null;$('work-context').replaceChildren();\n");
  if (!cleanup) return null;
  const protectedAfterLoss = cleanup[1].replace(/^    if\(!manage && !readOnly\)show[A-Z][A-Za-z0-9]*\(\[\]\);\n/u, "");
  const wiring = submit[0].trim().split("\n").filter(Boolean);
  if (!wiring.every(line => /^ *\$\('[a-z][a-z0-9-]*'\)\.on(?:click|change)=(?:\$\('[a-z][a-z0-9-]*'\)\.onchange=)*[A-Za-z][A-Za-z0-9]*;$/u.test(line))) return null;
  const editable = helpers[1] + "\nfunction showRecipientBrief(" + brief[1];
  const fixed = [cleanup[0], protectedAfterLoss, brief[0], events[0], submit[1]];
  const hooks = wiring.flatMap(line => [...line.matchAll(/\$\('([^']+)'\)/gu)].map(match => match[1]));
  const cleanupHook = cleanup[1].match(/^    if\(!manage && !readOnly\)(show[A-Z][A-Za-z0-9]*)\(\[\]\);\n/u);
  const handlers = [...wiring.map(line => line.split("=").at(-1).slice(0, -1)), ...(cleanupHook ? [cleanupHook[1]] : [])];
  return { fixed, editable, hooks, handlers };
}

function pageContract(source) {
  const start = splitOnce(source, '<textarea id="report" maxlength="500" required></textarea>\n');
  const end = start && splitOnce(start[1], '  <label for="next-action">');
  if (!end || /[\x60$\\]/u.test(end[0])) return null;
  const controls = [];
  const tags = /<\/?(?:details|summary|label|select|option|button|small|p|span)\b([^<>]*)>/giu;
  const plain = end[0].replace(tags, (tag, attributes) => {
    if (!/^(?:\s+(?:(?:id|for|class|role|type|value|aria-label|aria-live)="[A-Za-z0-9 _-]*"|disabled|hidden|open|selected))*\s*$/u.test(attributes) ||
        /^<button\b/iu.test(tag) && !/\btype="button"/u.test(attributes)) return "<";
    for (const match of attributes.matchAll(/\sid="([a-z][a-z0-9-]*)"/gu)) controls.push(match[1]);
    return "";
  });
  const outside = start[0] + end[1];
  if (plain.includes("<") || new Set(controls).size !== controls.length ||
      controls.some(id => id === "report" || outside.includes('id="' + id + '"'))) return null;
  return { fixed: [start[0], end[1]], controls };
}

export function reviewedUnknownOwner(change, { reader, baseSha, headSha }) {
  const file = change.newPath;
  if (change.status !== "M" || change.oldMode !== "100644" || change.newMode !== "100644") return null;
  const owner = (ownerId, phaseIds) => ({ kind: "targeted", ownerId, phaseIds });
  if (file === GUIDE_BRIEF_COMPONENT_TEST) return owner("reviewed-guide-brief-unit", ["unit"]);
  if (recipientTests.has(file)) return owner("reviewed-recipient-presentation", RECIPIENT_CHECK_IDS);
  const project = file === recipientClient ? clientContract : file === recipientPage ? pageContract : null;
  if (!project) return null;
  const before = project(reader.read(baseSha, file, 256 * 1024));
  const after = project(reader.read(headSha, file, 256 * 1024));
  if (!before || !after || JSON.stringify(before.fixed) !== JSON.stringify(after.fixed)) return null;
  if (file === recipientClient) {
    const page = pageContract(reader.read(headSha, recipientPage, 256 * 1024));
    if (!page || !after.hooks.every(id => page.controls.includes(id))) return null;
    const script = fileURLToPath(new URL("./canonical-recipient-view.cjs", import.meta.url));
    const checked = spawnSync(process.execPath, ["--expose-internals", script], {
      input: JSON.stringify({ before: before.editable, after: after.editable, controls: page.controls,
        protectedSource: after.fixed.join("\n"), handlers: after.handlers }),
      env: {}, timeout: 5_000, maxBuffer: 64 * 1024, stdio: ["pipe", "pipe", "pipe"],
    });
    if (checked.status !== 0) return null;
  }
  return owner("reviewed-recipient-presentation", RECIPIENT_CHECK_IDS);
}
