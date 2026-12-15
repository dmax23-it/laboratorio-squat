import json,pathlib,random,math
from playwright.sync_api import sync_playwright
out=pathlib.Path('outputs/collaudo/strada-a'); out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True); p=b.new_page(viewport={'width':1440,'height':1000})
 p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(('http://127.0.0.1:8765/','blob:','data:')) else r.abort())
 p.goto('http://127.0.0.1:8765/strada-a/',wait_until='networkidle');p.wait_for_timeout(800)
 data=p.evaluate('''() => ({stato:stacco.stato(),misure:stacco.misure(),punti:stacco.punti(),matrici:stacco.matrici(),sample:stacco.campioni()?.[0]})''')
 (out/'probe.json').write_text(json.dumps(data,indent=2)); print(json.dumps(data)[:16000])
 b.close()
