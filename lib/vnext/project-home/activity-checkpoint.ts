import type {
  ActivityComparison,
  ProjectHomeProjectionV01,
  ProjectHomeRecentActivityV01,
} from "@/types/vnext/project-home";

// This is a comparison between displayed snapshots, never an approval or a
// receipt that the operator personally read every event in the project.
type WindowKeys = NonNullable<ProjectHomeRecentActivityV01["comparison"]>;
export type ActivityCheckpoint = WindowKeys & { view_at: string };
export type ActivityView = Pick<ProjectHomeProjectionV01,
  "workspace_id" | "project_id" | "generated_at" | "recent_activity" | "limits"
>;

const digest = /^sha256:[0-9a-f]{64}$/u;

function validWindow(value: WindowKeys, limit: number): boolean {
  return typeof value.scope === "string" && digest.test(value.scope) &&
    Array.isArray(value.entry_keys) && value.entry_keys.length <= limit &&
    value.entry_keys.every(key => typeof key === "string" && digest.test(key)) &&
    new Set(value.entry_keys).size === value.entry_keys.length &&
    typeof value.has_older === "boolean" &&
    (!value.has_older || value.entry_keys.length === limit);
}

export function activityCheckpoint(view: ActivityView): ActivityCheckpoint | null {
  const { comparison, items, state } = view.recent_activity;
  if (!comparison || state.status !== (items.length ? "available" : "empty") ||
      !validWindow(comparison, view.limits.recent_activity_items) ||
      comparison.entry_keys.length !== items.length ||
      !Number.isFinite(Date.parse(view.generated_at))) return null;
  return {
    scope: comparison.scope,
    entry_keys: comparison.entry_keys,
    has_older: comparison.has_older,
    view_at: new Date(view.generated_at).toISOString(),
  };
}

// Browser storage is untrusted. Never use it for copy, links or source references.
export function readActivityCheckpoint(
  raw: string | null, scope: string, limit: number,
): ActivityCheckpoint | null {
  if (!raw || raw.length > 1024) return null;
  try {
    const value = JSON.parse(raw);
    if (value?.scope !== scope || Object.keys(value).length !== 4 ||
        !validWindow(value, limit) ||
        typeof value.view_at !== "string" ||
        new Date(value.view_at).toISOString() !== value.view_at) return null;
    return value;
  } catch {
    return null;
  }
}

export function compareActivity(
  view: ActivityView, previous: ActivityCheckpoint | null,
): ActivityComparison | null {
  const current = activityCheckpoint(view);
  if (!previous || !current || current.scope !== previous.scope ||
      Date.parse(current.view_at) < Date.parse(previous.view_at)) return null;
  // An older tab, restoration, or a missing record cannot establish an interval.
  if (!current.has_older && (previous.has_older ||
      previous.entry_keys.some(key => !current.entry_keys.includes(key)))) return null;
  return {
    workspace_id: view.workspace_id,
    project_id: view.project_id,
    previous_view: previous.view_at,
    current_view: current.view_at,
    added: view.recent_activity.items.filter((_, index) =>
      !previous.entry_keys.includes(current.entry_keys[index]!)),
    partial: previous.has_older || current.has_older,
  };
}

export function activityDifferenceText(diff: ActivityComparison): string {
  const count = diff.added.length;
  return count === 0
    ? "No new entries in the visible activity."
    : `${count} new ${count === 1 ? "entry" : "entries"} in the visible activity.`;
}

export const activityWindowLimit =
  "Only the five most recent entries are shown. Other changes may be outside this comparison.";
