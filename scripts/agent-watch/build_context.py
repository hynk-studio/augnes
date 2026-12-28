"""Join the pinned private reader and the read-only News Watch archive locally."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
from tempfile import TemporaryDirectory

import build_reader
import news_reader
from model import check, encode
import relations

ARCHIVE = news_reader.WEB / "news-watch-ai-history.json"
ARCHIVE_PIN = "5d8f9fbba39d1d32189160e14c6155624447d458514357cc85ded3e93bc023dd"
READER_PIN = "8d296ea0cfea7b68faf0d6d97b9fbdf2db6b9d95641488f0de3a7679e39bd689"
FILES = dict(reader="Augnes-Agent-Watch-23.html", news="Augnes-News-Watch-23.html",
             observation="Augnes-Observation-23.html")


def pinned(path, expected):
    data = path.read_bytes()
    check(sha256(data).hexdigest() == expected, "unrecognized input: " + path.name)
    return data.decode("utf-8")


def replace(html, old, new):
    check(html.count(old) == 1, "unexpected local reader template")
    return html.replace(old, new)


def build(source, review, expected, destination):
    # Only this reviewed combination of templates is supported. The decision
    # about a relation is separate from trust in the underlying input files.
    graph = json.loads(pinned(ARCHIVE, ARCHIVE_PIN))
    reader = pinned(source / build_reader.OUTPUT, READER_PIN)
    companion = build_reader.NAME
    article = pinned(source / (companion + ".html"), build_reader.PINS[".html"])
    data = pinned(source / (companion + ".json"), build_reader.PINS[".json"])
    record = json.loads(data)
    decision = relations.resolve(record, graph, review, expected)
    link = decision["link"]
    counts = relations.evidence(record, [link])
    edition = "aw23-" + (link["id"] if link else record["record_sha256"])
    config = dict(link=link, edition=edition, files=FILES, topic=record["sample"]["topic_id"],
                  added=counts["independent_confirmations_added"])
    payload = encode(config).replace("<", "\\u003c")
    asset = build_reader.asset
    style = asset("method-context.css")
    bridge = asset("method-context.js") + "\nconst pair = methodContext(" + payload + ");\n"
    standalone = asset("view-links.cjs") + "\n" + bridge

    reader = replace(reader, "</style></head>", style + "</style></head>")
    reader = replace(reader, "const edition = 'aw22-" + build_reader.PINS["-v3.html"][:16] + "';",
                     "const edition = '" + edition + "';\n" + bridge)
    reader = replace(reader, "if (apiDialog.open &&",
                     "if (apiDialog.open) pair.reader(selection());\n  if (apiDialog.open &&")
    reader = replace(reader, 'href="' + companion + '.html"', 'href="' + FILES["observation"] + '"')
    article = replace(article, "</style>", style + "</style>")
    article = replace(article, '<p class="aw-fine">', '<div id="aw-method"></div><p class="aw-fine">')
    article = replace(article, "<script></script>", "<script>" + standalone + "pair.observation();</script>")
    news = news_reader.render(graph, standalone + "window.attachWatchRelation = pair.news;", style)

    if destination.exists() or destination.is_symlink():
        raise FileExistsError(destination)
    with TemporaryDirectory(dir=destination.parent) as temp:
        stage = Path(temp) / "preview"
        stage.mkdir(mode=0o700)
        for key, text in (("reader", reader), ("observation", article), ("news", news)):
            (stage / FILES[key]).write_bytes(text.encode("utf-8"))
        (stage / (companion + ".json")).write_bytes(data.encode("utf-8"))
        stage.rename(destination)
    return dict(disposition=decision["recheck"], evidence=counts)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("review", type=Path)
    parser.add_argument("expected", help="host's separately reviewed digest")
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    print(encode(build(args.source, json.loads(args.review.read_bytes()), args.expected, args.destination)))
