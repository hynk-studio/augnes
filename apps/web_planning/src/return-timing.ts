import { projectTemporalConditions } from "../../../lib/temporal-interpretation/conditions";
import { parseStrictIsoTimestampV01 } from "../../../lib/vnext/strict-iso-timestamp";
import { canonical, exact, fail, FINGERPRINT, reference, workRef, type Revision } from "./contract";
import { validFileName, type FileEntry } from "./files";
import { exactReturn } from "./return-use";
import { downloadFile, headsCurrent, readEnvelopes, type Store } from "./store";

const termsFilename = "augnes-return-terms.v1.json";
interface ReturnTerms {
  profile: "augnes.return-terms.v1";
  filename: string;
  sha256: string | null;
  receipt_deadline: string;
  publish: "unspecified" | "withhold" | "on_timely_receipt" | "not_before";
  not_before: string | null;
}
type Finding = "yes" | "no" | "unknown";

function readTerms(bytes: Uint8Array): ReturnTerms | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    exact(value, "profile,filename,sha256,receipt_deadline,publish,not_before");
    if (value.profile !== "augnes.return-terms.v1" || !validFileName(value.filename) || value.filename === termsFilename ||
        (value.sha256 !== null && (typeof value.sha256 !== "string" || !FINGERPRINT.test(value.sha256))) ||
        parseStrictIsoTimestampV01(value.receipt_deadline) === null ||
        !["unspecified", "withhold", "on_timely_receipt", "not_before"].includes(value.publish) ||
        (value.publish === "not_before" ? parseStrictIsoTimestampV01(value.not_before) === null : value.not_before !== null)) return null;
    return value as ReturnTerms;
  } catch {
    return null;
  }
}

const identity = ({ name, digest }: FileEntry) => ({ name, digest });

// Only a complete, verified owner history supports a negative receipt finding.
// Grant expiry and requester dispositions have no bearing on these declared file conditions.
export async function inspectReturnTiming(store: Store, id: string, input: Record<string, unknown>, at = new Date().toISOString()) {
  exact(input, "workspace_id,project_id,request,selection");
  const req = workRef(input.request);
  if (req.work_id !== id) fail("exchange_request_unavailable", 409);
  const history = await readEnvelopes(store, id);
  const head = history.at(-1);
  if (!head) fail("work_not_found", 404);
  // Restored records can have future dates. A descendant cannot become visible before its predecessor.
  const firstFuture = history.findIndex(revision => Date.parse(revision.recorded_at) > Date.parse(at));
  const visible = firstFuture < 0 ? history : history.slice(0, firstFuture);
  const request = visible[req.revision - 1];
  if (request?.exchange?.kind !== "request" || canonical(reference(request)) !== canonical(req)) fail("exchange_request_unavailable", 409);
  let returned: Revision | undefined;
  let fileIndex: number | undefined;
  if (input.selection === null) {
    returned = visible.find(revision => revision.exchange?.basis?.fingerprint === req.fingerprint);
  } else {
    exact(input.selection, "returned,index");
    const selected = exactReturn(visible, workRef(input.selection.returned), input.selection.index);
    if (selected.request.fingerprint !== req.fingerprint) fail("invalid_return_origin", 409);
    returned = selected.returned;
    fileIndex = input.selection.index;
  }

  const termsIndex = request.exchange.artifacts.findIndex(({ file }) => file.name === termsFilename);
  const termsFile = request.exchange.artifacts[termsIndex]?.file;
  const terms = termsFile && termsFile.bytes <= 4096
    ? readTerms((await downloadFile(store, request, termsIndex, true)).bytes) : null;
  const files = returned?.exchange?.artifacts;
  const index = fileIndex ?? files?.findIndex(({ file }) => file.name === terms?.filename);
  const file = index === undefined ? undefined : files?.[index]?.file;
  let deadlinePassed: Finding = "unknown", timely: Finding = "unknown", release: Finding = "unknown";
  if (terms && termsFile) {
    const ref = termsFile.digest;
    const conditions = [{ ref, field: "deadline_at", direction: "elapsed", op: "gt", threshold_s: 0 }];
    if (terms.not_before) conditions.push({ ref, field: "valid_from", direction: "elapsed", op: "gte", threshold_s: 0 });
    const clock = projectTemporalConditions({
      decision_at: at, information_cutoff: at,
      records: [{ ref, recorded_at: request.recorded_at, deadline_at: terms.receipt_deadline, valid_from: terms.not_before }],
      conditions,
    });
    deadlinePassed = clock.conditions[0].status === "met" ? "yes" : "no";
    const matches = file?.name === terms.filename && (terms.sha256 === null || file.digest === terms.sha256);
    timely = "no";
    if (returned && index !== undefined && matches && Date.parse(returned.recorded_at) <= parseStrictIsoTimestampV01(terms.receipt_deadline)!) {
      await downloadFile(store, returned, index, true);
      timely = "yes";
    }
    if (terms.publish !== "unspecified") {
      const windowOpen = terms.publish === "on_timely_receipt" ||
        (terms.publish === "not_before" && clock.conditions[1].status === "met");
      release = timely === "yes" && windowOpen ? "yes" : "no";
    }
  }
  const observed = reference(head);
  if (!await headsCurrent(store, observed, observed)) fail("refresh_required", 409);
  return {
    decision_at: at, information_cutoff: at, ledger: reference(visible.at(-1)!), request: req,
    selection: fileIndex === undefined ? null : { returned: reference(returned!), index: fileIndex },
    terms_status: terms ? "declared" : termsFile ? "invalid" : "missing", terms_file: termsFile ? identity(termsFile) : null, terms,
    receipt: returned ? { ref: reference(returned), recorded_at: returned.recorded_at, file: file ? identity(file) : null } : null,
    deadline_passed: deadlinePassed, timely_return: timely, release_eligible: release,
  };
}
