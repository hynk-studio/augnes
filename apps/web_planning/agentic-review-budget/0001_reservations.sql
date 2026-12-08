-- Initialize only the dedicated publisher-funded inference budget binding.
-- A reservation is spent even if the upstream response is lost.
CREATE TABLE IF NOT EXISTS agentic_review_reservations (
  visitor TEXT NOT NULL CHECK (length(visitor) = 64)
) STRICT;

CREATE INDEX IF NOT EXISTS agentic_review_reservations_by_visitor
  ON agentic_review_reservations(visitor);
