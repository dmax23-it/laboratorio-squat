import json,time
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path('/Users/lorenzo/Documents/Codex/2026-12-13/ele/outputs/strada-a');(out/'controlli').mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);page=b.new_page(viewport={'width':1440,'height':1000});errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.goto('http://127.0.0.1:8765/strada-a/');page.wait_for_function('window.stacco?.stato().traiettoria',timeout=120000);print(page.evaluate('stacco.stato()').keys());print(page.evaluate('stacco.stato().traiettoria'))
 for view in ['trequarti','laterale','frontale']:
  page.evaluate(f"stacco.vista('{view}')");page.wait_for_timeout(500)
  for h in [0,250,450,'lock']:
   page.evaluate(f"stacco.risolvi({'stacco.stato().info.lock' if h=='lock' else h})");page.wait_for_timeout(500);page.screenshot(path=str(out/'controlli'/f'{view}-{h}.png'))
 report=page.evaluate('''async()=>{let tests=[];for(let h of[0,100,300])for(let s of[0,.5,1]){let p=await stacco.risolvi(h,s);tests.push({h,s,valida:p.valida,misure:p.misure,punti:p.punti});}return{tests,traiettoria:stacco.stato().traiettoria,stato:stacco.stato()}}''');report['errors']=errors;(out/'controlli'/'test-browser.json').write_text(json.dumps(report,indent=2));print('errors',errors);b.close()
