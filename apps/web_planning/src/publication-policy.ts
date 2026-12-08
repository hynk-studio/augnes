import { parseStrictIsoTimestampV01 } from "../../../lib/vnext/strict-iso-timestamp";
import { exact, FINGERPRINT } from "./contract";
import { validFileName } from "./files";
import { parseReturnTerms, returnTermsFilename } from "./return-terms";
import { SCENE_FILE } from "./scene-contract";

export const publicationTermsFilename = "augnes-publication-terms.v1.json";
export interface PublicationEdition { name: string; digest: string }
export interface ApprovedPublicationEditions { edition: PublicationEdition; fallback: PublicationEdition | null }
export interface PublicationPolicy {
  edition: { name: string; digest: string | null };
  fallback: PublicationEdition | null;
  deadline: number;
  grace_until: number;
  opens: number;
  expires: number;
}

function artifactName(value: unknown): value is string {
  return validFileName(value) && value !== returnTermsFilename && value !== publicationTermsFilename && value !== SCENE_FILE;
}

function parseEdition(input: unknown): PublicationEdition {
  exact(input, "name,digest");
  if (!artifactName(input.name) || typeof input.digest !== "string" || !FINGERPRINT.test(input.digest)) {
    throw new Error("invalid_publication_edition");
  }
  return { name: input.name, digest: input.digest };
}

function sameEdition(left: PublicationEdition, right: PublicationEdition): boolean {
  return left.name === right.name && left.digest === right.digest;
}

export function parsePublicationPolicy(filename: string, bytes: Uint8Array): PublicationPolicy | null {
  if (bytes.byteLength > 4096) return null;
  if (filename === returnTermsFilename) {
    const terms = parseReturnTerms(bytes);
    if (!terms || !artifactName(terms.filename) ||
        (terms.publish !== "on_timely_receipt" && terms.publish !== "not_before")) return null;
    const deadline = parseStrictIsoTimestampV01(terms.receipt_deadline)!;
    return { edition: { name: terms.filename, digest: terms.sha256 }, fallback: null,
      deadline, grace_until: deadline, opens: terms.not_before ? parseStrictIsoTimestampV01(terms.not_before)! : 0,
      expires: Number.MAX_SAFE_INTEGER };
  }
  if (filename !== publicationTermsFilename) return null;
  try {
    const terms: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    exact(terms, "profile,edition,fallback,receipt_deadline,grace_until,not_before,expires_at");
    if (terms.profile !== "augnes.publication-terms.v1") return null;
    const edition = parseEdition(terms.edition);
    const fallback = terms.fallback === null ? null : parseEdition(terms.fallback);
    const deadline = parseStrictIsoTimestampV01(terms.receipt_deadline);
    const grace = terms.grace_until === null ? deadline : parseStrictIsoTimestampV01(terms.grace_until);
    const opens = terms.not_before === null ? 0 : parseStrictIsoTimestampV01(terms.not_before);
    const expires = terms.expires_at === null ? Number.MAX_SAFE_INTEGER : parseStrictIsoTimestampV01(terms.expires_at);
    if (deadline === null || grace === null || grace < deadline || opens === null || expires === null || expires <= opens) return null;
    return { edition, fallback, deadline, grace_until: grace, opens, expires };
  } catch {
    return null;
  }
}

// The owner can narrow a declaration by pinning a digest or omitting its fallback.
export function permitsPublicationEditions(policy: PublicationPolicy, approved: ApprovedPublicationEditions): boolean {
  const { edition, fallback } = approved;
  return policy.edition.name === edition.name && FINGERPRINT.test(edition.digest) &&
    (policy.edition.digest === null || policy.edition.digest === edition.digest) &&
    (fallback === null || (policy.fallback !== null && sameEdition(fallback, policy.fallback)));
}

interface PublicationLedger {
  now: number;
  receivedAt: number | null;
  returned: PublicationEdition[];
  originals: PublicationEdition[];
}

// The caller supplies the complete, checked request history as of its server clock.
// A late matching return cannot displace an explicitly designated original.
export function choosePublication(policy: PublicationPolicy, approved: ApprovedPublicationEditions, ledger: PublicationLedger):
    { kind: "returned" | "original"; index: number } | null {
  const { now, receivedAt } = ledger;
  if (!Number.isSafeInteger(now) || now < policy.opens || now >= policy.expires || !permitsPublicationEditions(policy, approved)) return null;
  if (receivedAt === null ? ledger.returned.length !== 0 : !Number.isSafeInteger(receivedAt)) return null;
  if (receivedAt !== null && receivedAt <= now && receivedAt <= policy.deadline) {
    const index = ledger.returned.findIndex(file => sameEdition(file, approved.edition));
    if (index >= 0) return { kind: "returned", index };
  }
  const original = approved.fallback;
  if (!original || now <= policy.grace_until) return null;
  const index = ledger.originals.findIndex(file => sameEdition(file, original));
  return index < 0 ? null : { kind: "original", index };
}
