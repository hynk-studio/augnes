"""Optional offline Playwright checks for the complete December 2026 research view."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url


def exercise_review(page, data):
    check = data["review"]
    assert not check["approved_for_release"] and not any(s["publish"] for s in check["sources"])
    page.locator(".verifystrip").click()
    expect(page.locator(".auditcounts b").first).to_have_text("70 / 266")
    expect(page.locator(".timecheck .verdict").first).to_have_text("역전")
    page.locator(".timecheck > summary").first.click()
    expect(page.locator(".timecheck[open] code").filter(has_text="aw1:")).to_have_count(3)
    pick = page.locator("#check-time")
    pick.select_option(value="#review/time/signals-v3/kr-work")
    expect(pick).to_be_focused()
    expect(page.locator(".timecheck").first).to_contain_text("0.041%p")
    fits(page)
    page.locator('nav [href="#review"]').click()
    expect(page.locator(".remaining strong")).to_have_text("8")
    if page.locator("#check-depend").is_visible():
        page.locator("#check-depend").select_option(value="#review/depend/router")
    else:
        page.locator('.losslist a[href$="/router"]').click()
    expect(page.locator(".remaining strong")).to_have_text("9")
    expect(page.locator(".splitbar+div")).to_contain_text("778건")
    page.locator('a[href="#review/sample"]').click()
    page.locator(".monthbars a").first.click()
    expect(page.locator(".stress")).to_have_count(15)
    page.locator(".stress > summary").first.click()
    page.locator(".copy").first.click()
    assert page.evaluate("window.copied || String(getSelection())") == "stress1:" + check["sensitivity_digest"] + ":0:0"
    fits(page)
    page.locator('a[href="#review/edition"]').click()
    expect(page.locator(".reviewlink")).to_have_count(18)
    page.locator(".subject > summary").first.click()
    page.locator(".reviewlink").first.click()
    expect(page.locator(".edition code").filter(has_text="aw1:")).to_have_count(4)
    page.locator('nav [href="#review"]').click()
    page.locator('a[href="#review/units"]').click()
    expect(page.locator(".metricchange")).to_have_count(11)
    expect(page.locator(".metricchange .flip")).to_have_count(5)
    fits(page)
    page.locator('a[href="#review/scope"]').click()
    expect(page.locator(".scopeitem")).to_have_count(8)
    page.locator(".scopeitem summary").last.click()
    fits(page)
    page.locator(".back").click()
    expect(page.locator(".tile")).to_have_count(5)


def exercise_fields(page, entries):
    expect(page.locator(".tile")).to_have_count(len(entries))
    page.locator(".tile.dev").click()
    select = page.locator("#field-window")
    page.locator('[data-jump="-1"]').click()
    expect(select).to_be_focused()
    assert select.evaluate("s=>s.selectedIndex") == 6
    select.select_option(index=0)
    expect(page.locator('[data-jump="-1"]')).to_be_disabled()
    expect(select).to_be_focused()
    expect(page.locator("#notice")).to_have_text(select.locator("option:checked").text_content())
    page.locator(".measures .tabs a").nth(1).click()
    expect(select.locator("option")).to_have_count(9)
    page.locator(".fieldrow summary").first.click()
    ref = page.locator(".fieldref code").first.text_content()
    page.locator(".copy").first.click()
    assert page.evaluate("window.copied || String(getSelection())") == ref
    fits(page)
    checked = 0
    for entry in entries:
        for i, group in enumerate(entry["study"]["groups"]):
            for j, window in enumerate(group["windows"]):
                page.evaluate("h => {location.hash = h}", f"field/{entry['key']}/{i}/{j}")
                rows = window["rows"]
                page.wait_for_function("s => document.querySelector('.fieldref code')?.textContent === s",
                                       arg=rows[0]["citation"], timeout=3000)
                assert page.locator(".fieldref code").all_text_contents() == [r["citation"] for r in rows]
                assert page.locator(".rowhead strong").all_text_contents() == [
                    r["value"].replace("-", "−") + r["unit"] for r in rows]
                fits(page)
                checked += len(rows)
    assert checked == 403
    page.locator('nav [href="#sources"]').click()
    expect(page.locator(".filters input")).to_have_count(8)
    page.locator("input[value=anthropic]").uncheck()
    page.locator("#apply").click()
    expect(page.locator(".lead")).to_have_count(2)
    expect(page.locator(".tile")).to_have_count(5)
    expect(page.locator(".supportline")).to_have_count(1)
    page.locator('nav [href="#sources"]').click()
    page.locator(".fieldsrc summary").first.click()
    fits(page)
    for entry in entries:
        page.locator(f'input[value="{entry["key"]}"]').uncheck()
    page.locator("#apply").click()
    expect(page.locator(".tile")).to_have_count(0)
    page.locator('nav [href="#sources"]').click()
    page.locator("#reset").click()
    expect(page.locator(".tile")).to_have_count(5)
    fits(page)


def exercise(page, uri):
    page.goto(uri)
    if page.locator('nav [href="#origin"]').count():
        expect(page.locator(".og-question")).not_to_have_count(0)
        page.locator('nav [href="#compare"]').click()
    if page.locator('nav [href="#compare"]').count():
        expect(page.locator(".cx-pair")).to_have_count(2)
        page.locator('nav [href="#home"]').click()
    expect(page.locator(".lead")).to_have_count(3)
    assert page.locator(".lead .number").all_text_contents() == ["24.7%", "28.6%", "16.64%"]
    data = json.loads(page.locator("#evidence").text_content())
    assert sum(len(d["rows"]) for d in data["editions"].values()) == 609
    fits(page)
    if "review" in data:
        exercise_review(page, data)
    if "studies" in data:
        exercise_fields(page, data["studies"])
    page.locator(".lead.business").click()
    expect(page.locator(".rank")).to_have_count(2)
    page.locator(".rank").last.click()
    expect(page.locator(".number")).to_have_text("27.8%")
    expect(page.locator(".focus")).to_contain_text("0.30%p")
    page.locator(".picker button").first.click()
    expect(page.locator(".number")).to_have_text("27.9%")
    fits(page)
    page.locator(".back").click()
    page.locator(".lead.personal").click()
    expect(page.locator(".rank")).to_have_count(7)
    page.locator(".rank").nth(1).click()
    expect(page.locator(".number")).to_have_text("21.6%")
    page.locator(".picker select").select_option("2026-02-01")
    expect(page.locator(".picker select")).to_be_focused()
    expect(page.locator(".focus h2")).to_have_text("글쓰기")
    page.locator(".focus details").last.locator("summary").click()
    page.locator(".timeline").last.click()
    expect(page.locator(".picker button").first).to_be_disabled()
    fits(page)
    page.locator(".back").click()
    page.locator(".lead.api").click()
    expect(page.locator(".rank")).to_have_count(20)
    page.locator(".rank").filter(has_text="고객 지원").click()
    expect(page.locator(".number")).to_have_text("7.38%")
    page.locator(".picker select").select_option("2026-08-01")
    expect(page.locator(".facts .held")).to_have_count(1)
    expect(page.locator(".facts .change")).to_have_count(0)
    fits(page)
    page.locator('nav [href="#support"]').click()
    expect(page.locator(".number")).to_have_text(["0.323%", "1.72%"])
    expect(page.locator(".chat .facts")).to_contain_text("비교 보류")
    page.locator(".work .picker button").first.click()
    expect(page.locator(".work .number")).to_have_text("0.375%")
    page.locator(".chat select").select_option("2026-07-01")
    expect(page.locator(".chat .number")).to_have_text("2.24%")
    expect(page.locator(".work .number")).to_have_text("0.375%")
    fits(page)
    page.locator('nav [href="#revision"]').click()
    expect(page.locator("#revision-choice option")).to_have_count(18)
    assert page.locator(".pair .number").all_text_contents() == ["32.5%", "32.2%", "32.7%", "33.3%"]
    page.locator(".evidence > summary").first.click()
    ref = page.locator(".evidence code").first.inner_text()
    key = data["revisions"][0]["prior"]
    item, = [p for p in data["editions"][key]["rows"]
             if p["series"] == "kr-practical" and p["start"] == "2026-02-01"]
    assert item["citation"] == ref
    page.locator(".copy").first.click()
    assert page.evaluate("window.copied || String(getSelection())") == ref
    fits(page)
    page.locator('.tabs [href$="/all"]').click()
    expect(page.locator("#revision-choice option")).to_have_count(168)
    for k, n in [("api-v1", 40), ("chat-v1", 2)]:
        page.locator(f'.tabs [href="#revision/{k}"]').click()
        expect(page.locator("#revision-choice option")).to_have_count(n)
        page.locator("#revision-choice").select_option(index=n-1)
        expect(page.locator("#revision-choice")).to_be_focused()
        fits(page)
    for mask in range(8):
        page.locator('nav [href="#sources"]').click()
        expect(page.locator(".source")).to_have_count(3)
        for i in range(3):
            page.locator(".filters input").nth(i).set_checked(bool(mask & (1 << i)))
        fits(page)
        page.locator("#apply").click()
        expect(page.locator(".lead")).to_have_count(mask.bit_count())
        expect(page.locator(".supportline")).to_have_count((mask & 6).bit_count())
        expect(page.locator(".low.revision")).to_have_count(int(bool(mask & 6)))
        fits(page)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("file", type=Path)
    parser.add_argument("--chromium")
    args = parser.parse_args()
    uri = args.file.resolve().as_uri()
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=args.chromium, args=["--disable-background-networking"])
        for width in (320, 390, 768, 1366):
            for scripts in (True, False):
                page = browser.new_page(viewport={"width": width, "height": 844},
                                        java_script_enabled=scripts, offline=True, locale="ko-KR")
                errors = []
                page.on("pageerror", lambda exc: errors.append(str(exc)))
                page.on("request", lambda req: errors.append(req.url) if req.url.startswith("http") else None)
                if scripts:
                    # Keep the host clipboard untouched and exercise the manual fallback as well.
                    clipboard = "{writeText: async text => {window.copied=text}}" if width > 390 else "undefined"
                    page.add_init_script("Object.defineProperty(navigator,'clipboard',{value:" + clipboard + "})")
                    exercise(page, uri)
                else:
                    page.goto(uri)
                    expect(page.locator("main article")).to_have_count(5)
                    refs = page.locator("main details details code").all_text_contents()
                    assert len([r for r in refs if r.startswith("aw1")]) == 609
                    expected = 403 if page.locator('nav [href="#field"]').count() else 0
                    assert len([r for r in refs if r.startswith("field1:")]) == expected
                    if page.locator('nav [href="#review"]').count():
                        expect(page.locator('main code').filter(has_text="stress1:")).to_have_count(120)
                    page.locator("main > details:has(details) > summary").first.click()
                    page.locator("main details details summary").first.click()
                    fits(page)
                assert not errors, errors
                page.close()
                print(width, "interactive" if scripts else "static", "PASS", flush=True)
        browser.close()


if __name__ == "__main__":
    main()
