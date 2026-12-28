"""Synthetic selections for the one-observation review compiler."""
from contextlib import redirect_stdout
from hashlib import sha256
from io import StringIO
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import public_support as support


class PublicSupportTest(unittest.TestCase):
    def setUp(self):
        self.path = Path(self.enterContext(TemporaryDirectory())) / "selection.csv"
        self.rows = ["source,month,region,kind,code,label,percent"]
        for month, value in zip(support.MONTHS, ["1.1", "0.09"]):
            prefix = f"1p_api,{month},GLOBAL,request,"
            self.rows.append(prefix + f"{support.SUPPORT},Customer Support & Service Operations,{value}")
            self.rows.extend(prefix + f"id{i},Example,2.00" for i in range(19))
        self.rows.append("claude_code,2026-10,GLOBAL,request,id0,Excluded,99")

    def fixture(self, rows):
        data = "\n".join(rows).encode()
        self.path.write_bytes(data)
        return patch.object(support, "SELECTION", sha256(data).hexdigest())

    def test_cli_projects_only_the_reviewed_fields_in_basis_points(self):
        with self.fixture(self.rows), patch.object(sys, "argv", ["compile", str(self.path)]), \
                redirect_stdout(StringIO()) as out:
            support.main()
        expected = dict(revision=support.REVISION, sha256=support.ORIGINAL, support=[110, 9],
                        pool=[3910, 3809], supersedes=[])
        self.assertEqual(out.getvalue(), json.dumps(expected, separators=(",", ":")) + "\n")

    def test_changed_bytes_cannot_reuse_a_review(self):
        with self.fixture(self.rows):
            self.path.write_bytes(self.path.read_bytes() + b"\n")
            with self.assertRaisesRegex(ValueError, "unrecognized selection"):
                support.compile_support(self.path)

    def test_missing_duplicate_or_changed_topics_and_fractional_basis_points(self):
        for old, new in [("1p_api", "claude_code"), ("id2,", "id3,"), ("id2,", "idX,"),
                         (support.SUPPORT, "other"), ("0.09", "0.091"), ("1.1", "99.99")]:
            rows = "\n".join(self.rows).replace(old, new, 1).splitlines()
            with self.subTest(change=new), self.fixture(rows), self.assertRaises(ValueError):
                support.compile_support(self.path)
