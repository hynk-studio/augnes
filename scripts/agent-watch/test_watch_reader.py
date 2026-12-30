"""Offline index tests with synthetic private inputs."""
import unittest

from test_watch_world import example
from watch_reader import build, fingerprint, resolve, sha
from world_reader import encode


def metric(basis):
    edition = "b" * 64
    suffix = "/topics.json" if basis == "topics" else ".json"
    gap = {"from": "2030-01", "period": "2030-02", "reason": "coverage",
           "values": [None, 1], "change_pp": None}
    point = {"from": "2030-02", "period": "2030-03", "reason": None, "values": [1, 3],
             "change_pp": 2, "edition": edition, "citation": "/agent-watch/demo/v/" + edition + suffix,
             "check": "/agent-watch/demo/check/" + edition + suffix}
    return dict(slug="demo", basis=basis, en="Demo", ko="예시", points=[gap, point])


def points(doc, source="api", key="demo-sample"):
    return doc["channels"][source]["observation"]["series"][key]["points"]


class WatchReader(unittest.TestCase):
    def setUp(self):
        self.api = dict(series={"demo-" + b: metric(b) for b in ("sample", "topics")})

    def index(self, **states):
        raw = {"api": encode(self.api).encode(), "world": encode(example()).encode()}
        specs = {k: dict(state="include", sha256=sha(v)) for k, v in raw.items()}
        specs.update(states)
        return build(dict(visibility="private", sources=specs), raw.__getitem__)

    def test_no_read_without_valid_grant(self):
        specs = {"world": {"state": "hold"}, "api": {"state": "withdrawn"},
                 "models": {"state": "include"}}
        doc = build(dict(visibility="private", sources=specs), self.fail)
        self.assertEqual(doc["channels"], {"world": {"state": "hold"}, "api": {"state": "withdrawn"},
                                           "models": {"state": "unavailable"}, "census": {"state": "unavailable"}})
        with self.assertRaises(ValueError):
            build(dict(visibility="public", sources=specs), self.fail)

    def test_bad_hash_or_hold_affects_only_one_channel(self):
        full = self.index()
        for source, key, other, other_key in (("api", "demo-sample", "world", "a"),
                                              ("world", "a", "api", "demo-sample")):
            pin = points(full, source, key)[-1]["ref"]
            kept = points(full, other, other_key)[-1]
            for spec, state in ((dict(state="include", sha256="0"*64), "unavailable"),
                                (dict(state="hold"), "hold")):
                doc = self.index(**{source: spec})
                self.assertEqual(doc["channels"][source], {"state": state})
                self.assertNotEqual(doc["edition"], full["edition"])
                self.assertEqual(resolve(doc, kept["ref"])["point"], kept)
                with self.assertRaises(ValueError):
                    resolve(doc, pin)

    def test_held_pair_has_no_reference(self):
        doc = self.index()
        gap, current = points(doc)
        self.assertTrue({"citation", "check", "ref", "edition"}.isdisjoint(gap))
        with self.assertRaises(ValueError):
            resolve(doc, current["ref"].replace(current["period"], gap["period"]))
        self.api["series"]["demo-sample"]["points"][0]["ref"] = current["ref"]
        self.assertEqual(self.index()["channels"]["api"], {"state": "unavailable"})

    def test_reference_binds_period_denominator_and_evidence(self):
        doc = self.index()
        p = points(doc)[-1]
        ref = p["ref"]
        self.assertEqual(resolve(doc, ref)["question"]["basis"], "sample")
        with self.assertRaises(ValueError):
            resolve(doc, ref.replace("demo-sample", "demo-topics"))
        p["change_pp"] = 0
        with self.assertRaises(ValueError):
            resolve(doc, ref)
        doc.pop("edition")
        doc["edition"] = fingerprint(doc)
        with self.assertRaises(ValueError):
            resolve(doc, ref)
        self.api["series"]["demo-topics"]["points"][-1] = metric("sample")["points"][-1]
        self.assertEqual(self.index()["channels"]["api"], {"state": "unavailable"})


if __name__ == "__main__":
    unittest.main()
