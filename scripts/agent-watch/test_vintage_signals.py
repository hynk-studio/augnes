from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, mock
from zipfile import ZipFile, ZIP_DEFLATED

import vintage_signals as signals


def months(year, month, count):
    for i in range(month - 1, month - 1 + count):
        yield f"{year + i // 12}-{i % 12 + 1:02}"


def compact(obj):
    return json.dumps(obj, separators=(",", ":"))


class SignalsTest(TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "delivery"
        self.labels = ["Other IWA", signals.IWA] + [f"code{i}" for i in range(163)]
        patcher = mock.patch.multiple(
            signals, GUIDE=sha256(b"guide").hexdigest(),
            ROSTER=sha256("\n".join(sorted(self.labels)).encode()).hexdigest())
        patcher.start()
        self.addCleanup(patcher.stop)

    def archive(self, *, guide=b"guide", missing=False, doubled=False):
        with ZipFile(self.path, "w", ZIP_DEFLATED) as z:
            z.writestr(signals.ROOT + "README.pdf", guide)
            rows = ["month,country,topic,share_of_messages"]
            for month in months(2024, 7, 27):
                for key in signals.TOPICS:
                    value = "0.400" if key == "Writing" else "0.100"
                    rows.append(f"{month}-01,KR,{key},{value}")
            z.writestr(signals.ROOT + signals.TOPIC, "\n".join(rows))
            rows = ["quarter,country,iwa_cleaned,share_of_messages"]
            for start in list(months(2025, 1, 21))[::3]:
                for key in self.labels:
                    value = {"Other IWA": "0.99625", signals.IWA: "0.00375"}.get(key, "0.00000")
                    rows.append(f"{start}-01,KR,{key},{value}")
            if missing:
                rows.pop()
            if doubled:
                rows.append(rows[-1])
            z.writestr(signals.ROOT + signals.WORK, "\n".join(rows))
        return signals.extract(self.path)

    def chart(self, *, scale="datum.v", invalid=None):
        rows = [dict(c="GLOBAL", m=0, t=0, v=0)]
        rows.extend(dict(c="KR", m=m, t=t, v=0.4 if t == 6 else 0.1)
                    for m in range(24) for t in range(7))
        if invalid:
            rows[-1].update(invalid)
        spec = {"data": {"values": rows}, "transform": [
            {"as": "month", "calculate": compact(list(months(2024, 7, 24))) + "[datum.m]"},
            {"as": "topic", "calculate": compact(list(signals.LOOKUP)) + "[datum.t]"},
            {"as": "share_of_messages", "calculate": scale},
            {"as": "country", "calculate": "datum.c"}]}
        script = compact(compact({"vegaLiteSpec": spec}))
        self.path.write_text(f"August 6, 2026<script>self.__next_f.push([1,{script}])</script>")
        return signals.extract_chart(self.path)

    def test_separate_editions_and_denominators(self):
        old, new = self.chart(), self.archive()
        self.assertEqual((len(old), len(new)), (168, 196))
        self.assertEqual(old[2].series, "kr-practical")
        self.assertEqual(old[2].value, "10.0")
        self.assertEqual((old[2].series, old[2].value), (new[2].series, new[2].value))
        self.assertNotEqual(old[2].method, new[2].method)
        self.assertNotEqual(new[2].denominator, new[-1].denominator)
        self.assertEqual((new[-1].series, new[-1].start, new[-1].end, new[-1].value),
                         ("kr-work", "2026-07-01", "2026-09-30", "0.375"))
        self.assertEqual(len(set(point.location for point in new)), 196)

    def test_dictionary_and_activity_drift(self):
        for kwargs in [{"guide": b"changed"}, {"missing": True}, {"doubled": True}]:
            with self.subTest(kwargs=kwargs), self.assertRaises(ValueError):
                self.archive(**kwargs)
        self.labels[-1] = "replacement"
        with self.assertRaises(ValueError):
            self.archive()

    def test_chart_rejects_unknown_unit_duplicate_or_invalid_values(self):
        with self.assertRaises(ValueError):
            self.chart(scale="datum.v * 100")
        for row in [{"v": None}, {"v": 40}, {"v": 0.04}, {"t": -1}, {"t": 4}, {"m": False}]:
            with self.subTest(row=row), self.assertRaises(ValueError):
                self.chart(invalid=row)
