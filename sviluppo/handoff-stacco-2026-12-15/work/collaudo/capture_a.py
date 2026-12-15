import json,pathlib,math
from playwright.sync_api import sync_playwright
out=pathlib.Path('outputs/collaudo/strada-a/ciclo');out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True);p=b.new_page(viewport={'width':1440,'height':1000})
 p.goto('http://127.0.0.1:8765/strada-a/',wait_until='networkidle');p.wait_for_timeout(500)
 samples=p.evaluate('stacco.campioni()');(out/'all-481-poses.json').write_text(json.dumps(samples))
 times=[round(i*.3,1) for i in range(27)]+[8]
 renders=[]
 for view,label in [('Laterale','laterale'),('3/4','trequarti')]:
  p.get_by_role('button',name=view,exact=True).click()
  for t in times:
   p.evaluate('(t)=>stacco.vaiA(t)',t);p.wait_for_timeout(65)
   pose=p.evaluate('({tempo:stacco.stato().tempo,punti:stacco.punti(),matrici:stacco.matrici(),misure:stacco.misure()})')
   renders.append({'view':label,'t':t,**pose})
   p.screenshot(path=str(out/f'{label}-{t:.1f}.png'))
 (out/'rendered.json').write_text(json.dumps(renders))
 styles=[]
 for h in [0,150,300,450,600.296]:
  for s in [0,.25,.5,.75,1]:
   p.locator('#heightNum').fill(str(h));p.locator('#heightNum').dispatch_event('change');p.wait_for_timeout(75)
   p.locator('#style').fill(str(s));p.locator('#style').dispatch_event('input');p.wait_for_timeout(75)
   styles.append({'requestedHeight':h,'requestedStyle':s,'state':p.evaluate('stacco.stato()')})
 (out/'styles.json').write_text(json.dumps(styles))
 b.close()
print('captured',len(renders),'images')
