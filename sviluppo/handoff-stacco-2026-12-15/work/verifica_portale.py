import json
from pathlib import Path
from playwright.sync_api import sync_playwright

out = Path(__file__).parent / "portale"
out.mkdir(exist_ok=True)
report = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for width, height in [(1440, 900), (390, 844)]:
        page = browser.new_page(viewport={"width": width, "height": height})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda route: route.continue_() if route.request.url.startswith("http://127.0.0.1:8765/") else route.abort())
        page.goto("http://127.0.0.1:8765/", wait_until="networkidle")
        result = page.evaluate("""() => ({
            overflow: document.documentElement.scrollWidth > innerWidth,
            links: [...document.querySelectorAll('a.button')].map(a => ({text:a.textContent,url:a.getAttribute('href')})),
            title:document.title
        })""")
        result.update(width=width, height=height, errors=errors)
        assert not result["overflow"], result
        assert len(result["links"]) == 2, result
        assert not errors, errors
        page.screenshot(path=str(out / f"{width}.png"), full_page=True)
        report.append(result)
        page.close()
    browser.close()
(out / "report.json").write_text(json.dumps(report, indent=2))
print(json.dumps(report, indent=2))
