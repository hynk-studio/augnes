"""Private source dependence and direction checks. No publication capability."""
import argparse
from collections import defaultdict
from datetime import date
from decimal import Decimal
from hashlib import sha256
from html import escape
import json
from pathlib import Path

from model import check, encode
from vintage_read import BASIS

FILES = {
    "sensitivity": "ee819863c760744f5690ab82bb12eac742f38b7413400ae73a28c5fec90f3d44",
    "rights": "807b7f33cedc050112d1b52862c8a8fb3d7a83339f7e25f7ad583f6b8b31384e",
}
SOURCES = {
    "census": ("미국 Census", ("census-202625",)),
    "openai": ("OpenAI Signals", ("signals-v3", "signals-chart", "signals-chart-2")),
    "anthropic": ("Anthropic", ("api-v1", "chat-v1", "api-june", "chat-june")),
    "dev": ("AIDev", ()), "router": ("OpenRouter", ()), "kr": ("한국 NIA", ()),
    "taobao": ("타오바오 연구", ()), "qje": ("QJE 연구", ()),
}
# Count a current question only when its own underlying series is present.
QUESTIONS = {
    "census-202625": ("미국 기업의 업무 활용",),
    "signals-v3": ("한국 ChatGPT 개인 메시지", "한국 ChatGPT 업무 중 고객 응대"),
    "api-v1": ("전 세계 Claude 직접 API 업무",),
    "chat-v1": ("한국 Claude.ai 전체 중 고객 응대",),
    "dev": ("공개 개발 PR 병합",), "router": ("중개 플랫폼 이용",),
    "kr": ("한국 기업의 AI 이용",), "taobao": ("타오바오 상담 인계",),
    "qje": ("상담원 AI 보조 효과",),
}


def pinned(folder, name):
    path = Path(folder) / (name + ".json")
    try:
        if not path.is_file() or path.is_symlink():
            return None
        with path.open("rb") as stream:
            raw = stream.read(131073)
        if len(raw) <= 131072 and sha256(raw).hexdigest() == FILES[name]:
            return json.loads(raw)
    except OSError:
        pass
    return None


def inventory(view, policies):
    rules = {r["key"]: r for r in policies or []}
    fields = {s["key"]: s["study"] for s in view.get("studies", [])}
    result = []
    for key, (name, keys) in SOURCES.items():
        count, questions, pins = 0, [], {}
        for k in keys:
            if k not in view["editions"]:
                continue
            doc = view["editions"][k]
            pins[k] = doc["digest"]
            count += len(doc["rows"])
            for i, question in enumerate(QUESTIONS.get(k, ())):
                if any(k != "signals-v3" or (p["series"] == "kr-work") == bool(i) for p in doc["rows"]):
                    questions.append(question)
        study = fields.get(key)
        if study:
            count += sum(len(w["rows"]) for g in study["groups"] for w in g["windows"])
            pins[key] = study["digest"]
            questions.extend(QUESTIONS[key])
        rule = rules.get(key)
        state = rule["state"] if count and rule else "hold"
        result.append(dict(key=key, name=name, count=count, questions=questions, pins=pins,
                           state=state, rule=rule, publish=False))
    total = sum(s["count"] for s in result)
    axes = sum(len(s["questions"]) for s in result)
    for s in result:
        s.update(remaining=total-s["count"], retained=axes-len(s["questions"]))
    return result


def classify(a, b):
    if a is None or b is None:
        return "hold"
    if not a or not b:
        return "tie"
    return "flip" if a*b < 0 else "same"


def delta(x, y):
    if (any(x[k] != y[k] for k in (*BASIS, "series")) or x["coverage"] != "full"
            or (date.fromisoformat(y["start"])-date.fromisoformat(x["end"])).days != 1):
        return None
    return Decimal(y["value"]) - Decimal(x["value"])


def clears_rounding(change, a, b):
    # Assume half the last displayed unit per endpoint, independent of sample uncertainty.
    return change is not None and abs(change) > sum(
        Decimal(1).scaleb(Decimal(x["value"]).as_tuple().exponent) / 2 for x in (a, b))


def timelines(editions):
    output = []
    for key in QUESTIONS:
        if key not in editions:
            continue
        groups = defaultdict(list)
        for i, row in enumerate(editions[key]["rows"]):
            groups[row["series"]].append((i, row))
        for series, group in groups.items():
            group.sort(key=lambda x: x[1]["start"])
            windows = []
            for (i, a), (j, b), (k, c) in zip(group, group[1:], group[2:]):
                past, short = delta(a, b), delta(b, c)
                long = None if past is None or short is None else past+short
                windows.append(dict(indices=[i, j, k], short=None if short is None else str(short),
                                    long=None if long is None else str(long), status=classify(short, long),
                                    beyond_rounding=(clears_rounding(short, b, c)
                                                     and clears_rounding(long, a, c))))
            if windows:
                output.append(dict(key=key, series=series, windows=windows))
    return output


def edition_tests(view):
    for pair in view["revisions"]:
        old = view["editions"][pair["prior"]]["rows"]
        new = view["editions"][pair["current"]]["rows"]
        index = {(r["series"], r["start"]): j for j, r in enumerate(new)}
        groups = defaultdict(list)
        for i, r in enumerate(old):
            if (r["series"], r["start"]) in index:
                groups[r["series"]].append((i, index[r["series"], r["start"]]))
        windows = []
        for series, rows in groups.items():
            rows.sort(key=lambda x: old[x[0]]["start"])
            for (i, j), (k, l) in zip(rows, rows[1:]):
                a, b, x, y = old[i], old[k], new[j], new[l]
                # Only the two Signals topic charts have a reviewed cross-release mapping.
                aligned = pair["current"] == "signals-v3" and all(
                    p[f] == q[f] for p, q in ((a, x), (b, y)) for f in ("end", "label", "denominator"))
                left, right = delta(a, b), delta(x, y)
                status = classify(left, right) if aligned else "hold"
                strict = status in ("same", "flip") and min(abs(left),abs(right)) > Decimal("0.1")
                windows.append(dict(series=series, prior=[i, k], current=[j, l], status=status,
                                    beyond_rounding=strict))
        yield dict(prior=pair["prior"], current=pair["current"], windows=windows)


def routing(study):
    if not study:
        return []
    months = study["groups"][0]["windows"]
    out = []
    for i, (a, b) in enumerate(zip(months, months[1:])):
        moves = []
        for left, right in zip(a["rows"], b["rows"], strict=True):
            check(left["label"] == right["label"], "metric mismatch")
            moves.append(100 * (Decimal(right["fraction"]) - Decimal(left["fraction"])))
        out.append(dict(index=i, mixed=min(moves) < 0 < max(moves), deltas=list(map(str, moves))))
    return out


def review(view, folder):
    field = {s["key"]: s["study"] for s in view.get("studies", [])}
    rules = pinned(folder, "rights")
    sensitivity = pinned(folder, "sensitivity") if field.get("dev") else None
    if sensitivity:
        source = field["dev"]["sources"][0]
        if (source["sha256"] != sensitivity["source"]["verified_chunks_sha256_manifest"]
                or source["commit"] != sensitivity["source"]["commit"]):
            sensitivity = None
    return dict(sources=inventory(view, rules), approved_for_release=False,
                rights_digest=FILES["rights"] if rules else None,
                sensitivity_digest=FILES["sensitivity"] if sensitivity else None,
                development=sensitivity, time=timelines(view["editions"]),
                editions=list(edition_tests(view)), routing=routing(field.get("router")))


def resolve(folder, ref):
    prefix, digest, i, j = ref.split(":")
    check(prefix == "stress1" and digest == FILES["sensitivity"], "invalid citation")
    check(all(s.isascii() and s.isdecimal() and str(int(s)) == s for s in (i, j)), "invalid indices")
    data = pinned(folder, "sensitivity")
    check(data is not None, "missing selection")
    pair = data["pairs"][int(i)]
    return dict(source=data["source"], prior=pair["prior"], current=pair["current"],
                baseline=pair["rows"][0], selection=pair["rows"][int(j)], citation=ref)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("folder", type=Path)
    parser.add_argument("citation")
    args = parser.parse_args()
    try:
        print(encode(resolve(args.folder, args.citation)))
    except (ValueError, IndexError, KeyError, OverflowError):
        parser.exit(1, encode(dict(state="hold", reason="absent_or_invalid_comparison"))+"\n")


def static_review(report):
    yield '<h2 class="archive-title">검증 · 비공개 검토용</h2>'
    yield '<p>각 출처를 단독으로 제외했을 때의 관측과 이용 조건입니다. 공개 승인은 포함되지 않습니다.</p>'
    for s in report["sources"]:
        yield (f'<details><summary>{escape(s["name"])} 제외 · 남는 기록 {s["remaining"]}개 · '
               f'남는 항목 {s["retained"]}개</summary><p>빠지는 항목 · '
               f'{escape(", ".join(s["questions"]) or "없음")}</p>')
        if s["rule"]:
            for field in ("basis", "limits", "next"):
                yield f'<p>{escape(s["rule"][field])}</p>'
        else:
            yield '<p>이용 조건 확인 보류</p>'
        yield '</details>'
    for title, groups in (("비교 기간", report["time"]), ("판본", report["editions"])):
        rows = [w for g in groups for w in g["windows"]]
        usable = [r for r in rows if r["status"] != "hold"]
        yield (f'<p>{title} · 비교 {len(usable)}건 중 방향 역전 '
               f'{sum(r["status"] == "flip" for r in usable)}건 · 보류 {len(rows)-len(usable)}건</p>')
    if report["development"]:
        yield '<p>공개 개발 · 전체 PR의 7일 미만 병합 비율 변화와 비교합니다.</p>'
        for i, pair in enumerate(report["development"]["pairs"]):
            yield f'<details><summary>{pair["prior"]} → {pair["current"]} · 역전 {pair["flips"]}건</summary>'
            for j, r in enumerate(pair["rows"]):
                yield (f'<p>{escape(r["label"])} · {r["delta_pp"]}%p</p>'
                       f'<code>stress1:{report["sensitivity_digest"]}:{i}:{j}</code>')
            yield '</details>'
    else:
        yield '<p>공개 개발 조건 비교 보류</p>'
