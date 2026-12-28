"""Synthetic opt-ins and failures for the frozen comparison sources."""
from hashlib import sha256
import json
import unittest
from unittest.mock import patch

import public_support
import source_projection as sources
import support_series as host
import test_support_series as fixture


class SourceProjectionTest(unittest.TestCase):
    def setUp(self):
        f = fixture.SeriesTest()
        self.addCleanup(f.doCleanups)
        f.setUp()
        topics = host.topic_edition(f.db, f.head)
        self.enterContext(patch.object(sources, "TOPICS", topics))
        self.env = host.topic_bindings(f.db, f.head, topics)
        self.selection = f.selection
        rows = []
        for i, month in enumerate(sources.MONTHS):
            for j, product in enumerate(("claude_code", "claude_ai")):
                for k, (code, (label, _)) in enumerate(sorted(f.rows[month].items())):
                    rows.append(f"{product},{month},GLOBAL,request,{code},{label},{j+i/10+k/100:.2f}")
            rows.append(f"claude_ai,{month},KOR,iwa,4.A.4.a.8.I03,Activity,2.0{i}")
            rows.append(f"claude_ai,{month},GLOBAL,iwa,4.A.4.a.8.I03,Activity,7")
        self.selection.write_text(self.selection.read_text() + "\n" + "\n".join(reversed(rows)))
        self.enterContext(patch.object(public_support, "SELECTION", sha256(self.selection.read_bytes()).hexdigest()))
        self.signals = f.db.with_suffix(".csv")
        self.signals.write_text("quarter,country,iwa_cleaned,share_of_messages\n"
                                "2026-07-01,KR,4.A.4.a.8.I03,0.00123\n"
                                "2026-04-01,KR,4.A.4.a.8.I03,0.00001\n")
        self.enterContext(patch.object(sources, "SIGNALS", sha256(self.signals.read_bytes()).hexdigest()))
        self.pins = sources.source_editions(self.env, self.selection, self.signals)

    def bound(self, env=None):
        return sources.source_bindings(self.env if env is None else env, self.selection, self.pins, self.signals)

    def test_order_units_and_approval_scope(self):
        self.assertEqual(set(self.pins), {"chat", "code", "korea"})
        result = self.bound()
        for key, pin in self.pins.items():
            binding = "AGENT_WATCH_" + key.upper()
            raw = result[binding]
            if key == "korea":
                expected = [[200, 201, 202, 203, 204, 205], [1, 123]]
            else:
                expected = [[100 * (key == "chat") + 10 * i + k for k in range(20)] for i in range(7)]
            self.assertEqual(raw, fixture.compact(dict(topics=sources.TOPICS, source=key, values=expected)))
            self.assertEqual(pin, sha256(("augnes.agent-watch.source.v1\n" + raw).encode()).hexdigest())
            self.assertEqual(result[binding + "_REVIEW"], "sha256:" + pin)
            self.assertNotIn(binding, self.env)
        self.assertEqual(sources.source_bindings(result, self.selection, {}), self.env)
        self.assertEqual(sources.source_bindings(self.env, None, None), self.env)

    def test_hold_withdrawal_and_unapproved_sources_do_not_leak_old_bindings(self):
        previous = self.bound()
        for grant in ("hold", "withdrawn", self.pins["chat"], "sha256:" + self.pins["code"]):
            result = sources.source_bindings(previous, self.selection, dict(code=grant, chat=self.pins["chat"]))
            expected = "withdrawn" if grant == "withdrawn" else "hold"
            self.assertEqual(result, dict(self.env, AGENT_WATCH_CODE_REVIEW=expected,
                             AGENT_WATCH_CHAT=previous["AGENT_WATCH_CHAT"],
                             AGENT_WATCH_CHAT_REVIEW=previous["AGENT_WATCH_CHAT_REVIEW"]))

    def test_missing_or_damaged_signals_only_blocks_the_regional_context(self):
        previous = self.bound()
        expected = dict(previous, AGENT_WATCH_KOREA_REVIEW="hold")
        del expected["AGENT_WATCH_KOREA"]
        self.assertEqual(sources.source_bindings(previous, self.selection, self.pins), expected)
        self.signals.unlink()
        self.assertEqual(self.bound(previous), expected)
        self.signals.write_text("not the reviewed data")
        self.assertEqual(self.bound(previous), expected)
        self.assertEqual(set(sources.source_editions(self.env, self.selection, self.signals)), {"chat", "code"})

    def test_corrupt_extract_and_stale_parent_are_never_candidates(self):
        for key in self.env:
            env = dict(self.env)
            env[key] += " "
            self.assertEqual(sources.source_editions(env, self.selection, self.signals), {})
            self.assertEqual(self.bound(env), dict(env, AGENT_WATCH_CHAT_REVIEW="hold",
                             AGENT_WATCH_CODE_REVIEW="hold", AGENT_WATCH_KOREA_REVIEW="hold"))
        stale = json.loads(self.env["AGENT_WATCH_TOPICS"])
        stale["pairs"][0][0][0] += 1
        raw = fixture.compact(stale)
        pin = sha256(("augnes.agent-watch.topics.v1\n" + raw).encode()).hexdigest()
        env = dict(self.env, AGENT_WATCH_TOPICS=raw, AGENT_WATCH_TOPICS_REVIEW="sha256:" + pin)
        self.assertEqual(sources.source_editions(env, self.selection, self.signals), {})
        withdrawn = {"AGENT_WATCH_REVIEW": "withdrawn"}
        self.assertEqual(self.bound(withdrawn), withdrawn)
        self.selection.write_bytes(self.selection.read_bytes() + b"\n")
        self.assertEqual(sources.source_editions(self.env, self.selection, self.signals), {})
        self.selection.unlink()
        self.assertEqual(sources.source_editions(self.env, self.selection, self.signals), {})
