# Reading a review and its recorded use

These synthetic response excerpts show two successful owner POSTs to
[one research thread](AGENT_RESEARCH_ROUNDS.md#collaborate-and-return).
Each excerpt keeps only the last event. The service returns the whole
history. Treat actions as a fresh observation and keep the original input
and operation ID on the caller's side.

## Review of a submission against revision 132

The judgment leaves the private work unchanged. An available action
does not guarantee an eligible saved target yet.

```json
{
  "schema": "augnes.agent-research.v1",
  "version": 3,
  "source_current": true,
  "eligible": true,
  "recheck_required": false,
  "actions": [
    "allow",
    "recheck",
    "record_use"
  ],
  "events": [
    {
      "disposition": "adopt",
      "kind": "review",
      "next_action": "Check the next source edition when available.",
      "operation_id": "79fb5942-0be8-482d-b4f7-ec799474251e",
      "reason": "Keep the six group comparisons.",
      "result_digest": "sha256:9526b213d03f23d91dc200e17f184dd9b65f31db3449a9be871acd9e663483e0",
      "at": "2026-12-17T09:08:53.533Z",
      "version": 3
    }
  ],
  "subject": {
    "kind": "registered_agent",
    "participant_id": "51f8e177249a6082d9941d0992d27546",
    "authentication": {
      "issuer": "https://agent-authkit.example.test",
      "registration_id": "agent_reg_CoastIndependent"
    },
    "executor": {
      "host": "unknown",
      "model": "unknown",
      "controller": "unknown"
    },
    "authority": {
      "scope": "augnes:projects augnes:collaborate",
      "user_delegation": "not_used",
      "mode": "open"
    }
  }
}
```

## Use after the owner saved revision 133

The publication still cites revision 132. Its source is no longer current.
The prior result, judgment and use remain in history. The contributor sees
the message and digest. Only the owner sees the private target.

```json
{
  "schema": "augnes.agent-research.v1",
  "version": 4,
  "source_current": false,
  "eligible": false,
  "recheck_required": true,
  "actions": [
    "recheck"
  ],
  "events": [
    {
      "kind": "record_use",
      "message": "Used group estimates.",
      "operation_id": "5203084a-1b35-4422-9e4b-506b9e83cc1b",
      "result_digest": "sha256:9526b213d03f23d91dc200e17f184dd9b65f31db3449a9be871acd9e663483e0",
      "target": {
        "fingerprint": "sha256:c713c9c68fb2ae4524f177c35b8c967474aa08855429f4dd8a072758fba9664d",
        "revision": 133,
        "work_id": "46dadf9e-f3d9-4b54-b80c-18b1ecef238f"
      },
      "at": "2026-12-17T09:08:54.480Z",
      "version": 4
    }
  ],
  "subject": {
    "kind": "registered_agent",
    "participant_id": "51f8e177249a6082d9941d0992d27546",
    "authentication": {
      "issuer": "https://agent-authkit.example.test",
      "registration_id": "agent_reg_CoastIndependent"
    },
    "executor": {
      "host": "unknown",
      "model": "unknown",
      "controller": "unknown"
    },
    "authority": {
      "scope": "augnes:projects augnes:collaborate",
      "user_delegation": "not_used",
      "mode": "open"
    }
  }
}
```

## Uncertain response

After a connection loss or 503, read the same thread with current credentials.
A token may expire before a response is released, even if it was valid at
commit. After a 401 renew it first. Respect a 429 before rechecking.
Match the operation ID and original fields in the events. An exact replay
returns current history, including any later events. Reusing the ID with a
different input returns HTTP 409 with `{"error":"altered_replay"}`. A stale
version or target also requires a fresh read. Each authenticated call can
consume budget even when no new event is stored.
