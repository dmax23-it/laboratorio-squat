"""Collaudo ripetibile: richiede Playwright e server locale. Uso: python test-browser.py [URL]."""
import json,sys,time
from pathlib import Path
from playwright.sync_api import sync_playwright
url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8765/strada-b/'
result={'errors':[],'network':[]};base=Path(__file__).parent
with sync_playwright() as pw:
 browser=pw.chromium.launch(headless=True);page=browser.new_page(viewport={'width':1400,'height':1000})
 page.on('pageerror',lambda e:result['errors'].append(str(e)))
 page.on('request',lambda r:result['network'].append(r.url) if not r.url.startswith(url.split('/strada-b')[0]) else None)
 page.goto(url);page.wait_for_function('window.stacco?.stato().pronto',timeout=90000)
 maxh=page.evaluate('stacco.stato().max');result['max']=maxh
 result['points']=[]
 for h in [0,100,300,maxh]:
  p=page.evaluate('(h)=>stacco.risolvi(h,.5)',h);g=page.evaluate('stacco.geometria()');assert p['valida'];assert g['pavimento']['minY']>=-.05;assert max(g['residui'].values())<.05
  result['points'].append({'h':h,'angles':p['angoli'],'geometryResiduals':g['residui'],'floor':g['pavimento']})
 t=time.monotonic();result['prepare']=page.evaluate('stacco.prepara()');result['prepareSeconds']=time.monotonic()-t;assert result['prepare']['valida']
 samples=page.evaluate('stacco.campioni()');assert len(samples)==481 and all(p['valida'] for p in samples)
 result['maxResiduals']={k:max(abs(p['residui'][k]) for p in samples) for k in ['manoDx','manoSx','quota','contatto','rigidita','pavimento']}
 result['maxJump']=result['prepare']['maxJump'];result['sampling']=len(samples)
 for t in [0,1.8,2.4,4,5.6,8]:
  page.evaluate('(t)=>stacco.vaiA(t)',t);g=page.evaluate('stacco.geometria()');assert max(g['residui'].values())<.05;assert g['pavimento']['minY']>=-.05
 a=page.evaluate('stacco.vaiA(2.4); JSON.stringify(stacco.geometria())');page.evaluate('stacco.vaiA(8);stacco.vaiA(0)');b=page.evaluate('stacco.vaiA(2.4); JSON.stringify(stacco.geometria())');assert a==b
 # Playback performs no worker solve messages.
 page.evaluate("window.msgCount=0; const orig=Worker.prototype.postMessage;Worker.prototype.postMessage=function(...args){window.msgCount++;return orig.apply(this,args)};stacco.play()")
 page.wait_for_timeout(1500);page.evaluate('stacco.pausa()');assert page.evaluate('window.msgCount')==0
 # Editing invalidates precomputed trajectory and disables Play.
 page.locator('#script').fill('0 | 0 | 0.1\n2 | 200 | 0.1');assert page.evaluate('stacco.stato().traiettoria') is None;assert page.locator('#play').is_disabled()
 # Stale prepare after script input must never restore old trajectory.
 page.evaluate('()=>{window.oldPrepare=stacco.prepara([{t:0,h:0,style:.42},{t:6,h:500,style:.42}]);}');page.wait_for_timeout(100);page.locator('#script').fill('0 | 0 | 0.8\n2 | 250 | 0.8');old=page.evaluate('window.oldPrepare');assert not old['valida'];assert page.evaluate('stacco.stato().traiettoria') is None
 # Slider updates all script rows so a whole lift can immediately use chosen style.
 page.locator('#style').evaluate('(e)=>{e.value=.8;e.dispatchEvent(new Event("input"))}');page.wait_for_timeout(500);assert all(r['style']==.8 for r in page.evaluate('stacco.copione()'))
 result['generationGuards']='passed';result['styleScript']='passed';result['determinism']='exact';result['playWorkerMessages']=0
 # Invalid h leaves valid rendered geometry untouched but exposes failure.
 before=page.evaluate('stacco.misure().h');bad=page.evaluate('stacco.risolvi(-10,.5)');assert not bad['valida'];assert page.evaluate('stacco.misure().h')==before
 result['impossible']=bad
 # Separate configuration / constrained balance and a short ascent/descent.
 info=page.evaluate('stacco.configura({presa:600,peso:95,carico:180,equilibrio:"vincolato"})');assert not info.get('error');p=page.evaluate('stacco.risolvi(0,.5)');assert p['valida'] and not p['residui']['baricentroFuori'];result['configuration']=p['residui']
 page.set_viewport_size({'width':390,'height':844});page.wait_for_timeout(300);assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
 result['mobileOverflow']=False;assert not result['errors'];assert not result['network'];browser.close()
result['passed']=True;(base/'test-browser-results.json').write_text(json.dumps(result,indent=2));print(json.dumps(result,indent=2))
