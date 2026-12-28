"""Synthetic CSVs for the reviewed two-period extraction rules."""
import unittest

from series_extract import extract


SIGNALS = b"quarter,country,iwa_cleaned,share_of_messages\n"
PAYMENTS = b"day,usd,gross,tx,resources,hosts,listed,listed_hosts,resources_gap,hosts_gap\n"
PAGEVIEWS = b"timestamp,views\n"


class SeriesExtractTest(unittest.TestCase):
    def test_activity_selection_precision_and_record_order(self):
        rows = (b"2025-01-01,KR,4.A.4.a.8.I03,0.00016\n"
                b"2024-10-01,KR,Other IWA,0.2\n"
                b"2024-10-01,KR,4.A.4.a.8.I03,3e-05\n")
        quarters = ["2024-10-01", "2025-01-01"]
        result = extract("signals_kr", SIGNALS + rows, quarters)
        self.assertEqual(result["records"], [3, 1])
        self.assertEqual(result["row_count"], 3)
        self.assertEqual(result["values"]["observed"], [0.003, 0.016])
        self.assertEqual(result["values"]["delta"], 0.013)
        self.assertEqual(result["values"]["source_shares"], ["3e-05", "0.00016"])
        for invalid in (rows.replace(b"KR", b"US"), rows.replace(b"3e-05", b"1.1"),
                        rows.replace(b"3e-05", b"NaN"), rows.replace(b"3e-05", b""),
                        rows.replace(b"2025-01", b"2025-02"), rows + b"2024-10-01,KR,Other IWA,0.1\n"):
            with self.assertRaises(ValueError):
                extract("signals_kr", SIGNALS + invalid, quarters)

    def test_full_utc_days_and_missing_listings(self):
        rows = (b"2026-11-21,1,2,8,,,,,,\n"
                b"2026-11-22,2,3,5,,,,,,\n"
                b"2026-11-23,3,4,0,1,1,1,1,0,0\n")
        days = ["2026-11-21", "2026-11-22"]
        result = extract("x402", PAYMENTS + rows, days)
        self.assertEqual(result["records"], [2, 3])
        self.assertEqual(result["values"]["observed"], [5, 0])
        self.assertEqual(result["values"]["delta"], -5)
        self.assertEqual(result["values"]["collection_days"], ["2026-11-22", "2026-11-23"])
        with self.assertRaises(ValueError):
            extract("x402", PAYMENTS + rows, ["2026-11-20", "2026-11-21"])
        with self.assertRaises(ValueError):
            extract("x402", PAYMENTS + rows.replace(b",5,", b",,"), days)

    def test_daily_utc_dates_and_absence(self):
        days = ["2024-02-29", "2024-03-01"]
        raw = PAGEVIEWS + b"2024022900,2\n2024030100,4\n"
        result = extract("wiki_ko", raw, days)
        self.assertEqual(result["values"]["observed"], [2, 4])
        self.assertEqual(result["values"]["periods"], days)
        for invalid in (b"", PAGEVIEWS, raw.replace(b"views", b"other"), raw + b"2024030100,2\n",
                        raw.replace(b"2900", b"2901"), raw.replace(b"2900", b"2800"),
                        raw.replace(b",4", b",4,5"), raw.replace(b",4", b",-1"),
                        raw.replace(b",4", b",1.5"), raw + b'"bad CSV\n', raw + b"\xff"):
            with self.assertRaises(ValueError):
                extract("wiki_ko", invalid, days)
        for days in (["2024-03-01", "2024-02-29"], ["2024-02-28", "2024-03-01"],
                     ["20240229", "20240301"], ["2024-02-29"], [None, "2024-03-01"]):
            with self.assertRaises(ValueError):
                extract("wiki_ko", raw, days)
        with self.assertRaises(ValueError):
            extract("unsupported", raw, ["2024-02-29", "2024-03-01"])
