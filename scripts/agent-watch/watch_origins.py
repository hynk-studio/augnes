"""Private provenance and omission experiments for the fixed 39-B8 reader."""
import argparse
from hashlib import sha256
from itertools import combinations
import json
from pathlib import Path
import sys

from model import check, encode
from watch_explore import render
from watch_layers import read_pinned

SNAPSHOT = "a8663b9b1f5ded18569d6eff17f324ed1b099001d1b7ce9be775c23ff5423fd2"
PINS = {
    "service": "a7b52e354f29f8f5ac09b570c6411769fcc6acbacc8b241793328994cd4c32ee",
    "code": "9207bbede6844e442b108545f22c88a9a138e9f0b4e9cf7c25a9b91ddcbbf813",
    "adoption": "0926667f669a1b666f07e7e71142cef005c9141c87aeed312978b1f41710cfa6",
    "panasonic": "ec935e3706a53ddc06ce022db036071f2565a1c67e17c822ff1f549f67778d24",
}
THEMES = {"service": "고객 지원", "code": "소프트웨어 개발",
          "adoption": "기업 도입", "usage": "메시지와 토큰"}
# Measurement owners refer to the organization that recorded the underlying
# events. One joint survey is one unit. An unnamed employer stays uncounted.
OWNERS = {
    "anthropic": "Anthropic", "openai": "OpenAI", "github": "GitHub",
    "router": "OpenRouter", "census": "미국 Census", "nia": "과기정통부·NIA",
    "taobao": "타오바오", "klarna": "Klarna", "service": "NatWest",
    "code": "LY Corporation", "adoption": "BBVA", "panasonic": "Panasonic Connect",
}
DROPS = {"none": "제외 없음", "both": "Anthropic + OpenAI", **OWNERS,
         "aid": "AIDev 수집본", "logs": "AgentLogs 수집본", "qje": "QJE 연구"}
# Product, upstream owner, event family. Different releases and republications
# are not datasets. PR collections overlap even though their collectors differ.
DATASETS = {
    "signals": ("OpenAI Signals", "openai", "personal-chatgpt"),
    "api": ("Claude 직접 API", "anthropic", "claude-api"),
    "chat": ("Claude.ai", "anthropic", "claude-chat"),
    "router": ("State of AI", "router", "router"),
    "aid": ("AIDev v5", "github", "github-pr"),
    "logs": ("AgentLogs", "github", "github-pr"),
    "census": ("BTOS", "census", "btos"),
    "nia": ("기업정보화통계조사", "nia", "nia-survey"),
    "taobao": ("타오바오 상담 실험", "taobao", "taobao"),
    "qje": ("Generative AI at Work", None, "qje-study"),
    "klarna": ("Klarna 상담 로그", "klarna", "klarna"),
    "service": ("Cora 운영 통계", "service", "cora"),
    "code": ("State of LY", "code", "ly-survey"),
    "adoption": ("BBVA 사내 AI 활용", "adoption", "bbva"),
    "panasonic": ("ConnectAI 이용 실적", "panasonic", "connectai"),
}


def read_inputs(path, folder):
    raw = read_pinned(path, SNAPSHOT)
    marker = '<script id="evidence" type="application/json">'
    check(raw.count(marker) == 1, "evidence block")
    data = json.loads(raw.split(marker)[1].split("</script>", 1)[0])
    check(data["schema"] == "agent-watch.questions.4"
          and data["partition"]["approved_for_release"] is False, "baseline")
    additional = {}
    for key, digest in PINS.items():
        item = json.loads(read_pinned(folder / key / "evidence.json", digest))
        check(item["key"] == key and item["publish"] is False and item["rows"], "scope")
        for r in item["rows"]:
            check(r["url"].startswith("https://") and r["value"] and r["period"]
                  and r["locator"] and len(r["sha256"]) == 64, "source")
        additional[key] = item
    return data, additional


def independent_pairs(paths, datasets, reviews):
    """Do not infer independent measurement from different publishers."""
    verified = []
    for a, b in combinations(paths, 2):
        x, y = datasets[a], datasets[b]
        if not x["owner"] or not y["owner"] or x["owner"] == y["owner"]:
            continue
        if x["family"] == y["family"]:
            continue
        review = reviews.get("|".join(sorted((a, b))))
        if (review and review.get("same_definition") is True and review.get("separate_samples") is True
                and review.get("independent_collection") is True and review.get("evidence")):
            verified.append([a, b])
    return verified


def experiment(questions, datasets, excluded, mode):
    check(mode in ("direct", "broad"), "scenario mode")
    check(set(excluded) <= (set(OWNERS) | set(datasets)), "unknown source")
    active, ids, lost, partial, confirmed, kept, reasons = set(), set(), [], [], [], {}, {}
    for q in questions:
        key = q["id"]
        check(key not in ids and q["routes"], "duplicate or empty question")
        ids.add(key)
        paths = []
        for route in q["routes"]:
            source = route["dataset"]
            d = datasets[source]
            if source in excluded or d["owner"] in excluded:
                reasons[key, source] = "direct"
            elif mode == "broad" and set(route["related"]).intersection(excluded):
                reasons[key, source] = "related"
            else:
                paths.append(source)
                active.add(source)
        kept[key] = paths
        if not paths:
            lost.append(key)
        elif len(paths) < len(q["routes"]):
            partial.append(key)
        if independent_pairs(paths, datasets, q.get("reviews", {})):
            confirmed.append(key)
    owners = {datasets[k]["owner"] for k in active}
    counts = dict(datasets=len(active), owners=len(owners - {None}), anonymous=int(None in owners),
                  families=len({datasets[k]["family"] for k in active}),
                  independent=len(confirmed), questions=len(ids)-len(lost))
    return dict(kept=kept, lost=lost, partial=partial, confirmed=confirmed, counts=counts,
                removed=[dict(question=q, dataset=d, reason=why) for (q, d), why in reasons.items()])


def point(value, period, url, locator, ref):
    return dict(value=value, period=period, url=url, locator=locator, reference=ref)


def questions(data, extra):
    old = data["comparison"]
    field = {p["key"]: p["study"] for p in data["studies"]}
    out = []

    def add(key, theme, title, base, note, dataset, rows, related=(), reason=""):
        out.append(dict(id=key, theme=theme, title=title, denominator=base, limits=note,
                        routes=[dict(dataset=dataset, rows=rows, related=list(related), reason=reason)]))
        return out[-1]

    def enterprise(key, theme, title, related, reason):
        info = extra[key]
        records = [point(r["value"], r["period"], r["url"], r["locator"],
                         f"org1:{key}:{PINS[key]}:{i}") for i, r in enumerate(info["rows"])]
        q = add(key, theme, title, info["denominator"], info["limits"], key, records, related, reason)
        q.update(method=info["method"], tools=info["tools"], enterprise=True)

    def metric(key, series):
        doc = data["editions"][key]
        r = max((r for r in doc["rows"] if r["series"] == series and r["coverage"] == "full"),
                key=lambda r: r["end"])
        return [point(r["value"]+"%", r["start"]+" ~ "+r["end"], doc["source"]["url"],
                      r["location"], r["citation"])]

    def study(key, group=0, win=-1, index=0):
        s = field[key]
        w = s["groups"][group]["windows"][win]
        r = w["rows"][index]
        return [point(r["value"]+r["unit"], s["period"], s["sources"][w["source"]]["url"],
                      r["locator"], r["citation"])]

    enterprise("service", "service", "NatWest · 상담원 개입이 필요 없었던 비율", (), "")
    support = old["support"]
    add("klarna", "service", "Klarna · AI가 처리한 채팅 비율", support["scope"], support["limits"],
        "klarna", [point(r["pct"]+"%", r["start"]+" ~ "+r["end"], r["url"], r["locator"], r["sha256"])
                   for r in support["rows"]], ("openai",), "Klarna가 측정한 OpenAI 기술 활용 사례")
    add("api", "service", "Claude 직접 API · 고객 지원 업무 비중",
        "Claude Code를 제외한 전 세계 직접 API 요청 표본",
        "기업의 전체 상담 중 AI가 처리한 비율로 바꿀 수 없습니다.", "api",
        metric("api-v1", "global-support"))
    add("chat", "service", "한국 Claude.ai · 고객 응대 비중", "비업무를 포함한 한국 사용 표본",
        "한국 ChatGPT 업무 메시지와 분모가 다릅니다.", "chat", metric("chat-v1", "kr-chat"))
    add("work", "service", "한국 ChatGPT · 업무 중 고객 응대 비중",
        "개인 요금제의 한국 업무 관련 메시지", "분기 수치를 월별로 나누지 않습니다.",
        "signals", metric("signals-v3", "kr-work"))
    add("taobao", "service", "타오바오 · 사람에게 인계한 비율",
        "실험 처리군 중 AI 적격 채팅 11,507건", "인계가 없더라도 해결 여부는 알 수 없습니다.",
        "taobao", study("taobao", win=0))
    add("qje", "service", "상담 보조 도구 도입 후 시간당 해결 건수 변화",
        "익명 소프트웨어 기업의 상담원·월 12,295건", "논문의 회귀 추정치입니다. 원 측정 기업명은 미공개입니다.",
        "qje", study("qje"), ("openai",), "논문에서 GPT-3 기반 도구라고 명시")
    enterprise("code", "code", "LINE야후 · AI 주도 코딩 월 20일 이상 또는 항상",
               ("anthropic", "openai", "github"), "별도 복수응답 문항에서 Claude Code·Codex·Copilot 언급")
    add("pr", "code", "개발 도구 6종 · 7일 미만 PR 병합률",
        "스타 100개 초과 GitHub 저장소의 도구 표지 PR", "도구를 뺀 비율로 다시 계산하지 않습니다.",
        "aid", study("dev", group=1), ("anthropic", "openai"), "Claude Code와 Codex를 포함하는 합계")
    dev = old["dev"]
    m = dev["months"][-1]
    check(study("dev", group=1, index=2)[0]["value"] == m["aid"]["pct"]+"%", "Copilot link")
    q = add("copilot", "code", "Copilot · 7일 미만 PR 병합률",
            "각 수집본에서 선별한 Copilot 작성 PR", "같은 GitHub에서 수집했습니다. 선별 규칙과 포착 범위가 다릅니다.",
            "aid", study("dev", group=1, index=2))
    q["routes"].append(dict(dataset="logs", related=[], reason="", rows=[
        point(m["logs"]["pct"]+"%", m["month"], dev["source"]["logs"]["url"],
              "AgentLogs · Copilot / 168h", dev["source"]["logs"]["commit"])]))
    q["reviews"] = {"aid|logs": dict(same_definition=False, separate_samples=False,
                                     overlap=dev["total"]["joint"]["d"], independent_collection=None,
                                     evidence="#compare/dev/pr/2026-02")}
    enterprise("adoption", "adoption", "BBVA · 직원의 업무용 AI 이용",
               ("openai",), "초기 ChatGPT Enterprise 사용자 조사 포함")
    enterprise("panasonic", "adoption", "Panasonic Connect · 월간 순이용자 비율",
               ("anthropic", "openai"), "사내 도구의 기술 공급사 목록에 Anthropic과 OpenAI 포함")
    add("census", "adoption", "미국 기업 · 업무에 AI 사용", "BTOS의 미국 고용주 기업",
        "사내 직원 사용률이나 다른 나라의 기업 조사와 직접 대조할 수 없습니다.",
        "census", metric("census-202625", "us-business"))
    korea = add("nia", "adoption", "한국 기업 · AI 기술 또는 서비스 이용",
                "전국 종사자 10인 이상 민간기업", field["kr"]["groups"][0]["note"], "nia", study("kr"))
    korea["references"] = [
        dict(title=label, status=status, url=old["kr"]["sources"][key]["url"])
        for key, label, status in (("kcti", "한국문화관광연구원", "같은 조사 재인용"),
                                   ("statfinder", "StatFinder", "KOSIS 인용 가공"),
                                   ("mods", "과기정통부 보고서", "동일 조사 검산"),
                                   ("kosis", "KOSIS", "원표 직접 확인 보류"))]
    korea["references"].append(dict(title="OECD", status="독립 표본 여부 미확인",
                                     url=old["oecd"]["source"]["url"]))
    add("personal", "usage", "한국 ChatGPT · 실용 조언 비중", "개인 요금제의 한국 전체 메시지",
        "업무 메시지와 같은 Signals에서 집계했습니다.", "signals", metric("signals-v3", "kr-practical"))
    add("router", "usage", "OpenRouter · 에이전트형 키의 토큰 비중",
        "중개 서비스의 월간 전체 토큰", "자율 실행률이나 사용자 비중은 알 수 없습니다.",
        "router", study("router"), ("anthropic", "openai"), "개발사별 토큰에 Anthropic과 OpenAI 포함")
    return out
def inventory(data, extra):
    sets = {key: dict(label=title, owner=owner, family=family)
            for key, (title, owner, family) in DATASETS.items()}
    qs = questions(data, extra)
    check({r["dataset"] for q in qs for r in q["routes"]} == set(sets), "inventory")
    cases = {}
    for drop in DROPS:
        blocked = {"anthropic", "openai"} if drop == "both" else set() if drop == "none" else {drop}
        for mode in ("direct", "broad"):
            cases[drop + "/" + mode] = experiment(qs, sets, blocked, mode)
    return dict(schema="agent-watch.origins.1", approved_for_release=False, baseline=SNAPSHOT,
                datasets=sets, owners=OWNERS, questions=qs, themes=THEMES, scenarios=DROPS,
                cases=cases, pins=PINS, evidence=extra)


def build(path, folder, output):
    data, extra = read_inputs(path, folder)
    origins = inventory(data, extra)
    if output == "map":
        return encode(origins)
    check(output == "reader", "private outputs only")
    return render(dict(data, schema="agent-watch.questions.5", origin=origins))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("--evidence", required=True, type=Path)
    parser.add_argument("--output", choices=("reader", "map"), required=True)
    args = parser.parse_args()
    try:
        output = build(args.snapshot, args.evidence, args.output)
    except (OSError, ValueError, KeyError, TypeError, IndexError) as exc:
        parser.error(str(exc))
    sys.stdout.buffer.write((output + "\n").encode())


if __name__ == "__main__":
    main()
