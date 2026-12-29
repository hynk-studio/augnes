"""Optional offline Playwright checks for the complete December 2026 research view."""
import argparse
import json
from pathlib import Path

from playwright.sync_api import sync_playwright, expect


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url


def exercise(page, uri):
    page.goto(uri)
    expect(page.locator(".lead")).to_have_count(3)
    assert page.locator(".lead .number").all_text_contents() == ["24.7%", "28.6%", "16.64%"]
    data = json.loads(page.locator("#evidence").text_content())
    assert sum(len(d["rows"]) for d in data["editions"].values()) == 609
    fits(page)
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
    assert page.locator(".number").all_text_contents() == ["0.323%", "1.72%"]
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
                    expect(page.locator("main details details")).to_have_count(609)
                    page.locator("main > details > summary").first.click()
                    page.locator("main details details summary").first.click()
                    fits(page)
                assert not errors, errors
                page.close()
                print(width, "interactive" if scripts else "static", "PASS", flush=True)
        browser.close()


if __name__ == "__main__":
    main()
