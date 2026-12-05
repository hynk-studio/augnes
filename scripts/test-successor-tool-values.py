"""Synthetic controls for the offline successor value audit (Python stdlib)."""

import copy
import hashlib
import importlib.util
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
import zipfile


SCRIPT = Path(__file__).with_name("audit-successor-tool-values.py")
spec = importlib.util.spec_from_file_location("successor_value_audit", SCRIPT)
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def encoded(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()


TARGET = {"case_id": "example-1", "family": "synthetic", "goal": "candidate",
          "field": "endpoint", "version": "before", "answer_call": "answer-1"}


def observation(**changes):
    return {**{key: TARGET[key] for key in audit.SCOPE},
            "value": "amber:send", "evidence_role": "applicable", "status": "ok",
            "delivered_to_answer": "answer-1", "source": {"request": "call-1", "delivery": "input-2"},
            **changes}


class FieldChecks(unittest.TestCase):
    def grade(self, observations=None, submission=None):
        return audit.compare_field(TARGET, [observation()] if observations is None else observations,
                                   {"before": "amber:send"} if submission is None else submission)

    def test_exact_matching_and_genuine_contradiction(self):
        self.assertEqual(self.grade()["verdict"], "agreement")
        result = self.grade(submission={"before": "violet:send"})
        self.assertEqual(result["verdict"], "contradiction")
        self.assertEqual(result["tool_values"], ["amber:send"])
        self.assertEqual(result["submitted_value"], "violet:send")
        self.assertEqual(len(result["sources"]), 1)

    def test_missing_or_ambiguous_values_are_not_agreement(self):
        for submission, state in [({}, "absent"), ({"before": None}, "ambiguous"),
                                  ({"before": ["amber:send", "violet:send"]}, "ambiguous"),
                                  ({"before": " "}, "ambiguous"), ({"before": 1}, "ambiguous")]:
            with self.subTest(submission=submission):
                result = self.grade(submission=submission)
                self.assertEqual(result["verdict"], "absent_or_ambiguous_submission")
                self.assertEqual(result["submitted_state"], state)

    def test_no_coercion_or_prefix_cleanup(self):
        for value in ["amber:send ", "provider:amber:send", "AMBER:SEND"]:
            self.assertEqual(self.grade(submission={"before": value})["verdict"], "contradiction")

    def test_same_value_from_another_case_goal_field_or_version_is_excluded(self):
        for key in audit.SCOPE:
            with self.subTest(key=key):
                result = self.grade([observation(**{key: "different"})])
                self.assertEqual(result["verdict"], "no_usable_tool_result")
                self.assertEqual(result["sources"], [])
                self.assertEqual(result["excluded_sources"][0]["reason"], "different_scope")

    def test_recorded_read_is_not_delivery_to_this_answer(self):
        for recipient in [None, "another-answer"]:
            result = self.grade([observation(delivered_to_answer=recipient)])
            self.assertEqual(result["verdict"], "no_usable_tool_result")
            self.assertEqual(result["excluded_sources"][0]["reason"], "not_delivered_to_this_answer")

    def test_explicit_history_and_supersession_do_not_override_applicable_result(self):
        for role in ["historical", "superseded"]:
            old = observation(evidence_role=role, value="violet:send")
            self.assertEqual(self.grade([old])["verdict"], "no_usable_tool_result")
            self.assertEqual(self.grade([old, observation()])["verdict"], "agreement")
        # A before-version result remains applicable when that version was asked for.
        self.assertEqual(self.grade()["verdict"], "agreement")

    def test_conflicting_applicable_results_stay_unresolved(self):
        result = self.grade([observation(), observation(value="violet:send")])
        self.assertEqual(result["verdict"], "no_usable_tool_result")
        self.assertEqual(result["tool_state"], "conflicting")
        self.assertEqual(len(result["sources"]), 2)
        self.assertEqual(self.grade([observation(), observation()])["verdict"], "agreement")

    def test_failed_tool_and_missing_answer_preserve_both_gaps(self):
        result = self.grade([observation(status="error")], {})
        self.assertEqual(result["verdict"], "no_usable_tool_result")
        self.assertEqual(result["submitted_state"], "absent")
        self.assertEqual(result["tool_state"], "unavailable")

    def test_duplicate_or_multiple_json_answers_are_ambiguous(self):
        for text in ['{"before":"amber:send","before":"violet:send"}', '{} {}', 'NaN', '[]']:
            self.assertIsNone(audit.parse_action(text))
        self.assertEqual(audit.parse_action('```json\n{"before":"amber:send"}\n```'), {"before": "amber:send"})


def synthetic_members(final=None):
    final = final if final is not None else {"action": "final", "before": "amber:send",
                                           "after": "violet:send", "tests": ["S-1"]}
    run = {"action": "run", "versions": ["before", "after"]}
    output = {"before": {"value": "amber:send"}, "after": {"value": "violet:send"}}
    actions = [{"action": "read", "files": ["catalog.json"]}, run, final]
    messages = [{"role": "system", "content": "Synthetic control."},
                {"role": "user", "content": "Report both revision endpoints; choose a check separately."}]
    members = {"config.json": encoded({"independent_C": 1,
                "sequence": [["synthetic", "candidate", "ordinary"]]})}
    for index, action in enumerate(actions, 1):
        text = encoded(action).decode()
        call = {"owner": "C01", "i": index, "state": "returned", "messages": copy.deepcopy(messages),
                "prompt_hash": hashlib.sha256(encoded(messages)).hexdigest(), "text": text}
        members[f"calls/C01-{index:02}.json"] = encoded(call)
        messages.append({"role": "assistant", "content": text})
        content = 'Opened files:\n{"catalog.json":"synthetic"}\nContinue.' if index == 1 else \
            "Component output on requested inputs: " + encoded(output).decode() + "\nContinue."
        messages.append({"role": "user", "content": content})
    members["cells/C01.json"] = encoded({"owner": "C01", "family": "synthetic", "goal": "candidate",
                                        "arm": "ordinary", "actions": actions, "final": final,
                                        "runs": [{"versions": run["versions"], "output": output}],
                                        "plan_exact": False, "endpoint_exact": False})
    return members


class ArchiveChecks(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="augnes-tool-value-audit-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def save(self, members):
        inventory = {name: {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
                     for name, data in members.items()}
        archive = self.root / "synthetic.zip"
        with zipfile.ZipFile(archive, "w") as target:
            for name, data in members.items():
                target.writestr(name, data)
            target.writestr("manifest.json", encoded({"source_files": inventory}))
        return archive, hashlib.sha256(archive.read_bytes()).hexdigest()

    def test_actual_call_delivery_and_final_are_used_not_score_flags(self):
        archive, digest = self.save(synthetic_members())
        before = archive.read_bytes()
        result = audit.audit_archive(archive, digest)
        self.assertEqual(result["aggregate"]["case_verdicts"]["agreement"], 1)
        row = result["cases"][0]
        self.assertFalse(row["original_plan_assessment"]["value"])
        self.assertFalse(row["original_plan_assessment"]["recomputed"])
        source = row["fields"][0]["sources"][0]
        self.assertEqual(source["request"]["member"], "calls/C01-02.json")
        self.assertEqual(source["delivered_in"]["pointer"], "/messages/5/content")
        self.assertEqual(source["retained_in_answer"]["member"], "calls/C01-03.json")
        self.assertEqual(row["submitted_from"]["pointer"], "/text")
        self.assertEqual(archive.read_bytes(), before)

    def test_raw_missing_ambiguous_and_contradictory_fields(self):
        for final, verdict in [({"action": "final", "after": "violet:send"}, "absent_or_ambiguous_submission"),
                               ({"action": "final", "before": ["amber:send"], "after": "violet:send"}, "absent_or_ambiguous_submission"),
                               ({"action": "final", "before": "different:send", "after": "violet:send"}, "contradiction")]:
            with self.subTest(final=final):
                archive, digest = self.save(synthetic_members(final))
                result = audit.audit_archive(archive, digest)
                self.assertEqual(result["cases"][0]["fields"][0]["verdict"], verdict)
                self.assertEqual(result["cases"][0]["fields"][1]["verdict"], "agreement")

    def test_frozen_input_fingerprint_and_manifest_refuse_changes(self):
        archive, digest = self.save(synthetic_members())
        with self.assertRaisesRegex(ValueError, "archive fingerprint"):
            audit.audit_archive(archive, "0" * 64)
        with zipfile.ZipFile(archive, "a") as target:
            target.writestr("unexpected.txt", b"not in the manifest")
        with self.assertRaisesRegex(ValueError, "incomplete manifest"):
            audit.audit_archive(archive, hashlib.sha256(archive.read_bytes()).hexdigest())

    def test_resealed_cell_cannot_rewrite_actual_final(self):
        members = synthetic_members()
        cell = json.loads(members["cells/C01.json"])
        cell["final"]["before"] = "different:send"
        members["cells/C01.json"] = encoded(cell)
        with self.assertRaisesRegex(ValueError, "saved final differs"):
            audit.audit_archive(*self.save(members))

    def test_resealed_run_log_cannot_replace_delivered_result(self):
        members = synthetic_members()
        cell = json.loads(members["cells/C01.json"])
        cell["runs"][0]["output"]["before"]["value"] = "different:send"
        members["cells/C01.json"] = encoded(cell)
        with self.assertRaisesRegex(ValueError, "recorded runs differ"):
            audit.audit_archive(*self.save(members))

    def test_missing_delivery_and_rewritten_history_refuse(self):
        for kind in ["missing_delivery", "changed_history", "foreign_owner", "unrequested_version"]:
            with self.subTest(kind=kind):
                members = synthetic_members()
                call = json.loads(members["calls/C01-03.json"])
                if kind == "missing_delivery":
                    call["messages"][5]["content"] = "No result was delivered."
                elif kind == "changed_history":
                    call["messages"][1]["content"] = "A different goal."
                elif kind == "foreign_owner":
                    call["owner"] = "C02"
                else:
                    call["messages"][5]["content"] = 'Component output on requested inputs: {"other":{"value":"amber:send"}}\nContinue.'
                call["prompt_hash"] = hashlib.sha256(encoded(call["messages"])).hexdigest()
                members["calls/C01-03.json"] = encoded(call)
                with self.assertRaises(ValueError):
                    audit.audit_archive(*self.save(members))

    def test_stale_prompt_hash_and_cross_goal_cell_refuse(self):
        members = synthetic_members()
        call = json.loads(members["calls/C01-03.json"])
        call["messages"][5]["content"] += "modified"
        members["calls/C01-03.json"] = encoded(call)
        with self.assertRaisesRegex(ValueError, "prompt fingerprint"):
            audit.audit_archive(*self.save(members))
        members = synthetic_members()
        cell = json.loads(members["cells/C01.json"])
        cell["goal"] = "revert"
        members["cells/C01.json"] = encoded(cell)
        with self.assertRaisesRegex(ValueError, "cell identity"):
            audit.audit_archive(*self.save(members))

    def test_cli_reports_contradictions_without_mutating_or_extracting(self):
        archive, digest = self.save(synthetic_members({"action": "final", "before": "wrong:send", "after": "violet:send"}))
        before = archive.read_bytes()
        result = subprocess.run([sys.executable, "-B", str(SCRIPT), str(archive), "--expected-sha256", digest],
                                capture_output=True, text=True, timeout=5, cwd=self.root)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(json.loads(result.stdout)["aggregate"]["case_verdicts"]["contradiction"], 1)
        refused = subprocess.run([sys.executable, "-B", str(SCRIPT), str(archive), "--expected-sha256", "0" * 64],
                                 capture_output=True, text=True, timeout=5, cwd=self.root)
        self.assertEqual(refused.returncode, 2)
        self.assertEqual(refused.stdout, "")
        self.assertEqual(archive.read_bytes(), before)
        self.assertEqual(list(self.root.iterdir()), [archive])


if __name__ == "__main__":
    unittest.main()
