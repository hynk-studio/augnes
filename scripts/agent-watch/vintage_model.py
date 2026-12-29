"""One published percentage. Source-specific classification stays in the adapters."""
from dataclasses import dataclass


@dataclass(frozen=True)
class Point:
    series: str
    label: str
    start: str
    end: str
    value: str
    denominator: str
    method: str
    location: str
    coverage: str = "full"
    published: str | None = None
    se: str | None = None
