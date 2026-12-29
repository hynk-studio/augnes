"""Synthetic provenance tests. All pinned input bytes live in memory."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import unittest
from unittest.mock import patch

import watch_origins as origins


REVIEW = dict(same_definition=True, separate_samples=True,
              independent_collection=True, evidence="synthetic audit")


def route(dataset, *related):
    return dict(dataset=dataset, related=list(related))


class IndependenceTest(unittest.TestCase):
    def setUp(self):
        self.datasets = {
            "a": dict(owner="first", family="visits"),
            "b": dict(owner="second", family="survey"),
        }

    def test_verified_pair_counts_once_and_requires_both_paths(self):
        paths = ["b", "a"]
        reviews = {"a|b": REVIEW}
        self.assertEqual(origins.independent_pairs(paths, self.datasets, reviews), [paths])
        questions = [dict(id="test", routes=[route(k) for k in paths], reviews=reviews)]
        full = origins.experiment(questions, self.datasets, [], "direct")
        self.assertEqual(full["confirmed"], ["test"])
        self.assertEqual(full["counts"]["independent"], 1)
        remaining = origins.experiment(questions, self.datasets, ["a"], "direct")
        self.assertEqual(remaining["partial"], ["test"])
        self.assertEqual(remaining["confirmed"], [])
        self.assertEqual(remaining["counts"]["independent"], 0)

    def test_shared_owner_family_or_unknown_owner_overrides_review(self):
        for change in (dict(owner="first"), dict(family="visits"), dict(owner=None)):
            with self.subTest(change=change):
                data = dict(self.datasets, b=dict(self.datasets["b"], **change))
                self.assertEqual(origins.independent_pairs(["a", "b"], data, {"a|b": REVIEW}), [])

    def test_no_independence_without_explicit_review_and_evidence(self):
        paths = ["a", "b"]
        self.assertEqual(origins.independent_pairs(paths, self.datasets, {}), [])
        for field in REVIEW:
            for value in (None, False, "") if field == "evidence" else (None, False, 1):
                with self.subTest(field=field, value=value):
                    reviews = {"a|b": dict(REVIEW, **{field: value})}
                    self.assertEqual(origins.independent_pairs(paths, self.datasets, reviews), [])


class ExperimentTest(unittest.TestCase):
    def setUp(self):
        owners = patch.object(origins, "OWNERS", {"upstream": "One", "customer": "Two"})
        owners.start()
        self.addCleanup(owners.stop)
        self.datasets = {
            "collection": dict(owner="upstream", family="events"),
            "sample": dict(owner="upstream", family="events"),
            "survey": dict(owner="customer", family="responses"),
        }
        self.questions = [
            dict(id="activity", routes=[route("collection"), route("sample")]),
            dict(id="feedback", routes=[route("survey", "upstream")]),
        ]

    def test_one_owner_for_two_collections_and_partial_retention(self):
        full = origins.experiment(self.questions[:1], self.datasets, [], "direct")
        self.assertEqual(full["counts"], dict(datasets=2, owners=1, families=1, anonymous=0,
                                             questions=1, independent=0))
        partial = origins.experiment(self.questions, self.datasets, ["sample"], "direct")
        self.assertEqual(partial["partial"], ["activity"])
        self.assertEqual(partial["kept"]["activity"], ["collection"])
        self.assertEqual(partial["lost"], [])
        self.assertEqual(partial["counts"]["questions"], 2)

    def test_upstream_removes_both_collections_but_related_tool_only_in_broad_mode(self):
        direct = origins.experiment(self.questions, self.datasets, ["upstream"], "direct")
        self.assertEqual(direct["lost"], ["activity"])
        self.assertEqual(direct["partial"], [])
        self.assertEqual(direct["kept"], {"activity": [], "feedback": ["survey"]})
        self.assertEqual(direct["counts"]["owners"], 1)
        self.assertEqual(direct["removed"], [
            dict(question="activity", dataset=k, reason="direct") for k in ("collection", "sample")
        ])
        broad = origins.experiment(self.questions, self.datasets, ["upstream"], "broad")
        self.assertEqual(broad["lost"], ["activity", "feedback"])
        self.assertEqual(broad["removed"], direct["removed"] + [
            dict(question="feedback", dataset="survey", reason="related")
        ])
        self.assertTrue(all(n == 0 for n in broad["counts"].values()))

    def test_reject_unknown_source_mode_and_duplicate_questions(self):
        for questions, excluded, mode in ((self.questions, ["unknown"], "direct"),
                                          (self.questions, [], "other"),
                                          (self.questions * 2, [], "direct")):
            with self.subTest(excluded=excluded, mode=mode), self.assertRaises(ValueError):
                origins.experiment(questions, self.datasets, excluded, mode)


class InputsTest(unittest.TestCase):
    def setUp(self):
        self.baseline = dict(schema="agent-watch.questions.4", partition=dict(approved_for_release=False))
        self.item = dict(key="demo", publish=False, rows=[
            dict(value="synthetic", period="sample", locator="table", url="https://example.invalid",
                 sha256=sha256(b"sample").hexdigest())
        ])

    def read(self, tamper=None, blocks=1):
        page = Path("reader.html")
        folder = Path("supplements")
        extra = folder / "demo" / "evidence.json"
        block = '<script id="evidence" type="application/json">' + json.dumps(self.baseline) + '</script>'
        files = {page: (block * blocks).encode(), extra: json.dumps(self.item).encode()}
        digest = sha256(files[page]).hexdigest()
        pins = {"demo": sha256(files[extra]).hexdigest()}
        if tamper:
            files[page if tamper == "baseline" else extra] += b" "

        def open_bytes(path, mode):
            self.assertEqual(mode, "rb")
            return BytesIO(files[path])

        with patch.multiple(origins, SNAPSHOT=digest, PINS=pins), patch.object(Path, "open", open_bytes):
            return origins.read_inputs(page, folder)

    def test_exact_bytes_required_for_both_inputs(self):
        self.assertEqual(self.read(), (self.baseline, {"demo": self.item}))
        for target in ("baseline", "extra"):
            with self.subTest(target=target), self.assertRaisesRegex(ValueError, "wrong input"):
                self.read(tamper=target)

    def test_valid_digest_does_not_authorize_wrong_scope_or_untraceable_source(self):
        with self.assertRaises(ValueError):
            self.read(blocks=2)
        for obj, change in ((self.baseline["partition"], dict(approved_for_release=True)),
                            (self.item, dict(publish=True)), (self.item, dict(key="other")),
                            (self.item, dict(rows=[])), (self.item["rows"][0], dict(locator="")),
                            (self.item["rows"][0], dict(url="http://example.invalid")),
                            (self.item["rows"][0], dict(sha256="truncated"))):
            with self.subTest(change=change), patch.dict(obj, change), self.assertRaises(ValueError):
                self.read()
