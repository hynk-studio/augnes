import assert from "node:assert/strict";
import { test } from "node:test";
import { createPypiReadBudget, normalizePypiPackage, normalizeStableVersion, readPypiRelease } from "../lib/intake/pypi-release-observation";

const name = "sample-project";
const project = "https://pypi.org/project/" + name + "/";
const indexUrl = "https://pypi.org/simple/" + name + "/";
const versionUrl = (version: string) => "https://pypi.org/pypi/" + name + "/" + version + "/json";
const upload = (time: string, yanked = false) => ({ filename: "sample_project.whl", upload_time_iso_8601: time, yanked });
const index = (versions: string[]) => ({ name, meta: { "api-version": "1.4" }, files: [], versions });
const page = (version: string, urls: unknown[], yanked = false) => ({ info: { name, version, yanked }, urls });
const stamp = "2024-07-19T14:39:26.268765Z";

function registry(documents: Record<string, unknown>) {
  const visited: string[] = [];
  const signals = new Set<AbortSignal>();
  const fetcher: typeof fetch = async (input, init) => {
    const url = String(input);
    visited.push(url);
    assert.equal(init?.redirect, "manual");
    assert.equal(init?.credentials, "omit");
    assert(init?.signal instanceof AbortSignal);
    signals.add(init.signal);
    assert.deepEqual([...new Headers(init?.headers).keys()], ["accept"]);
    const document = documents[url];
    if (document instanceof Response) return document;
    if (document === undefined) return new Response(null, { status: 404 });
    return Response.json(document);
  };
  return { fetcher, visited, signals };
}

test("validates PyPI identifiers and normalizes public final/post versions", () => {
  assert.equal(normalizePypiPackage("Sample._-Project"), name);
  for (const value of ["", "-a", "a.", "a/b", "a\n", "a?x", "가", {}, null]) assert.equal(normalizePypiPackage(value), null);
  assert.equal(normalizeStableVersion(" V01!000.02_REV-03 "), "1!0.2.post3");
  assert.equal(normalizeStableVersion("001.02-1"), "1.2.post1");
  assert.equal(normalizeStableVersion("1.0post"), "1.0.post0");
  for (const value of ["1.0rc1", "1.0.dev1", "1.2+local", "1..2", "2-", "1/../../x", {}, null]) assert.equal(normalizeStableVersion(value), null);
});

test("follows the newest newer stable release with a non-yanked upload and fixed public URL", async () => {
  const docs = registry({
    [indexUrl]: index(["1.99", "1.100", "2.0.1rc1", "2.0.post5.dev1", "3.0+build", "2.0", "2.1", "2.2"]),
    [versionUrl("2.2")]: page("2.2", [upload(stamp)], true),
    [versionUrl("2.1")]: page("2.1", []),
    [versionUrl("2.0")]: page("2.0", [
      upload("2024-07-18T00:00:00Z", true), upload("2024-07-19T14:39:26.268766Z"), upload(stamp),
    ]),
  });
  const result = await readPypiRelease("Sample__Project", "1.100", docs.fetcher);
  assert.equal(result.status, "available");
  assert.equal(result.source_url, project);
  assert.deepEqual(result.release, { version: "2.0", url: project + "2.0/", published_at: stamp });
  assert(Number.isFinite(Date.parse(result.checked_at)));
  assert.deepEqual(docs.visited, [indexUrl, versionUrl("2.2"), versionUrl("2.1"), versionUrl("2.0")]);
});

test("compares epochs, arbitrary integer precision, padded releases and post releases", async () => {
  const large = "1!1.90071992547409930.post11";
  const docs = registry({
    [indexUrl]: index(["2.0", "1!1.90071992547409930.post9", "1!1.90071992547409929.post12", large]),
    [versionUrl(large)]: page(large, [upload(stamp)]),
  });
  assert.equal((await readPypiRelease(name, "1!1.90071992547409930.post10", docs.fetcher)).release?.version, large);
  const tied = registry({ [indexUrl]: index(["v1.0", "1.0.0", "1.0.0.0", "0.9.99", "1.10.dev23"]) });
  assert.equal((await readPypiRelease(name, "1.0", tied.fetcher)).status, "waiting");
  assert.deepEqual(tied.visited, [indexUrl]);
});

test("a yanked or fileless release is not an available candidate", async () => {
  const docs = registry({ [indexUrl]: index(["2", "3"]), [versionUrl("2")]: page("2", []),
    [versionUrl("3")]: page("3", [upload(stamp, true)]) });
  const result = await readPypiRelease(name, "1", docs.fetcher);
  assert.equal(result.status, "waiting");
  assert.equal(result.release, null);
});

test("an incomplete or inconsistent registry response stays unavailable", async () => {
  for (const invalid of [
    { info: { name: "wrong-project", version: "2", yanked: false }, urls: [upload(stamp)] },
    page("3", [upload(stamp)]), page("2", [upload("2024-02-31T00:00:00Z")]),
    page("2", [upload("9999-01-01T00:00:00Z")]),
    page("2", [{ filename: "x.whl", upload_time_iso_8601: stamp }]),
    new Response("{}", { status: 503 }), new Response("not JSON", { headers: { "Content-Type": "application/json" } }),
    new Response(null, { status: 302, headers: { Location: "https://example.test/" } }),
  ]) {
    const docs = registry({ [indexUrl]: index(["2"]), [versionUrl("2")]: invalid });
    assert.equal((await readPypiRelease(name, "1", docs.fetcher)).status, "unavailable");
    assert.deepEqual(docs.visited, [indexUrl, versionUrl("2")]);
  }
  for (const invalid of [null, { ...index([]), versions: null }, { ...index([]), name: "other" }, { ...index([]), meta: { "api-version": "2.0" } }]) {
    const docs = registry({ [indexUrl]: invalid });
    assert.equal((await readPypiRelease(name, "1", docs.fetcher)).status, "unavailable");
  }
});

test("a bounded check never declares waiting when older candidates remain uninspected", async () => {
  const releases = Array.from({ length: 10 }, (_, index) => String(index + 1));
  const docs = registry(Object.fromEntries([[indexUrl, index(releases)], ...releases.map(v =>
    [versionUrl(v), page(v, [upload(stamp)], v !== "1")])]));
  assert.equal((await readPypiRelease(name, "0", docs.fetcher)).status, "unavailable");
  assert.equal(docs.visited.length, 9);
});

test("invalid inputs cause no request; oversized chunked responses are cancelled", async () => {
  const none = registry({});
  assert.equal((await readPypiRelease("https://example.test/", "1", none.fetcher)).status, "unavailable");
  assert.equal((await readPypiRelease(name, "1.1.dev1", none.fetcher)).status, "unavailable");
  assert.equal(none.visited.length, 0);
  let cancelled = false;
  const oversized = new ReadableStream<Uint8Array>({
    pull(controller) { controller.enqueue(new Uint8Array(1024 * 1024)); },
    cancel() { cancelled = true; },
  });
  const docs = registry({ [indexUrl]: new Response(oversized, { headers: { "Content-Type": "application/json" } }) });
  assert.equal((await readPypiRelease(name, "1", docs.fetcher)).status, "unavailable");
  assert(cancelled);
});

test("a single work budget covers eight projects and stops issuing requests at its ceiling", async () => {
  const projects = Array.from({ length: 10 }, (_, i) => "project-" + i);
  const documents: Record<string, unknown> = {};
  for (const projectName of projects) {
    documents["https://pypi.org/simple/" + projectName + "/"] = { ...index(["1", "2"]), name: projectName };
    documents["https://pypi.org/pypi/" + projectName + "/2/json"] = {
      info: { name: projectName, version: "2", yanked: false }, urls: [upload(stamp)],
    };
  }
  const docs = registry(documents);
  const budget = createPypiReadBudget();
  for (let i = 0; i < 8; i += 2) {
    const pair = await Promise.all(projects.slice(i, i + 2).map(p => readPypiRelease(p, "1", docs.fetcher, budget)));
    assert.deepEqual(pair.map(result => result.release?.version), ["2", "2"]);
  }
  assert.equal(docs.visited.length, 16);
  assert.equal(budget.requests, 2);
  assert.deepEqual([...docs.signals], [budget.signal]);
  assert.equal((await readPypiRelease(projects[8], "1", docs.fetcher, budget)).status, "available");
  assert.equal((await readPypiRelease(projects[9], "1", docs.fetcher, budget)).status, "unavailable");
  assert.equal(budget.requests, 0);
  assert.equal(docs.visited.length, 18);
});

test("concurrent callers debit one byte allowance and an exhausted budget sends no request", async () => {
  const document = index(["1"]);
  const size = new TextEncoder().encode(JSON.stringify(document)).byteLength;
  const docs = registry({ [indexUrl]: document });
  const budget = createPypiReadBudget();
  assert.equal(budget.bytes, 4 * 1024 * 1024);
  budget.bytes = 2 * size;
  const two = await Promise.all([
    readPypiRelease(name, "1", docs.fetcher, budget),
    readPypiRelease(name, "1", docs.fetcher, budget),
  ]);
  assert.deepEqual(two.map(result => result.status), ["waiting", "waiting"]);
  assert.equal(budget.bytes, 0);
  assert.equal((await readPypiRelease(name, "1", docs.fetcher, budget)).status, "unavailable");
  assert.equal(docs.visited.length, 2);
});

test("the shared deadline cancels a pending body and prevents later requests", async () => {
  const timer = new AbortController();
  const budget = { ...createPypiReadBudget(), signal: timer.signal };
  let cancelled = false;
  let reading: () => void = () => {};
  const started = new Promise<void>(resolve => { reading = resolve; });
  const stream = new ReadableStream<Uint8Array>({
    pull() { reading(); },
    cancel() { cancelled = true; },
  }, { highWaterMark: 0 });
  const docs = registry({ [indexUrl]: new Response(stream, { headers: { "Content-Type": "application/json" } }) });
  const pending = readPypiRelease(name, "1", docs.fetcher, budget);
  await started;
  timer.abort();
  assert.equal((await pending).status, "unavailable");
  assert.equal((await readPypiRelease(name, "1", docs.fetcher, budget)).status, "unavailable");
  assert(cancelled);
  assert.equal(docs.visited.length, 1);
});
