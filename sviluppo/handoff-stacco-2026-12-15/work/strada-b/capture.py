import json
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(headless=True)
 page=b.new_page()
 page.on('pageerror',lambda e: print(e))
 page.goto('http://127.0.0.1:8767/work/strada-b/tmp.html#stacco')
 page.wait_for_function('window.squat')
 page.evaluate('squat.vaiA(3.8)')
 dat=page.evaluate('exportBase()')
 Path('work/strada-b/base-export.json').write_text(json.dumps(dat))
 print(dat['bar'],dat['posts'],dat['L'])
 b.close()
