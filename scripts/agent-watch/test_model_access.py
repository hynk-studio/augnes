import tempfile
import unittest
from pathlib import Path

import model_access as access


SAMPLE = b"""Model,Publication date,Model accessibility,Open model weights?
Omitted,,,
Earlier,2026-03-31,API access,No
A,2026-04-01,Open weights (restricted use),Yes
B,2026-05-01,Limited access,
C,2026-06-30,,
D,2026-07-01,Open weights (non-commercial),Yes
E,2026-08-15,Open weights (unrestricted),Yes
F,2026-09-30,Hosted access (no API),No
Later,2026-10-01,Unreleased,No
"""


class ModelAccessTest(unittest.TestCase):
    def test_cohorts_keep_unknown_and_compute_change_before_rounding(self):
        selected = access._select(SAMPLE)
        self.assertEqual(selected.splitlines()[1].split(b",")[0], b"3")
        self.assertEqual(len(selected.splitlines()), 7)
        result = access._comparison(selected)
        q2, q3 = result["quarters"]
        self.assertEqual((q2["total"], q2["unknown"], q2["downloadable"]), (3, 2, 1))
        self.assertEqual((q3["total"], q3["unknown"], q3["downloadable"]), (3, 0, 2))
        self.assertEqual([q2["share_bp"], q3["share_bp"], result["change_bp"]], [3333, 6667, 3333])

    def test_ambiguous_models_or_columns_stop_selection(self):
        for data in [SAMPLE.replace(b"Model,", b"ID,"), SAMPLE.replace(b"Model,", b"Model,Model,"),
                     SAMPLE.replace(b"D,2026", b"a,2026"), SAMPLE.replace(b"06-30", b"06-31")]:
            with self.assertRaises(ValueError):
                access._select(data)

    def test_reject_unreviewed_categories_and_inconsistent_metadata(self):
        selected = access._select(SAMPLE)
        for data in [selected.replace(b"Yes", b"No"), selected.replace(b"Limited access", b"Other"),
                     selected.replace(b"Record", b"Name"), selected.replace(b"2026-04", b"2026-03"),
                     selected.replace(b"4,2026-05", b"3,2026-05")]:
            with self.assertRaises(ValueError):
                access._comparison(data)

    def test_plausible_but_unpinned_files_never_compile(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "source.csv"
            for mode, data in [(False, SAMPLE), (True, access._select(SAMPLE))]:
                path.write_bytes(data)
                with self.assertRaisesRegex(ValueError, "unreviewed"):
                    access.verify(path, selection=mode)
