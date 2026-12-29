"""Reviewed public aggregate inputs. File identity is part of the adapter contract."""
from collections.abc import Callable
from dataclasses import dataclass
from functools import partial
from pathlib import Path

from vintage_model import Point
import vintage_census
import vintage_economic
import vintage_signals


@dataclass(frozen=True)
class Source:
    family: str
    order: int
    edition: str
    url: str
    size: int
    sha256: str
    extract: Callable[[Path], list[Point]]
    credit: str


_HUB = "https://huggingface.co/datasets/Anthropic/EconomicIndex/resolve/main/"
_JUNE = _HUB + "release_2026_06_26/data/aei_"
_AEI = "Anthropic Economic Index · CC BY"
_SIGNALS = "OpenAI Signals · Chatterji et al. (2026) · CC BY 4.0"
_ONET = " · O*NET® Database, USDOL/ETA · CC BY 4.0"
SOURCES = {
    "census-202625": Source(
        "census", 202625, "U.S. BTOS National through 202625",
        "https://www.census.gov/hfp/btos/downloads/National.xlsx", 104033,
        "eafea545e3438bc5773daefb5cee9d68f742188e36cb937528ef3ee26901859a",
        vintage_census.extract, "U.S. Census Bureau, Business Trends and Outlook Survey"),
    "signals-chart": Source(
        "signals-kr", 1, "OpenAI · August 6 article chart as retrieved December 29, 2026",
        "https://openai.com/index/how-the-world-is-putting-chatgpt-to-work/", 1871607,
        "bd145aee280a8cd835e1e85157c7df1d4e8fff3e3d11a74a2229b622fc2ebcc9",
        vintage_signals.extract_chart, _SIGNALS),
    # Same August chart, different HTML capture. Equal order prevents a spurious revision.
    "signals-chart-2": Source(
        "signals-kr", 1, "OpenAI · August 6 article chart · December 29, 2026 capture 2",
        "https://openai.com/index/how-the-world-is-putting-chatgpt-to-work/", 1871601,
        "896b7288ee102ebce7c72c55220418265930abe40df2397a1603a02c8a8b43fe",
        vintage_signals.extract_chart, _SIGNALS),
    "signals-v3": Source(
        "signals-kr", 2, "OpenAI Signals v3.0 · through September 2026",
        "https://cdn.openai.com/signals/data-download-csv.zip", 2011697,
        "04ab1a32e509aa75fd150f0d21c4d126305cc84018fc01a02a097088eaff6ef6",
        vintage_signals.extract, _SIGNALS + _ONET),
    "api-june": Source(
        "aei-api", 1, "Economic Index · June 26, 2026 · first-party API",
        _JUNE + "1p_api_2026-06-26.csv", 77282477,
        "62197f003e001945ad130c2f26f5e07f3fda45ff41644df91444b04fd524a19f",
        partial(vintage_economic.extract_api, legacy=True), _AEI),
    "api-v1": Source(
        "aei-api", 2, "Economic Index · release-2026-10 v1.0 · first-party API",
        _HUB + "v1.0/1p_api.csv", 154968713,
        "2896100089f7f78dd4f2f4ffc98fac3c3e8b4ea988aa30b4c559af4a1aa18ba8",
        vintage_economic.extract_api, _AEI),
    "chat-june": Source(
        "aei-chat", 1, "Economic Index · June 26, 2026 · Claude.ai",
        _JUNE + "claude_ai_2026-06-26.csv", 219174671,
        "f974b358bce0e5a8417510c61da4342234cd0de9d9d0b62acf4c6dbcf8ec7b68",
        partial(vintage_economic.extract_chat, legacy=True), _AEI + _ONET),
    "chat-v1": Source(
        "aei-chat", 2, "Economic Index · release-2026-10 v1.0 · Claude.ai",
        _HUB + "v1.0/claude_ai.csv", 1923181124,
        "ed3f25026ca2d7664eb33d19bfb4e2385cb35cdb93e71da417ab48981eaa3e2f",
        vintage_economic.extract_chat, _AEI + _ONET),
}
