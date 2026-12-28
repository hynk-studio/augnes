"""Stream one Economic Index delivery and return only verified global request rows."""
import csv
from hashlib import sha256
from io import StringIO

from editions import fingerprint
from model import check, digest, number
import release_update as update
import support_source as supplier


# The v1.0 Claude.ai delivery already exceeds 15 million rows and 1.9 GB.
LIMITS = {"1p_api.csv": (supplier.MAX_ROWS, supplier.MAX_BYTES),
          "claude_code.csv": (supplier.MAX_ROWS, supplier.MAX_BYTES),
          "claude_ai.csv": (32_000_000, 4 * 1024**3)}
MAX_RECORD = 65536


def _rows(stream, hasher, limit):
    size = record_start = 0

    def lines():
        nonlocal size
        while True:
            line = stream.readline(MAX_RECORD + 1)
            check(isinstance(line, bytes), "expected binary CSV stream")
            if not line:
                return
            size += len(line)
            # Include every physical line of a quoted CSV record in its bound.
            check(size <= limit and size - record_start <= MAX_RECORD, "delivery exceeds input limits")
            hasher.update(line)
            yield line.decode()

    try:
        for row in csv.reader(lines(), strict=True):
            record_start = size
            yield row
    except csv.Error as exc:
        raise ValueError("malformed delivery CSV") from exc


def extract(stream, filename, receipt):
    """Use a release_update._manifest receipt. The caller owns and closes the stream."""
    check(filename in LIMITS, "unsupported delivery")
    row_limit, byte_limit = LIMITS[filename]
    months = update._calendar(receipt["release"])
    item = receipt["files"][filename]
    expected, checksum = item["rows"], fingerprint(item["sha256"])
    number(expected, 20 * len(months), row_limit)
    groups, hasher, count = {}, sha256(), 0
    rows = _rows(stream, hasher, byte_limit)
    check(next(rows, None) == list(supplier.SCHEMA), "unexpected delivery columns")
    for count, row in enumerate(rows, 1):
        check(count <= expected and len(row) == len(supplier.SCHEMA), "unexpected delivery row")
        start, end, geo, level, category, depth, metric, value, label, topic = row
        month = start[:7]
        try:
            check(month <= months[-1] and end == supplier._exclusive_end(start), "unexpected month")
        except OverflowError as exc:
            raise ValueError("invalid delivery date") from exc
        if month >= update.FIRST and (geo, level, category, depth, metric) == (
                "GLOBAL", "global", "request", "2", "pct"):
            supplier._add(groups, month, topic, label, value)
            check(len(groups[month]) <= 20, "unexpected topic count")
    check(count == expected and hasher.hexdigest() == checksum, "delivery does not match manifest")

    result = StringIO(newline="")
    writer = csv.writer(result)
    writer.writerow(update.HEADER)
    for month in months:
        group = groups.get(month, {})
        check(len(group) == 20 and digest({k: v[0] for k, v in group.items()}) == update.ROSTER,
              "incomplete period or changed topic roster")
        check(0 < sum(v[1] for v in group.values()) <= 10000, "invalid topic total")
        for key, (label, bp) in sorted(group.items()):
            writer.writerow([filename[:-4], month, "GLOBAL", "request", key, label,
                             f"{bp // 100}.{bp % 100:02d}"])
    return result.getvalue().encode()
