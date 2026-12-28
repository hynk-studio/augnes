"""Build the private, offline multi-source reader from the reviewed stage 21 package."""
import argparse
from hashlib import sha256
from pathlib import Path
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
NAME = "Augnes-Agent-Watch-21"
OUTPUT = "Augnes-Agent-Watch-22.html"
# The three private input files are one fixed issue. Keep the bodies outside Git.
PINS = {
    "-v3.html": "5942763a1b703ad2878bcd9c8e5ec743e92846f843af105d9776938e761c9dbb",
    ".html": "9c6cb85e1fa9a9ea69f7933330bf580a118f5919b04d37601b1403585bf125ef",
    ".json": "d1e5a9d05befddfcf09f62808ca94eb36c4ad009780df395e2dfb912426be6b9",
}


def asset(name):
    return (HERE / name).read_text(encoding="utf-8")


def enhance(html):
    """Wire the two scoped renderers in this pinned template to the selection controls."""
    def replace(marker, replacement):
        nonlocal html
        if html.count(marker) != 1:
            raise ValueError("unexpected overview template")
        html = html.replace(marker, replacement)

    replace("</style></head>", asset("api-tables.css") + asset("reader-navigation.css") + "</style></head>")
    replace('<div id="v-intro">', '''<section id="v-invalid" tabindex="-1" role="alert" hidden>
<p lang="ko">이 판본에서 선택 조건을 확인할 수 없습니다. 원래 파일과 링크를 확인하세요.</p>
<p lang="en">These settings are unavailable in this edition. Check the file and the link.</p>
<a href="#home">한눈에 돌아가기 · Back to overview</a></section>
<div id="v-intro">''')
    replace("window.v2={snap,", asset("api-tables.js") + asset("api-selection.js") +
            "window.v2={snap,selection:apiSelection,applySelection:applyApiSelection,reopen:reopenApiPanel,")
    replace("$('tip').hidden=true;draw();",
            "$('tip').hidden=true;draw();enhanceApi();document.dispatchEvent(new Event('aw-api'));")
    replace('''tabindex="0" role="button" aria-label="'+info(t)+'"''',
            '''tabindex="0" role="button" aria-label="'+tr('차트 · ','Chart · ')+info(t)+'"''')
    replace("if(!$('dialog').open)$('dialog').showModal();",
            """$('dialog').dataset.detail=typeof which==='number'?all[which].topic:which;
 if(!$('dialog').open)$('dialog').showModal();
 document.dispatchEvent(new Event('aw-api'));""")
    replace("hover(null);txt('kind',period());", "delete $('dialog').dataset.detail;hover(null);txt('kind',period());")

    # Preview a point without letting a hover overwrite the committed selection.
    replace(" function cursor(i){", " function cursor(i,preview=false){")
    replace("if(compact){\n     tip.hidden=false;", "if(compact||preview){\n     tip.hidden=false;")
    replace("    picks[g.id]=i;", "    tip.hidden=true;picks[g.id]=i;")
    replace("if(e.pointerType==='mouse')cursor(idx(e))", "if(e.pointerType==='mouse')cursor(idx(e),true)")
    replace("if(compact){tip.hidden=true;wand.innerHTML=''}",
            "if(compact){tip.hidden=true;wand.innerHTML=''}else cursor(picks[g.id])")
    replace("   wand.innerHTML=line(", """   if(g.id==='money'&&!compact)msg=tr('수집 ','Collected ')+msg+' · '+moneyDate(msg);
   wand.innerHTML=line(""")
    replace("tr('12.26 UTC 하루분 · 12.27 수집','Dec 26 UTC · Collected Dec 27')+'</small>','Agent Economy",
            "moneyDate(g.labels.at(-1))+tr(' 하루분 · 수집 ',' · Collected ')+g.labels.at(-1)+'</small>','Agent Economy")
    replace("tr('수집 기준','Collection rule')", "tr('관측일 또는 집계 기준','Observed day or cutoff')")
    replace("l<'2026-11-21'?tr('변경 전','Earlier'):l==='2026-11-21'?tr('전환일','Transition'):tr('직전 UTC 일','Prior UTC day')",
            "moneyDate(l)")
    replace("'2025 Q2','Q3','2026 Q2','Q3','Δ 2025','Δ 2026','ΔΔ'",
            "'2025 Q2 (%)','2025 Q3 (%)','2026 Q2 (%)','2026 Q3 (%)','Δ 2025 ('+pp().trim()+')',"
            "'Δ 2026 ('+pp().trim()+')','Δ 2026 − Δ 2025 ('+pp().trim()+')'")
    replace("$('sources').showModal();$('sources').scrollTop=anchor?$('entry-'+anchor).offsetTop-70:0;",
            "sourceFocus(anchor);")
    replace("document.title=(home?", "decorate();document.title=(home?")
    start = html.index("function goto(id,mode){")
    end = html.index("})();</script></body></html>", start)
    edition = "aw22-" + PINS["-v3.html"][:16]
    return (html[:start] + f"const edition = '{edition}';\n" + asset("view-links.cjs")
            + asset("reader-navigation.js") + html[end:])


def build(source, destination):
    inputs = {}
    for suffix, pin in PINS.items():
        raw = (source / (NAME + suffix)).read_bytes()
        if sha256(raw).hexdigest() != pin:
            raise ValueError("unrecognized reader input: " + NAME + suffix)
        inputs[suffix] = raw
    result = enhance(inputs["-v3.html"].decode("utf-8"))
    if destination.exists() or destination.is_symlink():
        raise FileExistsError(destination)
    with TemporaryDirectory(dir=destination.parent) as tmp:
        stage = Path(tmp) / "reader"
        stage.mkdir(mode=0o700)
        (stage / OUTPUT).write_bytes(result.encode("utf-8"))
        for suffix in (".html", ".json"):
            (stage / (NAME + suffix)).write_bytes(inputs[suffix])
        stage.rename(destination)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    build(args.source, args.destination)
