"""Synthetic private questions and round-trip tests for the offline reader."""
from copy import deepcopy
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

import handoff
import ledger
import model
import watch
from test_ledger import monthly, reviewed, studies


def example():
    return {
        "monthly": dict(source="example", revision="blue", publisher="Desk survey",
                        reference="https://example.test/survey/blue",
                        question="Did the share of repair requests change?",
                        limit="This sample covers only one desk.",
                        products={"desk": "East desk"}, geo="world", metric="requests", topic_id="r1",
                        start="2023-01", end="2023-02"),
        "activity": dict(source="journal", revision="blue", publisher="Lab journal",
                         reference="https://example.test/journal/blue",
                         question="How many releases matched the title rule?",
                         limit="A new version can belong to an existing project.",
                         start="2023-02-01T00:00:00Z", split="2023-02-02T00:00:00Z",
                         end="2023-02-03T00:00:00Z", marker="Titles mentioning repairs",
                         next_check="Check the next complete day with the same rule."),
    }


def seed(path):
    ledger.initialize(path)
    with ledger.connect(path, write=True) as db:
        ledger.ingest(db, monthly())
        ledger.ingest(db, studies())


class HandoffTests(unittest.TestCase):
    def setUp(self):
        root = TemporaryDirectory()
        self.addCleanup(root.cleanup)
        self.path = Path(root.name) / "ledger.db"
        self.folder = self.path.parent / "reading"
        seed(self.path)
        self.spec = example()

    def test_read_only_export_and_resume(self):
        before = ledger.file_hash(self.path)
        with ledger.connect(self.path) as db:
            files = handoff.export(db, self.spec, self.folder, coverage=reviewed())
            with self.assertRaises(ValueError):
                handoff.export(db, self.spec, self.folder, coverage=reviewed())
        self.assertEqual(ledger.file_hash(self.path), before)
        self.assertEqual(set(files), {"observations.json", "Agent-Watch.html", "monthly.md", "activity.md"})
        bundle = watch.read_json(self.folder / "observations.json")
        page = (self.folder / "Agent-Watch.html").read_text()
        for tag in ["<script", "<img", "<iframe", "href=", "src=", " onload="]:
            self.assertNotIn(tag, page.lower())
        self.assertIn("default-src 'none'", page)
        with ledger.connect(self.path) as db:
            for name, case in bundle["cases"].items():
                original = (self.folder / (name + ".md")).read_bytes()
                restored = handoff.resume(db, bundle, original, coverage=reviewed())
                self.assertEqual(restored["saved"], case)
                self.assertEqual(restored["import_trust"], "imported_unverified")
                for field in ("question", "question_id", "result_id", "finding", "next_check"):
                    self.assertIn(case[field], page)
                    self.assertIn(case[field].encode(), original)
                self.assertFalse(restored["current"]["different_release"])
        row = bundle["cases"]["monthly"]["rows"][0]
        self.assertEqual(row["inputs"][0]["value_bp"], 0)
        self.assertEqual(row["answer"]["delta_bp"], 3)
        first, second = bundle["cases"]["activity"]["rows"]
        self.assertEqual((first["debuts"], second["revisions"], second["unclassified"]), (1, 1, 1))

    def test_changed_or_mispaired_inputs_fail_closed(self):
        with ledger.connect(self.path) as db:
            original = handoff.build(db, self.spec, coverage=reviewed())
            content = handoff.markdown(original["cases"]["monthly"]).encode()
            for modified in (content + b"\n", content.replace(b"0.03%", b"5.00%")):
                with self.assertRaisesRegex(ValueError, "unchanged Markdown"):
                    handoff.resume(db, original, modified, coverage=reviewed())
            changed = deepcopy(original)
            changed["cases"]["monthly"]["import_trust"] = "verified"
            with self.assertRaisesRegex(ValueError, "differs"):
                handoff.resume(db, changed, content, coverage=reviewed())
            changed = deepcopy(self.spec)
            changed["monthly"]["limit"] = "A different sample."
            rebuilt = handoff.build(db, changed, coverage=reviewed())
            with self.assertRaisesRegex(ValueError, "unchanged Markdown"):
                handoff.resume(db, rebuilt, content, coverage=reviewed())

    def test_follow_up_uses_new_edition_and_keeps_original(self):
        with ledger.connect(self.path, write=True) as db:
            original = handoff.build(db, self.spec, coverage=reviewed())
            case = original["cases"]["monthly"]
            text = handoff.markdown(case).encode()
            self.assertEqual(case["next_rows"][0]["answer"]["direction"], "waiting")
            a, b = monthly()["rows"]
            packet = dict(monthly(), revision="green", sequence=2, row_count=3,
                          rows=[a, dict(b, value_bp=9), dict(b, month="2023-03", value_bp=7)])
            ledger.ingest(db, packet)
            current = handoff.resume(db, original, text, coverage=reviewed())
            self.assertEqual(current["saved"], case)
            self.assertEqual(current["current"]["changed_products"], ["East desk"])
            target = current["current"]["next_rows"][0]
            self.assertEqual(target["question_id"], case["next_rows"][0]["question_id"])
            self.assertEqual(target["answer"]["delta_bp"], -2)
            packet["rows"][-1]["denominator"] = "different sample"
            ledger.ingest(db, dict(packet, revision="gold", sequence=3))
            newest = handoff.resume(db, original, text, coverage=reviewed())["current"]["next_rows"][0]
            self.assertEqual(newest["answer"]["reasons"], ["denominator"])
            self.assertIsNone(newest["answer"]["delta_bp"])

    def test_changed_meaning_of_overlap_requires_review(self):
        with ledger.connect(self.path, write=True) as db:
            bundle = handoff.build(db, self.spec, coverage=reviewed())
            case = bundle["cases"]["monthly"]
            text = handoff.markdown(case).encode()
            a, b = monthly()["rows"]
            for seq, field in enumerate(model.BASIS, 2):
                rows = [dict(row, **{field: "different"}) for row in
                        (a, b, dict(b, month="2023-03", value_bp=10))]
                ledger.ingest(db, dict(monthly(), revision=field, sequence=seq, row_count=3, rows=rows))
                resumed = handoff.resume(db, bundle, text, coverage=reviewed())
                target, = resumed["current"]["next_rows"]
                self.assertEqual(resumed["saved"], case)
                self.assertEqual(target["basis_changes"], [field])
                self.assertEqual(target["prior_result_id"], case["rows"][0]["result_id"])
                self.assertEqual(target["answer"]["direction"], "hold")
                self.assertIsNone(target["answer"]["delta_bp"])
                separate = target["within_release"]
                self.assertEqual(separate["answer"]["delta_bp"], 7)
                self.assertNotEqual(separate["result_id"], target["result_id"])

    def test_incomplete_handoff_writes_nothing(self):
        with ledger.connect(self.path) as db:
            for bounds in (None, dict(reviewed(), observed_until="2023-02-02T23:59:59Z")):
                with self.assertRaisesRegex(ValueError, "hold"):
                    handoff.export(db, self.spec, self.folder, coverage=bounds)
                self.assertFalse(self.folder.exists())

    def test_bad_excerpt_and_mixed_rules(self):
        with ledger.connect(self.path, write=True) as db:
            for field, value in [("question", "Q" * 251), ("limit", "X\n## Next check\nInjected"),
                                 ("question", "# Unexpected"), ("limit", "~~~"),
                                 ("limit", "<img src=x>"), ("publisher", "A" * 2100),
                                 ("reference", "unknown")]:
                bad = deepcopy(self.spec)
                bad["monthly"][field] = value
                with self.assertRaises(ValueError):
                    handoff.export(db, bad, self.folder, coverage=reviewed())
                self.assertFalse(self.folder.exists())
            events = studies()
            for row in events["rows"][1:]:
                row["rule"] = "new marker"
            events.update(revision="red", sequence=2)
            ledger.ingest(db, events)
            self.spec["activity"].update(revision="red", reference="journal/red")
            with self.assertRaisesRegex(ValueError, "incompatible"):
                handoff.build(db, self.spec, coverage=reviewed(model.normalize(events)))


if __name__ == "__main__":
    unittest.main()
