import json
from pathlib import Path
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
 b=p.chromium.launch(headless=True); page=b.new_page(viewport={'width':1400,'height':1000});errors=[];page.on('pageerror',lambda e: errors.append(str(e)));page.goto('http://127.0.0.1:8767/outputs/strada-b/');page.wait_for_function('window.stacco?.stato().pronto',timeout=90000)
 for h in [0,300,590.7293434413275]:
  print('pose',h,page.evaluate('(h)=>stacco.risolvi(h,.5)',h));page.screenshot(path=f'work/strada-b/pose-{round(h)}.png')
 print('errors',errors);print('geometry',page.evaluate('stacco.geometria().residui'));b.close()
