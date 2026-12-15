from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);q=b.new_page(viewport={'width':1440,'height':1000});q.on('pageerror',lambda e:print(e));q.on('console',lambda m:print(m.type,m.text) if m.type=='error' else None);q.goto('http://127.0.0.1:8765/strada-a/');q.wait_for_timeout(5000);print(q.locator('#status').inner_text());print(q.evaluate('stacco.stato().info'));print(q.evaluate('stacco.stato().traiettoria'));q.screenshot(path='/Users/lorenzo/Documents/Codex/2026-12-13/ele/outputs/strada-a/controlli/peek.png');b.close()
