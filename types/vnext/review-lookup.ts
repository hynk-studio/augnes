export interface ReviewLookupStep {
  from_source_binding: string;
  reference: string;
  to_source_binding: string;
}

export interface ReviewLookupPath { steps: ReviewLookupStep[] }

export const REVIEW_LOOKUP_NOTE_MARKER = "Source lookup paths retained with this review.";

export interface RetainedReviewLookup {
  reviewed_packet_ref: string;
  source_refs: string[];
  lookup_paths: ReviewLookupPath[];
}
