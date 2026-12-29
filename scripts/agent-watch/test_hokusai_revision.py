"""39-C regression with reduced inputs. Full provider manifests stay outside the repo.

Aggregate counts adapted from Hokusai (2026), https://hokus.ai/rework-risk/data
under CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
"""
from copy import deepcopy
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import hokusai_revision as case
from model import digest


def reduced():
    first = {
        "release": "2026-12", "snapshot": "example", "label_definition": "cr-0.2.0",
        "window": {"merged_from": "2026-04-01", "merged_until": "2026-08-01"},
        "labels_as_of": "2026-10-01", "method_version": "agent-reliability-1.0.0",
        "export_sha256": "a" * 64, "counts": {
            "repos": 200, "prs": 334081, "eligible_30": 296021,
            "named_agent_eligible_30": 101999,
        },
    }
    last = deepcopy(first)
    last.update(release="2026-12.1", replaces="2026-12", attribution_version="2.0.0",
                method_version="agent-reliability-1.1.0", export_sha256="b" * 64)
    last["counts"].update(eligible_30=297747, named_agent_eligible_30=122865)
    return first, last


class RevisionTest(unittest.TestCase):
    def setUp(self):
        self.old, self.new = reduced()
        self.pins = digest(self.old), digest(self.new)

    def test_reduced_data_cannot_pass_real_pins(self):
        with self.assertRaises(ValueError):
            case.compare(self.old, self.new)

    def test_aggregate_revision_is_never_a_trend(self):
        originals = deepcopy((self.old, self.new))
        with patch.object(case, "PINS", self.pins):
            result = case.compare(self.old, self.new)
        self.assertEqual((self.old, self.new), originals)
        self.assertEqual(result["previous"]["percent"], 34.456677)
        self.assertEqual(result["replacement"]["percent"], 41.264899)
        self.assertEqual(result["revision_delta_pp"], 6.808222)
        self.assertEqual((result["named_delta"], result["eligible_delta"]), (20866, 1726))
        self.assertEqual(result["trend_status"], "hold")
        self.assertEqual(result["replaces"], result["previous"]["release"])
        self.assertNotEqual(result["previous"]["source"], result["replacement"]["source"])
        for field in ("temporal_delta_pp", "direction", "individual_transitions"):
            self.assertIsNone(result[field])

    def test_changed_or_reordered_inputs_need_review(self):
        with patch.object(case, "PINS", self.pins):
            for key in self.new:
                with self.subTest(key=key), self.assertRaises(ValueError):
                    case.compare(self.old, {**self.new, key: None})
            with self.assertRaises(ValueError):
                case.compare(self.new, self.old)
            with self.assertRaises(ValueError):
                case.compare(self.old, self.old)

    def test_json_order_is_irrelevant_but_duplicate_keys_are_rejected(self):
        with TemporaryDirectory() as folder, patch.object(case, "PINS", self.pins):
            old, new = Path(folder) / "old", Path(folder) / "new"
            old.write_text(json.dumps(self.old, sort_keys=True), encoding="utf-8")
            new.write_text(json.dumps(self.new, indent=2), encoding="utf-8")
            self.assertEqual(case.replay(old, new), case.compare(self.old, self.new))
            new.write_text('{"counts":null,' + json.dumps(self.new)[1:], encoding="utf-8")
            with self.assertRaisesRegex(ValueError, "duplicate"):
                case.replay(old, new)
