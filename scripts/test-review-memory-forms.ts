import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

const { parse }: { parse(html: string): ParentNode } =
  createRequire(import.meta.url)("next/dist/compiled/node-html-parser");

function checkTextarea(page: ParentNode, id: string, name: string, readOnly: boolean) {
  const fields = page.querySelectorAll(`#${id}`);
  assert.equal(fields.length, 1, `Expected one #${id}`);
  const field = fields[0];
  assert.equal(field.tagName, "TEXTAREA");
  assert.equal(field.hasAttribute("readonly"), readOnly, id);
  const labels = page.querySelectorAll(`label[for="${id}"]`);
  assert.equal(labels.length, 1, `Expected one label for #${id}`);
  assert.equal(labels[0].textContent.trim(), name);
}

async function main() {
  // These checks exercise the rendered page markup without loading Next's CSS modules.
  const styles = registerHooks({
    load(url, context, next) {
      if (url.endsWith(".module.css")) {
        return { format: "commonjs", source: "module.exports = {};", shortCircuit: true };
      }
      return next(url, context);
    },
  });
  try {
    const { default: Reuse } = await import("../app/perspective/memory-items/reuse/page");
    const { default: Review } = await import("../app/research-candidate/review-memory/page");
    const reuse = parse(renderToStaticMarkup(createElement(Reuse)));
    checkTextarea(reuse, "reuse-packet-json", "Structured Reuse Packet JSON", true);
    checkTextarea(reuse, "reuse-codex-brief", "Codex Memory Brief", true);
    const review = parse(renderToStaticMarkup(createElement(Review)));
    checkTextarea(review, "review-memory-activity-summary", "Add Reviewer Note Summary", false);
    checkTextarea(review, "review-memory-discard-reason", "Discard Reason", false);

    const { default: Foundation } =
      await import("../app/research-candidate/foundation-lifecycle-review-memory/page");
    const { default: Answer } =
      await import("../app/research-retrieval/final-rag-answer/review-memory/page");
    // Keep long authority flags wrappable even inside auto-sized grid tracks.
    for (const page of [
      review,
      parse(renderToStaticMarkup(createElement(Foundation))),
      parse(renderToStaticMarkup(createElement(Answer))),
    ]) {
      const shell = page.querySelector("main");
      assert.ok(shell);
      assert.match(shell.getAttribute("style") ?? "", /(?:^|;)overflow-wrap:anywhere(?:;|$)/);
    }
  } finally {
    styles.deregister();
  }
}

void main();
