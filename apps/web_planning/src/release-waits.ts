import type { SelectedWorkSourceInput } from "../../../types/vnext/project-work-revision";
import { SELECTED_WORK_SOURCE_LIMITS } from "../../../lib/intake/selected-work-source-comparison";
import {
  createPypiReadBudget, normalizePypiPackage, normalizeStableVersion, readPypiRelease, type PypiReleaseObservation,
} from "../../../lib/intake/pypi-release-observation";
import {
  binding, boundedText, exact, fail, headBinding, reference, sameBinding, workRef,
  type Revision, type WorkRef,
} from "./contract";

const profile = "augnes.pypi-release-wait.v1";
const label = "Deferred item / revisit condition";
type Condition = { package_name: string; after_version: string; decision: string; next_check: string };
type ReleaseWait = Condition & { note_ref: string; basis: WorkRef };

function condition(input: Record<string, unknown>): Condition {
  const package_name = normalizePypiPackage(input.package_name);
  const after_version = normalizeStableVersion(input.after_version);
  if (!package_name || !after_version) fail("invalid_release_condition");
  return { package_name, after_version, decision: boundedText(input.decision, true), next_check: boundedText(input.next_check, true) };
}

const projectUrl = (name: string) => `https://pypi.org/project/${name}/`;

// Preparation only. The ordinary authored-note writer owns selection, review,
// capacity, idempotency, historical recovery and removal of this declaration.
export function prepareReleaseWait(head: Revision, input: Record<string, unknown>): SelectedWorkSourceInput {
  exact(input, "workspace_id,project_id,expected,package_name,after_version,decision,next_check");
  if (!sameBinding(binding(input.expected), headBinding(head))) fail("refresh_required", 409);
  const fields = condition(input);
  const text = JSON.stringify({ profile, basis: reference(head), ...fields });
  if ([...text].length > SELECTED_WORK_SOURCE_LIMITS.characters) fail("release_wait_note_too_large");
  return { label, source: projectUrl(fields.package_name), provenance: "user_declaration", observed_at: null, text };
}

export function selectedReleaseWaits(chain: Revision[]): ReleaseWait[] {
  const head = chain.at(-1);
  if (!head) return [];
  const waits: ReleaseWait[] = [];
  for (const entry of head.sources) {
    if (entry.why_included !== label || entry.trust_class !== "user_declaration" || !entry.source_ref ||
        !entry.compatibility_source_ref?.external_id?.startsWith("https://pypi.org/project/")) continue;
    const material = head.relations?.materials.find(item => item.source_ref === entry.source_ref);
    if (material && material.kind !== "authored") continue;
    try {
      const data: unknown = JSON.parse(entry.bounded_summary ?? "");
      exact(data, "profile,basis,package_name,after_version,decision,next_check");
      if (data.profile !== profile) continue;
      const basis = workRef(data.basis);
      const original = chain[basis.revision - 1];
      // A quote, returned file or declaration copied to a different work does
      // not subscribe that work. The sealed original revision must be present.
      if (basis.work_id !== head.work_id || basis.revision >= head.revision ||
          !original || original.fingerprint !== basis.fingerprint) continue;
      const fields = condition(data);
      if (entry.compatibility_source_ref.external_id !== projectUrl(fields.package_name)) continue;
      waits.push({ note_ref: entry.source_ref, basis, ...fields });
    } catch {
      // Free-form deferred notes, including old notes, remain ordinary text.
    }
  }
  return waits;
}

export function releaseWaitCount(chain: Revision[]) {
  const count = selectedReleaseWaits(chain).length;
  return count ? { release_wait_count: count } : {};
}

export async function observeReleaseWaits(waits: ReleaseWait[]) {
  if (!waits.length) return [];
  const budget = createPypiReadBudget();
  const readings = new Map<string, Promise<PypiReleaseObservation>>();
  const result: (ReleaseWait & { observation: PypiReleaseObservation })[] = [];
  let next = 0;
  async function readNext() {
    while (next < waits.length) {
      const index = next++;
      const wait = waits[index];
      const key = `${wait.package_name}@${wait.after_version}`;
      let reading = readings.get(key);
      if (!reading) {
        reading = readPypiRelease(wait.package_name, wait.after_version, fetch, budget);
        readings.set(key, reading);
      }
      result[index] = { ...wait, observation: await reading };
    }
  }
  await Promise.all(Array.from({ length: Math.min(2, waits.length) }, readNext));
  return result;
}
