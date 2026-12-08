import { projectTemporalConditions } from "../../../lib/temporal-interpretation/conditions";
import { parseStrictIsoTimestampV01 } from "../../../lib/vnext/strict-iso-timestamp";
import { canonical, exact, fail, reference, workRef, type Revision } from "./contract";
import type { FileEntry } from "./files";
import { choosePublication, parsePublicationPolicy, publicationTermsFilename } from "./publication-policy";
import { parseReturnTerms, returnTermsFilename } from "./return-terms";
import { exactReturn } from "./return-use";
import { downloadFile, headsCurrent, readEnvelopes, type Store } from "./store";

type Finding = "yes" | "no" | "unknown";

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

  const declarations = request.exchange.artifacts.map(({ file }, index) => ({file, index}))
    .filter(({file}) => file.name === returnTermsFilename || file.name === publicationTermsFilename);
  const declaration = declarations.length === 1 ? declarations[0] : null;
  const termsFile = declaration?.file;
  const bytes = declaration && declaration.file.bytes <= 4096 ? (await downloadFile(store, request, declaration.index, true)).bytes : null;
  const terms = bytes && termsFile?.name === returnTermsFilename ? parseReturnTerms(bytes) : null;
  const policy = bytes && termsFile?.name === publicationTermsFilename ? parsePublicationPolicy(termsFile.name, bytes) : null;
  const files = returned?.exchange?.artifacts;
  const index = fileIndex ?? files?.findIndex(({ file }) => file.name === (policy?.edition.name ?? terms?.filename));
  const file = index === undefined ? undefined : files?.[index]?.file;
  let editionPolicy = null;
  let deadlinePassed: Finding = "unknown", timely: Finding = "unknown", release: Finding = "unknown";
  if (policy && policy.edition.digest !== null) {
    const now = Date.parse(at), receivedAt = returned ? Date.parse(returned.recorded_at) : null;
    const approved = {edition:{name:policy.edition.name,digest:policy.edition.digest},fallback:policy.fallback};
    const choice = choosePublication(policy, approved, { now, receivedAt, returned: files?.map(a => a.file) ?? [],
      originals: request.exchange.artifacts.map(a => a.file) });
    let eligible = null;
    if (choice) {
      const source = choice.kind === "returned" ? returned! : request;
      const verified = await downloadFile(store, source, choice.index, true);
      eligible = {kind:choice.kind, source:reference(source), file:identity(verified.file)};
    }
    deadlinePassed = now > policy.deadline ? "yes" : "no";
    timely = receivedAt !== null && receivedAt <= policy.deadline && file?.name === approved.edition.name &&
      file.digest === approved.edition.digest ? "yes" : "no";
    if (timely === "yes" && (choice?.kind !== "returned" || choice.index !== index)) await downloadFile(store, returned!, index!, true);
    release = choice && (fileIndex === undefined || (choice.kind === "returned" && choice.index === fileIndex)) ? "yes" : "no";
    editionPolicy = { ...approved, receipt_deadline:new Date(policy.deadline).toISOString(), grace_until:new Date(policy.grace_until).toISOString(),
      not_before:policy.opens === 0 ? null : new Date(policy.opens).toISOString(),
      expires_at:policy.expires === Number.MAX_SAFE_INTEGER ? null : new Date(policy.expires).toISOString(), eligible };
  }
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
    terms_status: terms ? "declared" : editionPolicy ? "edition_policy" : declarations.length ? "invalid" : "missing",
    terms_file: termsFile ? identity(termsFile) : null, terms, ...(editionPolicy ? {edition_policy:editionPolicy} : {}),
    receipt: returned ? { ref: reference(returned), recorded_at: returned.recorded_at, file: file ? identity(file) : null } : null,
    deadline_passed: deadlinePassed, timely_return: timely, release_eligible: release,
  };
}
