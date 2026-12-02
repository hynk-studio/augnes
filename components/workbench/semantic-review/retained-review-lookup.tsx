"use client";

import { useEffect, useRef, useState, type ToggleEvent } from "react";
import type { RetainedReviewLookup } from "@/types/vnext/review-lookup";
import type { ProjectWorkInitializationV01 } from "@/types/vnext/project-work-initialization";
import { useProjectClientFetch } from "./project-client-scope";

type SelectedSources = ProjectWorkInitializationV01["selected_source_context"];

export function ReviewLookupReadout({ lookup, selectedSources }: { lookup: RetainedReviewLookup; selectedSources: SelectedSources }) {
  const refs = new Set(lookup.source_refs);
  for (const path of lookup.lookup_paths) for (const step of path.steps) {
    refs.add(step.from_source_binding);
    refs.add(step.to_source_binding);
  }
  // Use labels already visible in this same current work. A historical source
  // no longer selected is still identifiable without fetching its old body.
  const labels = new Map(selectedSources?.map(note => [note.source_ref, note.compatibility_source_ref?.external_id]));
  labels.set(lookup.reviewed_packet_ref, "Reviewed work packet");
  const name = (ref: string) => `${labels.get(ref) ?? "Source"} (${ref.slice(7, 19)})`;
  return <div>
    <strong>Sources cited by the reviewer</strong>
    <ul>{lookup.source_refs.map(ref => <li key={ref}>{name(ref)}</li>)}</ul>
    <strong>Lookup paths recorded by Augnes</strong>
    {lookup.lookup_paths.map(path => <ol key={JSON.stringify(path.steps)}>
      {path.steps.map(step => <li key={step.to_source_binding}>
        {name(step.from_source_binding)} → <code>{step.reference}</code> → {name(step.to_source_binding)}
      </li>)}
    </ol>)}
    <details><summary>Exact source bindings</summary>
      <p>Reviewed work packet · <code style={{ overflowWrap: "anywhere" }}>{lookup.reviewed_packet_ref}</code></p>
      <ul>{[...refs].map(ref => <li key={ref}>{name(ref)} · <code style={{ overflowWrap: "anywhere" }}>{ref}</code></li>)}</ul>
    </details>
  </div>;
}

export function RetainedReviewLookupPanel({ projectId, packetFingerprint, sourceBinding, selectedSources, onAccessRefused }: {
  projectId: string; packetFingerprint: string; sourceBinding: string; selectedSources: SelectedSources; onAccessRefused: (code?: string) => void;
}) {
  const fetch = useProjectClientFetch();
  const pending = useRef<AbortController | null>(null);
  const [result, setResult] = useState<RetainedReviewLookup | "loading" | "changed" | "unavailable" | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  async function toggle(event: ToggleEvent<HTMLDetailsElement>) {
    if (event.target !== event.currentTarget) return;
    pending.current?.abort();
    if (!event.currentTarget.open) { setResult(null); return; }
    const controller = new AbortController();
    pending.current = controller;
    setResult("loading");
    try {
      const response = await fetch("/api/vnext/operator/project-continuity", {
        method: "POST", credentials: "same-origin", cache: "no-store", signal: controller.signal,
        headers: { "content-type": "application/json" }, body: JSON.stringify({ action: "read_retained_review_lookup",
          expected_project_id: projectId, expected_current_packet_fingerprint: packetFingerprint, source_binding: sourceBinding }),
      });
      const body = await response.json();
      if (controller.signal.aborted) return;
      if (response.status === 401 || response.status === 403) onAccessRefused(body.error_code);
      if (response.status === 409) setResult("changed");
      else setResult(response.ok && body.status === "retained_review_lookup" && body.lookup ? body.lookup : "unavailable");
    } catch {
      if (!controller.signal.aborted) setResult("unavailable");
    }
  }

  return <details data-retained-review-lookup onToggle={toggle}>
    <summary>Cited sources and lookup paths</summary>
    {result === "loading" && <p role="status">Reading the saved review…</p>}
    {result === "changed" && <p role="status">Current work changed. Refresh to inspect its selected review.</p>}
    {result === "unavailable" && <p role="status">The saved review’s lookup details are unavailable.</p>}
    {result && typeof result === "object" && <ReviewLookupReadout lookup={result} selectedSources={selectedSources} />}
  </details>;
}
