"""Offline, exact-value audit of the frozen #1527 successor study; no execution."""

import argparse
import hashlib
import io
import json
from pathlib import Path, PurePosixPath
import re
import sys
import zipfile


SCOPE = ("case_id", "family", "goal", "field", "version")
VERDICTS = ("agreement", "contradiction", "no_usable_tool_result",
            "absent_or_ambiguous_submission")
MAX_BYTES = 16 * 1024 * 1024
OUTPUT_PREFIX = "Component output on requested inputs: "


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":"))


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate JSON key")
        result[key] = value
    return result


def read_json(data):
    return json.loads(data, object_pairs_hook=unique_object,
                      parse_constant=lambda _: invalid("non-finite JSON value"))


def invalid(reason):
    raise ValueError(reason)


def require(condition, reason):
    if not condition:
        invalid(reason)


def string_value(value):
    # These study fields are exact endpoint strings. Do not coerce or trim a
    # value into agreement, choose among alternatives, or parse free prose.
    return isinstance(value, str) and bool(value.strip())


def compare_field(target, observations, submission):
    """Compare one explicit field/version; preserve both availability dimensions."""
    require(all(string_value(target.get(k)) for k in (*SCOPE, "answer_call")),
            "incomplete target binding")
    selected, excluded = [], []
    for observation in observations:
        reason = None
        if any(observation.get(k) != target[k] for k in SCOPE):
            reason = "different_scope"
        elif observation.get("evidence_role") != "applicable":
            reason = "historical_or_superseded"
        elif observation.get("delivered_to_answer") != target["answer_call"]:
            reason = "not_delivered_to_this_answer"
        elif observation.get("status") != "ok" or not string_value(observation.get("value")):
            reason = "unusable_value"
        if reason:
            excluded.append({"source": observation.get("source"), "reason": reason})
        else:
            selected.append(observation)
    values = sorted(set(observation["value"] for observation in selected))
    tool_state = "available" if len(values) == 1 else "conflicting" if values else "unavailable"
    field = target["version"]
    present = isinstance(submission, dict) and field in submission
    value = submission.get(field) if present else None
    submitted_state = "value" if present and string_value(value) else "ambiguous" if present else "absent"
    if tool_state != "available":
        verdict = "no_usable_tool_result"
    elif submitted_state != "value":
        verdict = "absent_or_ambiguous_submission"
    else:
        verdict = "agreement" if value == values[0] else "contradiction"
    return {
        **target, "verdict": verdict, "tool_state": tool_state,
        "submitted_state": submitted_state, "submitted_value": value,
        "submitted_value_pointer": "/" + field,
        "tool_values": values, "sources": [entry["source"] for entry in selected],
        "excluded_sources": excluded,
    }


def read_archive(archive, expected_sha256):
    require(re.fullmatch(r"[0-9a-f]{64}", expected_sha256) is not None,
            "expected SHA-256 must be 64 lowercase hex characters")
    path = Path(archive)
    require(path.stat().st_size <= MAX_BYTES, "archive size limit")
    raw = path.read_bytes()
    require(sha256(raw) == expected_sha256, "archive fingerprint differs")
    with zipfile.ZipFile(io.BytesIO(raw)) as source:
        entries = source.infolist()
        names = [entry.filename for entry in entries]
        require(0 < len(entries) <= 256 and len(set(names)) == len(names),
                "duplicate or excessive archive members")
        require(sum(entry.file_size for entry in entries) <= MAX_BYTES, "expanded size limit")
        for name in names:
            relative = PurePosixPath(name)
            require(not relative.is_absolute() and ".." not in relative.parts and
                    "\\" not in name and str(relative) == name and not name.endswith("/"),
                    "invalid archive member")
        # Read bytes only. Never extract or execute the archive's scripts.
        members = {name: source.read(name) for name in names}
    manifest = read_json(members["manifest.json"])
    require(isinstance(manifest, dict) and isinstance(manifest.get("source_files"), dict), "invalid manifest")
    inventory = manifest["source_files"]
    require(set(inventory) == set(members) - {"manifest.json"}, "incomplete manifest")
    for name, expected in inventory.items():
        require(isinstance(expected, dict) and type(expected.get("bytes")) is int and
                len(members[name]) == expected["bytes"] and
                sha256(members[name]) == expected.get("sha256"), "member fingerprint differs: " + name)
    return members, {"bytes": len(raw), "sha256": expected_sha256,
                     "verified_members": len(inventory)}


def parse_action(text):
    if not isinstance(text, str):
        return None
    value = text.strip()
    if value.startswith("```") and value.endswith("```") and "\n" in value:
        value = value.split("\n", 1)[1].rsplit("```", 1)[0].strip()
    try:
        action = read_json(value)
    except (ValueError, RecursionError):
        return None
    return action if isinstance(action, dict) else None


def member_ref(members, name, pointer):
    return {"member": name, "sha256": sha256(members[name]), "pointer": pointer}


def audit_case(members, case_id, family, goal, arm):
    cell_name = "cells/" + case_id + ".json"
    cell = read_json(members[cell_name])
    require(isinstance(cell, dict), "invalid cell record")
    require([cell.get(k) for k in ("owner", "family", "goal", "arm")] ==
            [case_id, family, goal, arm], "cell identity differs")
    call_names = sorted(name for name in members if re.fullmatch(
        r"calls/" + re.escape(case_id) + r"-[0-9]{2}\.json", name))
    require(0 < len(call_names) <= 4, "missing or excessive case calls")
    calls = [read_json(members[name]) for name in call_names]
    require(all(isinstance(call, dict) for call in calls), "invalid call record")
    actions = []
    for index, (name, call) in enumerate(zip(call_names, calls), 1):
        require(name == f"calls/{case_id}-{index:02}.json" and call.get("owner") == case_id
                and type(call.get("i")) is int and call["i"] == index
                and call.get("state") == "returned", "call identity or completion differs")
        messages = call.get("messages")
        require(isinstance(messages, list) and len(messages) == 2 * index and
                all(isinstance(m, dict) and isinstance(m.get("content"), str) for m in messages),
                "invalid message inventory")
        require(sha256(compact(messages).encode()) == call.get("prompt_hash"), "prompt fingerprint differs")
        if index == 1:
            require([m.get("role") for m in messages] == ["system", "user"], "invalid initial messages")
        else:
            previous = calls[index - 2]
            require(messages[:-2] == previous["messages"] and messages[-2] ==
                    {"role": "assistant", "content": previous.get("text")} and
                    messages[-1].get("role") == "user", "conversation lineage differs")
        actions.append(parse_action(call.get("text")))
    final_name, final_call = call_names[-1], calls[-1]
    submission = actions[-1]
    is_final = isinstance(submission, dict) and (submission.get("action") == "final" or
               isinstance(submission.get("tests"), list) and "before" in submission and "after" in submission)
    if not is_final:
        submission = None
    # Reconcile saved records without trusting their correctness booleans.
    require(compact(cell.get("actions")) == compact([a or {} for a in actions]), "saved actions differ")
    require(compact(cell.get("final")) == compact(submission), "saved final differs")
    observations, delivered_runs = [], []
    for index, action in enumerate(actions[:-1]):
        if not isinstance(action, dict) or action.get("action") != "run":
            continue
        requested = action.get("versions")
        versions = list(dict.fromkeys(v for v in requested if v in ("before", "after"))) \
            if isinstance(requested, list) else []
        delivery = calls[index + 1]
        message_index = len(delivery["messages"]) - 1
        content = delivery["messages"][message_index]["content"]
        require(content.startswith(OUTPUT_PREFIX), "run has no delivered component result")
        encoded, separator, continuation = content[len(OUTPUT_PREFIX):].partition("\n")
        require(separator and continuation in ("Continue.", "This is your last response. Submit the final object."),
                "unexpected result envelope")
        output = read_json(encoded)
        require(isinstance(output, dict) and set(output) == set(versions), "result versions differ from request")
        delivered_runs.append({"versions": versions, "output": output})
        require(final_call["messages"][message_index] == delivery["messages"][message_index],
                "result not retained in final input")
        for version in versions:
            result = output[version]
            usable = isinstance(result, dict) and set(result) == {"value"}
            source = {
                "request": member_ref(members, call_names[index], "/text"),
                "delivered_in": member_ref(members, call_names[index + 1], f"/messages/{message_index}/content"),
                "retained_in_answer": member_ref(members, final_name, f"/messages/{message_index}/content"),
                "result_value_pointer": "/" + version + "/value",
            }
            observations.append({"case_id": case_id, "family": family, "goal": goal,
                                 "field": "endpoint", "version": version,
                                 "evidence_role": "applicable", "delivered_to_answer": final_name,
                                 "status": "ok" if usable else "error",
                                 "value": result.get("value") if isinstance(result, dict) else None,
                                 "source": source})
    require(compact(cell.get("runs")) == compact(delivered_runs), "recorded runs differ from delivered results")
    fields = [compare_field({"case_id": case_id, "family": family, "goal": goal,
                            "field": "endpoint", "version": version, "answer_call": final_name},
                           observations, submission) for version in ("before", "after")]
    states = [field["verdict"] for field in fields]
    verdict = next((state for state in ("contradiction", "no_usable_tool_result",
                   "absent_or_ambiguous_submission") if state in states), "agreement")
    return {"case_id": case_id, "family": family, "goal": goal, "arm": arm,
            "verdict": verdict, "fields": fields,
            "submitted_from": member_ref(members, final_name, "/text"),
            "original_plan_assessment": {
                "value": cell.get("plan_exact"), "recomputed": False,
                "source": member_ref(members, cell_name, "/plan_exact")}}


def counts(rows):
    return {verdict: sum(row["verdict"] == verdict for row in rows) for verdict in VERDICTS}


def audit_archive(archive, expected_sha256):
    members, identity = read_archive(archive, expected_sha256)
    config = read_json(members["config.json"])
    require(isinstance(config, dict), "invalid configuration")
    sequence = config["sequence"]
    require(isinstance(sequence, list) and 0 < len(sequence) <= 100 and
            config.get("independent_C") == len(sequence), "invalid scheduled-case inventory")
    require(all(isinstance(case, list) and len(case) == 3 and all(string_value(x) for x in case)
                and case[1] in ("candidate", "revert", "spelling")
                and case[2] in ("none", "ordinary", "experience") for case in sequence), "invalid case scope")
    require(len({tuple(case) for case in sequence}) == len(sequence), "duplicate scheduled case")
    require({name for name in members if name.startswith("cells/")} ==
            {f"cells/C{i:02}.json" for i in range(1, len(sequence) + 1)}, "case inventory differs")
    rows = [audit_case(members, f"C{i:02}", *case) for i, case in enumerate(sequence, 1) if case[2] != "none"]
    aggregate = {"cases": len(rows), "fields": sum(len(row["fields"]) for row in rows),
                 "case_verdicts": counts(rows), "field_verdicts": counts([field for row in rows for field in row["fields"]]),
                 "by_arm": {arm: counts([row for row in rows if row["arm"] == arm])
                            for arm in ("ordinary", "experience")}}
    return {"audit": "successor-tool-value-audit", "input_archive": identity,
            "scheduled_cases": len(sequence), "excluded_no_code_cases": len(sequence) - len(rows),
            "new_model_calls": 0, "comparison": "exact endpoint strings against delivered tool values",
            "plan_assessment": "original records retained separately; not recomputed by this audit",
            "aggregate": aggregate, "cases": rows}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("--expected-sha256", required=True)
    args = parser.parse_args()
    try:
        report = audit_archive(args.archive, args.expected_sha256)
    except (OSError, ValueError, KeyError, TypeError, RecursionError, zipfile.BadZipFile) as error:
        print("Audit refused: " + str(error), file=sys.stderr)
        return 2
    print(json.dumps(report, ensure_ascii=False, indent=2))
    # A completed audit may find contradictions. Its process status describes
    # completion, not a model pass or a runtime permission to proceed.
    return 0


if __name__ == "__main__":
    sys.exit(main())
