"""Private, offline index of independent reviewed measurements and World visits.

Inputs are local artifacts whose approval, provenance and hashes the operator
reviews separately. A source must be explicitly enabled in a trusted manifest.
No discovery on disk, HTTP serving, permission changes or live status checks.
"""
import argparse
import hashlib
import json
from pathlib import Path
import re

from watch_world import project
from world_reader import encode, require

SCHEMA = "augnes.agent-watch.private-index.v1"
SOURCES = ("census", "api", "models", "world")
GAPS = {"census": {"sample", "wording"}, "api": {"method", "coverage"}, "models": set()}


def sha(data):
    return hashlib.sha256(data).hexdigest()


def fingerprint(data):
    return sha((SCHEMA + "\n" + encode(data)).encode())


def fields(obj, skip):
    return {k: v for k, v in obj.items() if k != skip}


def point_hash(source, context, key, question, point):
    # A previously issued reference survives closure of an unrelated channel.
    return fingerprint([source, fields(context, "series"), key, fields(question, "points"),
                        fields(point, "ref")])


def validate_pair(source, question, point):
    values = point["values"]
    require(len(values) == 2 and point["from"] < point["period"], "invalid pair")
    for value in values:
        require(value is None or type(value) in (int, float) and 0 <= value <= 100, "invalid share")
    if point["reason"] is not None:
        require(point["reason"] in GAPS[source] and point["change_pp"] is None and
                not {"ref", "citation", "check", "edition", "sample", "origin"}.intersection(point),
                "held comparison has a reading")
        return
    edition = point["edition"]
    require(re.fullmatch("[a-f0-9]{64}", edition), "unknown edition")
    slug = {"census": "business-ai", "models": "models"}.get(source)
    suffix = ".json"
    if source == "api":
        slug = question["slug"]
        require(re.fullmatch("[a-z-]+", slug) and question["basis"] in ("topics", "sample"),
                "unknown denominator")
        if question["basis"] == "topics":
            suffix = "/topics.json"
    for field, route in (("citation", "v"), ("check", "check")):
        require(point[field] == f"/agent-watch/{slug}/{route}/{edition}{suffix}", "edition mismatch")
    require(None not in values and type(point["change_pp"]) in (int, float), "missing comparison")


def channel(source, obj):
    if source == "world":
        obs = dict(scope="invited_simulation", unit="one conversation offered one question per issue",
                   selection="questions opened at least once in the World series",
                   limitations="paired copies can share evidence; invitation does not establish spontaneous return",
                   series=project(obj))
        for q in obs["series"].values():
            for p in q["points"]:
                p["period"] = str(p["issue"])
    else:
        obs = obj
    require(obs["series"], "no series")
    seen = set()
    for key, q in obs["series"].items():
        require(re.fullmatch("[A-Za-z0-9_-]+", key) and q["points"] and q["ko"] and q["en"], "bad key")
        if source == "api":
            require(key == q["slug"] + "-" + q["basis"], "key mismatch")
        for p in q["points"]:
            token = p["period"]
            require(re.fullmatch("[0-9Q-]+", token) and (key, token) not in seen, "bad period")
            seen.add((key, token))
            if source != "world":
                validate_pair(source, q, p)
            if p.get("reason"):
                continue
            p["ref"] = f"aw19:{source}:{key}:{token}:" + point_hash(source, obs, key, q, p)
    if source == "api":
        for q in obs["series"].values():
            other = "sample" if q["basis"] == "topics" else "topics"
            peer = obs["series"][q["slug"] + "-" + other]
            def intervals(s):
                return [(p["from"], p["period"], p["reason"], p.get("edition")) for p in s["points"]]
            require(intervals(q) == intervals(peer), "inconsistent comparison windows")
    return obs


def build(manifest, read):
    """Never call the input reader on withheld, withdrawn or missing grants."""
    require(manifest.get("visibility") == "private", "expected a private review")
    channels = {}
    for name in SOURCES:
        spec = manifest["sources"].get(name, {})
        state = spec.get("state") if isinstance(spec, dict) else None
        if state != "include":
            channels[name] = {"state": state if state in ("hold", "withdrawn") else "unavailable"}
            continue
        try:
            require(re.fullmatch("[a-f0-9]{64}", spec["sha256"]), "missing digest")
            raw = read(name)
            require(sha(raw) == spec["sha256"], "unreviewed input")
            obs = channel(name, json.loads(raw))
            encode(obs)
            channels[name] = dict(state="included", observation=obs)
        except (ValueError, OSError, LookupError, AttributeError, TypeError, RecursionError, OverflowError):
            # No raw error, private paths or stale edition in a failed channel.
            channels[name] = {"state": "unavailable"}
    body = dict(schema=SCHEMA, visibility="private", corrections="offline_unchecked",
                channels=channels)
    return dict(body, edition=fingerprint(body))


def resolve(doc, ref):
    require(doc.get("schema") == SCHEMA and doc.get("visibility") == "private"
            and doc.get("edition") == fingerprint(fields(doc, "edition")), "wrong edition")
    parts = ref.split(":")
    require(len(parts) == 5 and parts[0] == "aw19" and parts[1] in SOURCES, "bad reference")
    _, source, key, period, pin = parts
    ch = doc["channels"][source]
    require(ch["state"] == "included", ch["state"])
    obs = ch["observation"]
    q = obs["series"].get(key)
    require(q, "unknown question")
    p = next((x for x in q["points"] if x["period"] == period), None)
    require(p and not p.get("reason") and p.get("ref") == ref
            and point_hash(source, obs, key, q, p) == pin, "reference unavailable")
    return dict(schema=SCHEMA, visibility="private", corrections=doc["corrections"],
                edition=doc["edition"], source=source, context=fields(obs, "series"),
                key=key, question=fields(q, "points"), point=p)


def render(doc, lang="en"):
    require(lang in ("en", "ko") and doc["visibility"] == "private", "private only")
    root = Path(__file__).parent
    def asset(name):
        return (root / name).read_text(encoding="utf-8")
    return (asset("watch.html").replace("@@lang@@", lang)
            .replace("@@style@@", asset("watch.css")).replace("@@sky@@", asset("watch_sky.svg"))
            .replace("@@script@@", asset("watch.js"))
            .replace("@@doc@@", encode(doc).replace("<", "\\u003c")))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest", type=Path)
    parser.add_argument("destination", type=Path)
    parser.add_argument("--lang", choices=("en", "ko"), default="en")
    args = parser.parse_args()
    result = build(json.loads(args.manifest.read_bytes()),
                   lambda name: args.manifest.with_name(name + ".json").read_bytes())
    page = render(result, args.lang)
    args.destination.mkdir(mode=0o700, parents=True, exist_ok=False)
    (args.destination / "index.html").write_text(page, encoding="utf-8")
    (args.destination / "watch.json").write_text(encode(result), encoding="utf-8")
    for name, item in result["channels"].items():
        print(name, item["state"])
