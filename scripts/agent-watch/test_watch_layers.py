"""Synthetic checks for the private review partition. No archive or network access."""
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from model import encode
import watch_layers as layers


def fixture():
    """Match the admission totals using arbitrary allocations and sentinel fields."""
    editions, studies, owners = {}, [], {}

    def add(key, owner, state, size):
        policy = dict(key=owner, state=state)
        source = owners.setdefault(owner, dict(key=owner, state=state, publish=False,
                                               rule=policy, pins={}, count=0))
        source["pins"][key] = key
        source["count"] += size
        return [dict(citation=f"{key}-{i}", value="demo", internal="row-secret") for i in range(size)]

    for key, owner in (layers.CURRENT | layers.OLD).items():
        size = 70 if key in layers.OLD else 396 if key == "api-v1" else 1
        rows = add(key, owner, "metric", size)
        for i, row in enumerate(rows):
            row.update(coverage="partial" if key == "api-v1" and i < 21 else "full",
                       denominator="sample", merged="aggregate-only")
        editions[key] = dict(digest=key, source=dict(credit="test", extra="source-secret"), rows=rows)
    for key, state in layers.STUDIES.items():
        rows = add(key, key, state, 119 if key == "dev" else 71)
        for row in rows:
            row.update(eligible=1, denominator="metric-only")
        window = dict(time="period", source=0, rows=rows)
        study = dict(id=key, digest=key, credit="test", sources=[dict(title="test", extra="source-secret")],
                     groups=[dict(title="group", windows=[window])])
        studies.append(dict(key=key, study=study))
    sources = list(owners.values())
    digest = sha256(encode([s["rule"] for s in sources]).encode()).hexdigest()
    review = dict(sources=sources, rights_digest=digest, approved_for_release=False)
    return dict(schema="agent-watch.questions.3", unavailable=[], review=review,
                editions=editions, studies=studies)


class LayersTest(unittest.TestCase):
    def setUp(self):
        self.data = fixture()
        pins = patch.dict(layers.FILES, rights=self.data["review"]["rights_digest"])
        pins.start()
        self.addCleanup(pins.stop)

    def test_exact_bytes_limit_and_single_evidence_block(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "reader.html"
            block = b'<script id="evidence" type="application/json">{"sample":true}</script>'
            digest = sha256(block).hexdigest()
            path.write_bytes(block)
            with patch.object(layers, "BASE", digest):
                self.assertEqual(layers.baseline(path), {"sample": True})
                path.write_bytes(block + b" ")
                with self.assertRaises(ValueError):
                    layers.baseline(path)
            path.write_bytes(block * 2)
            with patch.object(layers, "BASE", sha256(block * 2).hexdigest()), self.assertRaises(ValueError):
                layers.baseline(path)
            oversized = b"x" * 2_000_001
            path.write_bytes(oversized)
            with self.assertRaises(ValueError):
                layers.read_pinned(path, sha256(oversized).hexdigest())

    def test_routes_require_known_origin_coverage_and_policy(self):
        for key, state, coverage in (("unknown", "metric", "full"), ("api-v1", "metric", "unknown"),
                                     ("signals-v3", "hold", "full"), ("dev", "metric", "full"),
                                     ("router", "aggregate", "full"), ("qje", "hold", "full")):
            with self.subTest(key=key), self.assertRaises(ValueError):
                layers.routes(key, dict(coverage=coverage), state)
        self.assertEqual(layers.routes("api-june", dict(coverage="partial"), "metric"),
                         ("research", "previous"))

    def test_candidate_fields_and_provenance_are_isolated(self):
        groups, manifest = layers.partition(self.data)
        self.assertFalse(manifest["approved_for_release"])
        seen = set()
        for key, group in groups.items():
            self.assertFalse(group["approved_for_release"])
            self.assertTrue(all(not s["publish"] for s in group["sources"].values()))
            self.assertEqual(set(group["sources"]), {r["origin"] for r in group["records"]})
            refs = {r["citation"] for r in group["records"]}
            self.assertTrue(seen.isdisjoint(refs))
            seen.update(refs)
            if key != "research":
                self.assertNotIn("secret", encode(group))
        self.assertEqual(len(seen), manifest["total"])
        self.assertTrue(all(r["origin"] in layers.CURRENT and r["coverage"] == "full"
                            and "merged" not in r for r in groups["metrics"]["records"]))
        self.assertTrue(all(r["origin"] == "dev" and "denominator" not in r
                            for r in groups["aggregates"]["records"]))
        self.assertEqual({r["reason"] for r in groups["research"]["records"]},
                         {"previous", "partial", "restricted"})

    def test_reject_changed_review_source_and_row_bindings(self):
        for case in ("grant", "policy", "edition", "study", "extra", "duplicate", "coverage"):
            data = fixture()
            first = data["review"]["sources"][0]
            rows = data["editions"]["api-v1"]["rows"]
            if case == "grant":
                first["publish"] = True
            elif case == "policy":
                first["rule"]["new"] = True
            elif case == "edition":
                data["editions"]["api-v1"]["digest"] = "later"
            elif case == "study":
                data["studies"][0]["study"]["digest"] = "later"
            elif case == "extra":
                data["editions"]["unreviewed"] = {}
            elif case == "duplicate":
                rows[-1]["citation"] = rows[0]["citation"]
            else:
                rows[0]["coverage"] = "full"
            with self.subTest(case=case), self.assertRaises(ValueError):
                layers.partition(data)

    def test_single_output_projects_only_its_own_rows(self):
        all_layers, manifest = layers.partition(self.data)
        for output in (*layers.OUTPUTS, "reader", "manifest"):
            with self.subTest(output=output):
                subset, summary = layers.partition(self.data, output)
                self.assertEqual(summary, manifest)
                self.assertEqual(subset, {output: all_layers[output]} if output in all_layers else {})

    def test_comparison_input_is_confined_to_research_and_reader(self):
        with patch.object(layers, "baseline", return_value=self.data), patch.object(layers, "comparison") as compare:
            for output in ("metrics", "aggregates", "manifest"):
                with self.subTest(output=output):
                    with self.assertRaises(ValueError):
                        layers.build(None, output, Path("unrelated"))
                    self.assertNotIn("comparison", layers.build(None, output))
            for output in ("reader", "research", "unknown"):
                with self.subTest(output=output), self.assertRaises(ValueError):
                    layers.build(None, output)
            compare.assert_not_called()
