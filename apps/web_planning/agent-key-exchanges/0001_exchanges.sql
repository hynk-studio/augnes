-- Separate disposable D1 for the loopback client credentials grant.
-- Never restore a grant from a project backup. Drain for the maximum
-- assertion lifetime before replacing this store. No raw proofs or tokens.
CREATE TABLE agent_key_exchange (
  assertion_hash TEXT PRIMARY KEY NOT NULL,
  token_hash TEXT UNIQUE NOT NULL,
  client_id TEXT NOT NULL,
  grant_hash TEXT NOT NULL,
  expires INTEGER NOT NULL
) STRICT;
CREATE INDEX agent_key_exchange_expiry ON agent_key_exchange(expires);
