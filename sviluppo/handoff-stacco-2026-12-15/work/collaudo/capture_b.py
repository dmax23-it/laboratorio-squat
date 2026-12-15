import json,pathlib,math
from playwright.sync_api import sync_playwright
out=pathlib.Path('outputs/collaudo/strada-b/ciclo');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True);p=b.new_page(viewport={'width':1440,'height':1000})
 p.goto('http://127.0.0.1:8765/strada-b/',wait_until='networkidle');p.wait_for_timeout(500)
 print(p.evaluate('stacco.prepara()'),flush=True); samples=p.evaluate('stacco.campioni()');(out/'all-481-poses.json').write_text(json.dumps(samples))
 times=[round(i*.3,1) for i in range(27)]+[8]
 renders=[]
 for view,label in [('Laterale','laterale'),('3/4','trequarti')]:
  p.get_by_role('button',name=view,exact=True).click()
  for t in times:
   p.evaluate('(t)=>stacco.vaiA(t)',t);p.wait_for_timeout(65)
   pose=p.evaluate('({tempo:stacco.stato().tempo,geometria:stacco.geometria(),misure:stacco.misure()})')
   renders.append({'view':label,'t':t,**pose})
   p.screenshot(path=str(out/f'{label}-{t:.1f}.png'))
 (out/'rendered.json').write_text(json.dumps(renders))
 b.close()
print('captured',len(renders),'images')
