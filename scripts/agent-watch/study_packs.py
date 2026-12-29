"""Read only the reviewed, aggregate-only field studies. No network or raw downloads."""
import argparse
from hashlib import sha256
from html import escape
import json
from pathlib import Path
import sys

from model import check, encode

# Digests identify the private, normalized selections, separate from upstream file hashes.
# Retain old entries when admitting another edition. A reference never follows a newer digest.
PACKS = {
    "dev": ("AIDev-pop v5", "4c895a55a1a6b52b9e5d29b1e457919ce81a204ce4d15c864d613486b697d277"),
    "router": ("OpenRouter", "406f930e96902e5a67c1dfea1c18c3413f62909d2d66ac49ce489388c1ee7e45"),
    "kr": ("기업정보화통계조사", "7b522a1cb158f0d143a7565d369809c557a4e158f6432272a8844c25c87b087e"),
    "taobao": ("타오바오 실험", "c05717edd300b8cb38a550841ab9811cd3e91180cf323fa2db4b62fcc89f6445"),
    "qje": ("상담원 보조 연구", "f62dfa5f0f6f9140a85ddf04bec49ffd131f4119549ce54faedcfdc31b6dc08b"),
}


def read(folder, key):
    _, expected = PACKS[key]
    path = Path(folder) / (key + ".json")
    check(path.is_file() and not path.is_symlink(), "missing selection")
    with path.open("rb") as source:
        raw = source.read(262145)
    check(len(raw) <= 262144 and sha256(raw).hexdigest() == expected, "unreviewed selection")
    data = json.loads(raw)
    check(data["id"] == key and raw == encode(data).encode(), "invalid selection")
    data["digest"] = expected
    for i, group in enumerate(data["groups"]):
        for j, window in enumerate(group["windows"]):
            for k, row in enumerate(window["rows"]):
                row["citation"] = f"field1:{key}:{expected}:{i}:{j}:{k}"
    return data


def studies(folder):
    entries = []
    for key, (name, _) in PACKS.items():
        try:
            item = read(folder, key)
        except (OSError, ValueError):
            item = None
        entries.append(dict(key=key, name=name, study=item))
    return entries


def resolve(folder, ref):
    version, key, expected, i, j, k = ref.split(":")
    check(version == "field1" and key in PACKS and PACKS[key][1] == expected, "unknown selection")
    data = read(folder, key)
    group = data["groups"][int(i)]
    window = group["windows"][int(j)]
    row = window["rows"][int(k)]
    check(row["citation"] == ref, "invalid reference")
    return dict(study=key, source=data["sources"][window["source"]], sources=data["sources"],
                credit=data["credit"], question=group["question"], population=group["base"],
                limit=group["note"], period=window["time"], observation=row)


def disclosures(entries):
    yield '<h2 class="archive-title">현장 자료</h2><p>연구별 집계 기준과 관측 시점이 다릅니다.</p>'
    for entry in entries:
        data = entry["study"]
        if not data:
            yield f'<p>{escape(entry["name"])} · 자료 없음 또는 검증 보류</p>'
            continue
        yield (f'<details><summary>{escape(data["tag"])} · {escape(data["title"])} '
               f'{escape(data["headline"])} · {escape(data["period"])}</summary>')
        yield f'<p>{escape(data["credit"])}</p>'
        for source in data["sources"]:
            yield f'<a href="{escape(source["url"])}">{escape(source["title"])}</a><br>'
        for group in data["groups"]:
            yield (f'<h3>{escape(group["question"])}</h3><p>{escape(group["base"])}</p>'
                   f'<p>{escape(group["note"])}</p>')
            for w in group["windows"]:
                yield f'<details><summary>{escape(w["time"])}</summary>'
                for r in w["rows"]:
                    yield (f'<p><b>{escape(r["label"])} · {escape(r["value"] + r["unit"])}</b>'
                           f'<br>{escape(r["detail"])}<br>{escape(r["locator"])}</p>'
                           f'<code>{escape(r["citation"])}</code>')
                yield '</details>'
        yield '</details>'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("citation")
    args = parser.parse_args()
    try:
        print(encode(resolve(args.folder, args.citation)))
    except (ValueError, KeyError, OSError, IndexError):
        print(encode(dict(state="hold", reason="absent_or_invalid_field_reference")), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
