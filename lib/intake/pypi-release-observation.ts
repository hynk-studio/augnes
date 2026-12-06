/** Read-only observation of a named public project. No private work data is sent to PyPI. */
export interface PypiReleaseObservation {
  status: "available" | "waiting" | "unavailable";
  source_url: string;
  checked_at: string;
  release: { version: string; url: string; published_at: string } | null;
}

const ORIGIN = "https://pypi.org";
const INDEX_JSON = "application/vnd.pypi.simple.v1+json";
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_REQUESTS = 18;
const MAX_RELEASE_DOCUMENTS = 8;
const MAX_CHECK_MS = 8_000;

export interface PypiReadBudget {
  bytes: number;
  requests: number;
  readonly signal: AbortSignal;
}

export function createPypiReadBudget(): PypiReadBudget {
  return { bytes: MAX_BYTES, requests: MAX_REQUESTS, signal: AbortSignal.timeout(MAX_CHECK_MS) };
}

export function normalizePypiPackage(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 200 || value !== value.trim() ||
      !/^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/i.test(value)) return null;
  return value.toLowerCase().replace(/[-_.]+/g, "-");
}

const digits = (value: string) => value.replace(/^0+(?=\d)/, "");

function stableVersion(value: unknown) {
  if (typeof value !== "string" || value.length > 128) return null;
  // Public final and post releases, including the spellings equivalent under PEP 440.
  const match = /^v?(?:(\d+)!)?(\d+(?:\.\d+)*)(?:-(\d+)|[-_.]?(?:post|rev|r)[-_.]?(\d*))?$/i.exec(value.trim());
  if (!match) return null;
  const epoch = digits(match[1] ?? "0");
  const segments = match[2].split(".").map(digits);
  const suffix = match[3] ?? match[4];
  const post = suffix === undefined ? null : digits(suffix || "0");
  const version = (epoch === "0" ? "" : epoch + "!") + segments.join(".") + (post === null ? "" : ".post" + post);
  return { epoch, segments, post, version };
}

export function normalizeStableVersion(value: unknown): string | null {
  return stableVersion(value)?.version ?? null;
}

type StableVersion = NonNullable<ReturnType<typeof stableVersion>>;
function lexicalOrder(left: string, right: string) {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
function compareDigits(left: string, right: string) {
  return left.length - right.length || lexicalOrder(left, right);
}
function compareVersions(left: StableVersion, right: StableVersion) {
  const epoch = compareDigits(left.epoch, right.epoch);
  if (epoch) return epoch;
  for (let i = 0; i < Math.max(left.segments.length, right.segments.length); i++) {
    const order = compareDigits(left.segments[i] ?? "0", right.segments[i] ?? "0");
    if (order) return order;
  }
  if (left.post === null) return right.post === null ? 0 : -1;
  return right.post === null ? 1 : compareDigits(left.post, right.post);
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

async function publicJson(url: string, accept: string, fetcher: typeof fetch, budget: PypiReadBudget): Promise<unknown> {
  const { signal } = budget;
  if (signal.aborted || budget.requests < 1 || budget.bytes < 1) throw Error("pypi_read_budget_exhausted");
  budget.requests--;
  const response = await fetcher(url, { headers: { Accept: accept }, credentials: "omit", redirect: "manual", signal });
  const type = response.headers.get("content-type")?.split(";", 1)[0]?.trim().toLowerCase();
  if (response.status !== 200 || !response.body || response.redirected || (response.url && response.url !== url) ||
      (type !== accept && type !== "application/json") || Number(response.headers.get("content-length")) > budget.bytes) {
    await response.body?.cancel();
    throw Error("pypi_document_unavailable");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let body = "";
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal.addEventListener("abort", cancel, { once: true });
  try {
    if (signal.aborted) throw Error("pypi_read_aborted");
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.byteLength > budget.bytes) {
        budget.bytes = 0;
        throw Error("pypi_document_too_large");
      }
      budget.bytes -= value.byteLength;
      body += decoder.decode(value, { stream: true });
    }
    if (signal.aborted) throw Error("pypi_read_aborted");
    return JSON.parse(body + decoder.decode());
  } catch (error) {
    await reader.cancel();
    throw error;
  } finally {
    signal.removeEventListener("abort", cancel);
    reader.releaseLock();
  }
}

function candidates(index: unknown, name: string, baseline: StableVersion) {
  if (!record(index) || normalizePypiPackage(index.name) !== name || !record(index.meta) ||
      typeof index.meta["api-version"] !== "string" || !/^1\.\d+$/.test(index.meta["api-version"]) ||
      !Array.isArray(index.files) || !Array.isArray(index.versions) || !index.versions.every(v => typeof v === "string")) {
    throw Error("pypi_index_invalid");
  }
  const newer = [];
  for (const label of new Set<string>(index.versions)) {
    const parsed = stableVersion(label);
    if (parsed && compareVersions(parsed, baseline) > 0) newer.push({ label, parsed });
  }
  // Equivalent labels on older projects are still separate version-page locators.
  return newer.sort((a, b) => compareVersions(b.parsed, a.parsed) || lexicalOrder(a.label, b.label));
}

function uploadTime(value: unknown): string {
  const stamp = typeof value === "string" && /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,6}))?Z$/.exec(value);
  if (!stamp) throw Error("pypi_upload_time_invalid");
  const second = stamp[1] + ".000Z";
  const instant = Date.parse(second);
  if (!Number.isFinite(instant) || new Date(instant).toISOString() !== second) throw Error("pypi_upload_time_invalid");
  // PyPI timestamps include microseconds. Equal-width UTC strings sort in temporal order.
  return stamp[1] + "." + (stamp[2] ?? "").padEnd(6, "0") + "Z";
}

function firstUpload(page: unknown, name: string, expected: StableVersion): string | null {
  if (!record(page) || !record(page.info) || normalizePypiPackage(page.info.name) !== name ||
      typeof page.info.yanked !== "boolean" || !Array.isArray(page.urls)) throw Error("pypi_release_invalid");
  const version = stableVersion(page.info.version);
  if (!version || compareVersions(version, expected) !== 0) throw Error("pypi_release_mismatch");
  if (page.info.yanked) return null;
  let first: string | null = null;
  for (const file of page.urls) {
    if (!record(file) || typeof file.yanked !== "boolean" || typeof file.filename !== "string" || !file.filename) {
      throw Error("pypi_file_invalid");
    }
    if (!file.yanked) {
      const published = uploadTime(file.upload_time_iso_8601);
      if (Date.parse(published) > Date.now()) throw Error("pypi_future_upload");
      if (first === null || published < first) first = published;
    }
  }
  return first;
}

export async function readPypiRelease(
  packageName: string,
  afterVersion: string,
  fetcher: typeof fetch = fetch,
  budget: PypiReadBudget = createPypiReadBudget(),
): Promise<PypiReleaseObservation> {
  const name = normalizePypiPackage(packageName);
  const baseline = stableVersion(afterVersion);
  const source_url = name ? ORIGIN + "/project/" + name + "/" : ORIGIN + "/";
  function result(status: PypiReleaseObservation["status"], release: PypiReleaseObservation["release"] = null): PypiReleaseObservation {
    return { status, source_url, checked_at: new Date().toISOString(), release };
  }
  if (!name || !baseline) return result("unavailable");
  try {
    const index = await publicJson(ORIGIN + "/simple/" + name + "/", INDEX_JSON, fetcher, budget);
    const newer = candidates(index, name, baseline);
    // Incomplete historical coverage must never turn into a claim that nothing has shipped.
    for (const candidate of newer.slice(0, MAX_RELEASE_DOCUMENTS)) {
      const path = encodeURIComponent(candidate.label);
      const page = await publicJson(ORIGIN + "/pypi/" + name + "/" + path + "/json", "application/json", fetcher, budget);
      const published_at = firstUpload(page, name, candidate.parsed);
      if (published_at) return result("available", { version: candidate.parsed.version, url: source_url + path + "/", published_at });
    }
    return result(newer.length > MAX_RELEASE_DOCUMENTS ? "unavailable" : "waiting");
  } catch {
    return result("unavailable");
  }
}
