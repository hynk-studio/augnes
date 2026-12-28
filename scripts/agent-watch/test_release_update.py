"""Private release comparisons with synthetic manifests and selections."""
from copy import deepcopy
import json
import unittest
from unittest.mock import patch

from model import digest
import release_update as update
import support_source as supplier


def raw(doc):
    return json.dumps(doc).encode()


class ReleaseUpdateTest(unittest.TestCase):
    def setUp(self):
        sources = sorted(update.SOURCES.values())
        files = {s + ".csv": dict(sha256=digest(s), rows=500) for s in sources}
        files["README.md"] = dict(sha256=supplier.GUIDE)
        self.base = dict(release="2026-10", version="1.0", data_through="2026-10-31",
                         schema=supplier.SCHEMA, primary_key=supplier.PRIMARY_KEY, files=files,
                         enums=dict(source_id=sources, geo_level=["country", "global", "subregion"],
                                    category_name=["onet", "overall", "request", "soc_occupation"]),
                         provenance=dict(release="2026-10", methodology_commit=supplier.METHOD,
                                         onet_version="30.2"))
        self.latest = deepcopy(self.base)
        roster = {f"00000000-0000-0000-0000-{i:012d}": f"Topic {i}" for i in range(20)}
        self.enterContext(patch.object(update, "ROSTER", digest(roster)))
        self.rows = [",".join(update.HEADER)]
        self.extra = []
        for m in range(4, 12):
            for source in sources:
                for code, label in roster.items():
                    (self.extra if m == 11 else self.rows).append(
                        f"{source},2026-{m:02d},GLOBAL,request,{code},{label},3.14")
        self.first = "\n".join(self.rows).encode()
        self.inputs = dict(previous_extract=self.first, incoming_extract=self.first)

    def compare(self, **options):
        return update.compare(raw(self.base), raw(self.latest), previous_revision="a"*40,
                              incoming_revision="b"*40, **options)

    def append(self):
        self.latest.update(release="2026-11", data_through="2026-11-30")
        self.latest["provenance"]["release"] = "2026-11"
        for s in update.SOURCES.values():
            self.latest["files"][s + ".csv"]["sha256"] = digest(s + "2")
        self.inputs["incoming_extract"] = "\n".join(self.rows + self.extra).encode()

    def revise(self, source, month, topic, value):
        i = next(i for i, row in enumerate(self.rows)
                 if row.startswith(f"{source},{month},") and f",Topic {topic}," in row)
        self.rows[i] = self.rows[i].replace("3.14", value)

    def test_formatting_and_repository_revision_do_not_imply_data_change(self):
        result = update.compare(raw(self.base), json.dumps(self.base, sort_keys=True).encode(),
                                previous_revision="a"*40, incoming_revision="b"*40)
        self.assertEqual(result["state"], "unchanged")
        self.assertIsNone(result["proposal"])
        self.assertIsNone(result["corrections"])
        self.assertEqual(self.compare(**self.inputs)["corrections"], [])
        with self.assertRaises(ValueError):
            self.compare(**self.inputs, reviewed="c"*64)

    def test_file_change_does_not_prove_a_correction(self):
        self.latest["files"]["claude_code.csv"]["sha256"] = "0"*64
        result = self.compare()
        self.assertEqual(result["state"], "needs_extracts")
        self.assertEqual(result["changed_files"], ["claude_code.csv"])
        self.assertIsNone(result["corrections"])
        self.assertIsNone(result["proposal"])
        result = self.compare(**self.inputs)
        self.assertEqual(result["state"], "pending")
        self.assertEqual(result["corrections"], [])
        with self.assertRaises(ValueError):
            update.compare(raw(self.base), raw(self.latest), previous_revision="a"*40,
                           incoming_revision="a"*40)

    def test_same_month_offsetting_corrections_keep_the_pool(self):
        self.latest["files"]["claude_ai.csv"]["sha256"] = "1"*64
        self.revise("claude_ai", "2026-10", 0, "3.15")
        self.revise("claude_ai", "2026-10", 1, "3.13")
        self.inputs["incoming_extract"] = "\n".join(self.rows).encode()
        result = self.compare(**self.inputs)
        self.assertEqual(result["added_months"], [])
        self.assertEqual(len(result["corrections"]), 2)
        self.assertEqual(result["affected_pairs"], [
            dict(product="chat", start="2026-09", end="2026-10", pool_changed=False)])

    def test_append_and_correction_rehearsal_binds_inputs(self):
        self.revise("claude_code", "2026-09", 0, "0")
        self.append()
        result = self.compare(**self.inputs)
        self.assertEqual(result["added_months"], ["2026-11"])
        self.assertEqual(len(result["added"]), 60)
        self.assertEqual(result["corrections"], [dict(product="code", month="2026-09",
                         topic_id="00000000-0000-0000-0000-000000000000", before_bp=314, after_bp=0)])
        self.assertEqual(result["affected_pairs"], [
            dict(product="code", start="2026-08", end="2026-09", pool_changed=True),
            dict(product="code", start="2026-09", end="2026-10", pool_changed=True)])
        pin = result["proposal"]
        reviewed = self.compare(**self.inputs, reviewed=pin)
        self.assertEqual(reviewed, dict(result, state="reviewed_preview"))
        self.inputs["incoming_extract"] += b"\n"
        with self.assertRaises(ValueError):
            self.compare(**self.inputs, reviewed=pin)
        with self.assertRaises(ValueError):
            self.compare(reviewed=pin)

    def test_inconsistent_observations_or_missing_cells_fail_closed(self):
        with self.assertRaises(ValueError):
            self.compare(previous_extract=self.first)
        for bad in (self.rows[:-1], self.rows + self.rows[1:2], self.rows + self.extra,
                    [self.rows[0]] + self.rows[61:], ["bad"] + self.rows[1:]):
            with self.assertRaises(ValueError):
                self.compare(previous_extract=self.first, incoming_extract="\n".join(bad).encode())
        for old, new in [(b"3.14", b"0"), (b"3.14", b"98"), (b"3.14", b"3.145"),
                         (b"Topic 0", b"Renamed")]:
            with self.assertRaises(ValueError):
                self.compare(previous_extract=self.first, incoming_extract=self.first.replace(old, new, 1))
        self.append()
        with self.assertRaises(ValueError):
            self.compare(previous_extract=self.first, incoming_extract=self.first)

    def test_unsupported_manifest_and_backwards_coverage(self):
        for path, key, value in [([], "schema", {}), ([], "files", {}), ([], "version", "2.0"),
                                 (["provenance"], "methodology_commit", "b"*40),
                                 (["files", "README.md"], "sha256", "b"*64),
                                 (["files", "claude_code.csv"], "rows", 501),
                                 (["files", "claude_ai.csv"], "sha256", "unknown")]:
            self.latest = deepcopy(self.base)
            item = self.latest
            for field in path:
                item = item[field]
            item[key] = value
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.compare()
        self.append()
        self.base, self.latest = self.latest, self.base
        with self.assertRaises(ValueError):
            self.compare()

    def test_watchlist_separates_new_steps_from_denominator_only_revisions(self):
        ids = [f"00000000-0000-0000-0000-{i:012d}" for i in [1, 0]]
        self.revise("1p_api", "2026-09", 0, "3.44")
        self.append()
        watch = dict(since="2026-09", basis="sample", topic_ids=ids)
        result = self.compare(**self.inputs, watchlist=watch)
        view = result["watchlist"]
        self.assertEqual(len(view["additions"]), 6)
        self.assertEqual([r["through_checkpoint"] for r in view["revisions"]], [True, False])
        self.assertEqual([r["candidate"]["change_milli_pp"] for r in view["revisions"]], [300, -300])
        adjusted = dict(watch, basis="topics")
        grouped = self.compare(**self.inputs, watchlist=adjusted)["watchlist"]
        self.assertEqual(len(grouped["revisions"]), 4)
        self.assertEqual(grouped["revisions"][0]["topic_id"], ids[0])
        self.assertEqual(grouped["revisions"][0]["candidate"]["direction"], "down")
        with self.assertRaises(ValueError):
            self.compare(**self.inputs, watchlist=adjusted, reviewed=result["proposal"])
        for bad in [dict(basis="pool"), dict(since="2026-11"), dict(topic_ids=[]),
                    dict(topic_ids=ids*2), dict(topic_ids=["unknown"])]:
            with self.assertRaises(ValueError):
                self.compare(**self.inputs, watchlist={**watch, **bad})

    def test_correction_crossing_a_sampling_break_has_no_delta(self):
        self.revise("claude_code", "2026-09", 0, "3.44")
        self.append()
        view = self.compare(**self.inputs, watchlist=dict(since="2026-09", basis="sample",
                            topic_ids=["00000000-0000-0000-0000-000000000000"]))["watchlist"]
        for key in ("before", "candidate"):
            self.assertEqual(view["revisions"][0][key],
                             dict(direction=None, change_milli_pp=None, sampling_break=True))
