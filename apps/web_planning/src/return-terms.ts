import { parseStrictIsoTimestampV01 } from "../../../lib/vnext/strict-iso-timestamp";
import { exact, FINGERPRINT } from "./contract";
import { validFileName } from "./files";

export const returnTermsFilename = "augnes-return-terms.v1.json";
interface ReturnTerms {
  profile: "augnes.return-terms.v1";
  filename: string;
  sha256: string | null;
  receipt_deadline: string;
  publish: "unspecified" | "withhold" | "on_timely_receipt" | "not_before";
  not_before: string | null;
}

export function parseReturnTerms(bytes: Uint8Array): ReturnTerms | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    exact(value, "profile,filename,sha256,receipt_deadline,publish,not_before");
    if (value.profile !== "augnes.return-terms.v1" || !validFileName(value.filename) || value.filename === returnTermsFilename ||
        (value.sha256 !== null && (typeof value.sha256 !== "string" || !FINGERPRINT.test(value.sha256))) ||
        parseStrictIsoTimestampV01(value.receipt_deadline) === null ||
        !["unspecified", "withhold", "on_timely_receipt", "not_before"].includes(value.publish) ||
        (value.publish === "not_before" ? parseStrictIsoTimestampV01(value.not_before) === null : value.not_before !== null)) return null;
    return value as ReturnTerms;
  } catch {
    return null;
  }
}
