"use client";

import { useEffect, useState } from "react";
import { useProjectClientHref } from "@/components/workbench/semantic-review/project-client-scope";
import { publicBlankStateTextV01 } from "@/lib/vnext/blank-state/blank-state-view";
import {
  activityCheckpoint,
  activityDifferenceText,
  activityWindowLimit,
  compareActivity,
  readActivityCheckpoint,
  type ActivityView,
} from "@/lib/vnext/project-home/activity-checkpoint";

type SavedView = { key: string; raw: string | null; error?: string };

const unavailable = "This browser cannot save a comparison point. Recent entries are still available.";

export function useActivityCheckpoint(view: ActivityView | null) {
  const current = view && activityCheckpoint(view);
  const key = current && `augnes.activity.v1.${current.scope}`;
  const [saved, setSaved] = useState<SavedView | null>(null);
  const [busy, setBusy] = useState(false);
  const scopedHref = useProjectClientHref();

  useEffect(() => {
    if (!key) return;
    function refresh() {
      if (!key) return;
      try {
        setSaved({ key, raw: localStorage.getItem(key) });
      } catch {
        setSaved({ key, raw: null, error: unavailable });
      }
    }
    function onStorage(event: StorageEvent) {
      if (!event.key || event.key === key) refresh();
    }
    refresh();
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("pageshow", refresh);
    };
  }, [key]);

  if (!view || !current || !key) return { comparison: null, control: null };
  const local = saved?.key === key ? saved : null;
  const previous = readActivityCheckpoint(
    local?.raw ?? null, current.scope, view.limits.recent_activity_items,
  );
  const comparison = compareActivity(view, previous);
  const hasPoint = local != null && local.raw !== null;
  const stale = hasPoint && previous !== null && !comparison;
  const blocked = !local || local.error === unavailable || busy;

  async function change(clear: boolean) {
    if (!key || !local || blocked || (!clear && hasPoint && !comparison)) return;
    setBusy(true);
    try {
      // The lock and the fresh read keep stale tabs from silently replacing a
      // different snapshot. Never promote a background read into a check.
      await navigator.locks.request(key, () => {
        const actual = localStorage.getItem(key);
        if (actual !== local.raw) {
          setSaved({ key, raw: actual, error: "Another tab changed the comparison point. Check it again." });
          return;
        }
        const raw = clear ? null : JSON.stringify(current);
        if (raw === null) localStorage.removeItem(key);
        else localStorage.setItem(key, raw);
        setSaved({ key, raw });
      });
    } catch {
      setSaved({ ...local, error: unavailable });
    } finally {
      setBusy(false);
    }
  }

  const control = (
    <details className="blank-state-disclosure" data-activity-comparison="">
      <summary>Compare recent activity</summary>
      <p className="blank-state-meta">
        Compare saved results, decisions and applied changes. People sharing this browser
        profile and operator share the point. Marking a view grants no approval.
      </p>
      <p role="status">
        {!local ? "Checking this browser…" : local.error ?? (comparison
          ? `${activityDifferenceText(comparison)} Checked view ${comparison.previous_view}.`
          : stale ? "This view cannot be compared with the saved point. Reload the project."
          : hasPoint ? "Invalid comparison point. Clear it to start again."
          : "No view marked yet.")}
      </p>
      <p className="blank-state-meta">Current view {current.view_at}.</p>
      {current.has_older ? <p>{activityWindowLimit}</p> : null}
      {view.recent_activity.items.length ? (
        <ol>
          {view.recent_activity.items.map((item, index) => (
            <li key={current.entry_keys[index]}>
              {comparison?.added.includes(item) ? <strong>New in view · </strong> : null}
              {item.workbench_entry
                ? <a href={scopedHref(item.workbench_entry.href)}>{publicBlankStateTextV01(item.summary)}</a>
                : publicBlankStateTextV01(item.summary)}
              <p className="blank-state-meta">{publicBlankStateTextV01(item.outcome)} · {item.occurred_at}</p>
            </li>
          ))}
        </ol>
      ) : <p>No entries yet.</p>}
      <div className="activity-comparison-actions">
        <button type="button" disabled={blocked || (hasPoint && !comparison)}
          onClick={() => void change(false)}>Mark this view as checked</button>
        {hasPoint ? <button type="button" disabled={blocked}
          onClick={() => void change(true)}>Clear comparison point</button> : null}
      </div>
    </details>
  );
  return { comparison, control };
}
