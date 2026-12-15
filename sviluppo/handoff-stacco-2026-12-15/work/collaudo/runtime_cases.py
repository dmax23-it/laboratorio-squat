import json,pathlib,random,sys
from playwright.sync_api import sync_playwright
route=sys.argv[1];isA=route=='strada-a';out=pathlib.Path('outputs/collaudo')/route/'extra';out.mkdir(parents=True,exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(headless=True);p=b.new_page(viewport={'width':1200,'height':900});events=[]
 p.on('pageerror',lambda e:events.append(str(e)))
 p.add_init_script("window.workerMessages=[];const old=Worker.prototype.postMessage;Worker.prototype.postMessage=function(m,...a){window.workerMessages.push({t:performance.now(),cmd:m.cmd});return old.call(this,m,...a)}")
 p.goto(f'http://127.0.0.1:8765/{route}/',wait_until='networkidle');p.wait_for_function('window.stacco && stacco.stato().pronto')
 initial=p.evaluate('stacco.stato()');defaultConfig=initial['config'];result={'route':route,'initialConfig':defaultConfig}
 def state():return p.evaluate('stacco.stato()')
 def geom():return p.evaluate('({punti:stacco.punti(),matrici:stacco.matrici()})' if isA else 'stacco.geometria()')
 def save(): (out/'results.json').write_text(json.dumps(result,indent=2))
 # Playback, random temporal order, altered script, cancellation and edit race.
 p.evaluate('stacco.prepara()');p.evaluate('workerMessages=[]');p.locator('#play').click();p.wait_for_timeout(250);p.locator('#play').click();t1=state()['tempo'];p.wait_for_timeout(120);t2=state()['tempo'];result['playPause']={'time1':t1,'time2':t2,'workerMessages':p.evaluate('workerMessages')}
 times=[0,1.2,2.4,3.6,4.2,5.7,7.8,8];seen={}
 for t in times:p.evaluate('(t)=>stacco.vaiA(t)',t);seen[t]=geom()
 reverse=[]
 for t in [8,2.4,0,7.8,3.6,1.2,5.7,4.2]:p.evaluate('(t)=>stacco.vaiA(t)',t);reverse.append(geom()==seen[t])
 result['scrubExact']=all(reverse);p.locator('#reset').click();result['resetTime']=state()['tempo'];save()
 # Static style cross section via API, separately from previously tested UI.
 styles=[];maxH=initial['info']['lock'] if isA else initial['max']
 for h in [0,150,300,450,maxH]:
  for s in [0,.5,1]:
   pose=p.evaluate('async ([h,s])=>await stacco.risolvi(h,s)',[h,s]);styles.append({'h':h,'s':s,'pose':pose})
   if h in [0,300] and s in [0,1]:p.screenshot(path=str(out/f'style-h{h}-s{s}.png'))
 result['styles']=styles;save()
 invalid=[]
 for h in [-10,10000]:
  before=geom();r=p.evaluate('async(h)=>await stacco.risolvi(h,.5)',h);invalid.append({'h':h,'response':r,'preserved':before==geom(),'text':p.locator('body').inner_text()})
 result['invalidHeights']=invalid;save()
 # User script with hold, asymmetric timing, style variation.
 script=f'0 | 0 | 0.3\n0.4 | 150 | 0.3\n0.8 | 150 | 0.7\n2 | {maxH} | 0.7\n2.2 | {maxH} | 0.7\n5 | 0 | 0.3'
 p.locator('#script').fill(script);result['alternativeScript']=p.evaluate('stacco.prepara()');save()
 p.locator('#script').fill('0 | 0 | 0.5\n2 | 10000 | 0.5');result['impossibleScript']=p.evaluate('stacco.prepara()');result['impossiblePlayDisabled']=p.locator('#play').is_disabled();save()
 p.locator('#script').fill('0 | 0 | 0.5\n0 | 200 | 0.5');result['duplicateTime']=p.evaluate('async()=>{try{return await stacco.prepara()}catch(e){return {error:e.message}}}');save()
 # Start long computation then edit and cancel through actual controls.
 p.locator('#script').fill(f'0 | 0 | 0.5\n300 | {maxH} | 0.5\n600 | 0 | 0.5');p.locator('#prepare').click();p.locator('#cancel').click();p.wait_for_timeout(300);result['cancel']={'state':state(),'playDisabled':p.locator('#play').is_disabled()};save()
 p.locator('#prepare').click();p.locator('#script').fill('0 | 0 | 0.5\n1 | 100 | 0.5\n2 | 0 | 0.5');p.wait_for_timeout(300);result['editRace']={'state':state(),'playDisabled':p.locator('#play').is_disabled()};save()
 # Configuration tests, narrow/wide and loads, stance when available.
 configs=[{'presa':400},{'presa':700},{'peso':60,'carico':0},{'peso':100,'carico':200,'equilibrio':'vincolato'}]
 if isA:configs +=[{'stance':220,'presa':520},{'stance':300,'presa':600}]
 configs.append({'presa':1500})
 result['configs']=[]
 for i,c in enumerate(configs):
  info=p.evaluate('(c)=>stacco.configura(c)',{**defaultConfig,**c});ss=state();H=ss['info']['lock'] if isA else ss['max'];poses=[]
  for h in [0,H*.5,H]:
   pose=p.evaluate('([h,s])=>stacco.risolvi(h,s)',[h,.5]);poses.append({'h':h,'pose':pose,'geometry':geom()})
  result['configs'].append({'changes':c,'info':info,'poses':poses});save()
  if i in [0,1]:p.screenshot(path=str(out/f'config-{i}-lock.png'))
 result['errors']=events;save();b.close()
print(route,'extra complete')
