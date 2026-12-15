"""python test-browser.py [URL]. Richiede Playwright e Chromium locali."""
import json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).parent;out=root/'controlli';out.mkdir(exist_ok=True)
with sync_playwright() as p:
 b=p.chromium.launch(headless=True);q=b.new_page(viewport={'width':1440,'height':1000});errors=[];q.on('pageerror',lambda e:errors.append(str(e)));q.goto(sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8765/strada-a/');q.wait_for_function('window.stacco?.stato().traiettoria',timeout=90000)
 report=q.evaluate('''async()=>{
 let initial=stacco.stato(),report={initial:{info:initial.info,traiettoria:initial.traiettoria},race:[],styles:[]};
 for(const h of[0,100,300])for(const s of[0,.5,1]){const p=await stacco.risolvi(h,s);report.styles.push({h,s,valida:p.valida,misure:p.misure,punti:p.punti});}
 let rows=[{t:0,h:0,stile:.5},{t:20,h:initial.info.lock,stile:.5},{t:40,h:0,stile:.5}];
 let preparing=stacco.prepara(rows).catch(e=>({errore:e.message}));document.querySelector('#script').dispatchEvent(new Event('input',{bubbles:true}));let old=await preparing;report.race.push({test:'edit-during-prepare',result:old,trajectory:stacco.stato().traiettoria,playDisabled:document.querySelector('#play').disabled});
 let first=stacco.prepara(rows).catch(e=>({errore:e.message}));let second=stacco.prepara([{t:0,h:0,stile:.5},{t:2,h:150,stile:.5},{t:4,h:0,stile:.5}]);let both=await Promise.all([first,second]);report.race.push({test:'double-prepare',results:both,trajectory:stacco.stato().traiettoria});
 let a=stacco.configura({presa:520,stance:220});let bb=stacco.configura({presa:460,stance:initial.config.stance});report.race.push({test:'double-configure',results:await Promise.all([a,bb]),config:stacco.stato().config});
 let final=await stacco.prepara([{t:0,h:0,stile:.5},{t:1,h:0,stile:.5},{t:4,h:stacco.stato().info.lock,stile:.5},{t:5,h:stacco.stato().info.lock,stile:.5},{t:8,h:0,stile:.5}]);report.final=final;
 let matrices=stacco.matrici();report.scales=Object.fromEntries(Object.entries(matrices).map(([k,v])=>[k,v.scala]));
 let checks=[];for(const t of[0,2.4,4,6.2,0,4]){let p=stacco.vaiA(t);checks.push({t,q:p.q,sbarra:p.sbarra,punti:p.punti});}report.scrubbing=checks;return report;
}''')
 assert report['race'][0]['trajectory'] is None
 assert report['race'][0]['playDisabled']
 assert report['race'][1]['trajectory']['durata']==4
 assert report['race'][2]['config']['presa']==460
 assert report['final']['valida']
 assert report['scrubbing'][0]['q']==report['scrubbing'][4]['q']
 assert report['scrubbing'][2]['q']==report['scrubbing'][5]['q']
 for v in ['trequarti','laterale','frontale']:
  q.evaluate(f"stacco.vista('{v}')")
  for t in [0,2.5,4]:
   q.evaluate(f'stacco.vaiA({t})');q.wait_for_timeout(300);q.screenshot(path=str(out/f'{v}-t{t}.png'))
 q.set_viewport_size({'width':390,'height':844});q.evaluate("stacco.vista('trequarti');stacco.vaiA(0)");q.wait_for_timeout(300);q.screenshot(path=str(out/'mobile.png'));report['mobileOverflow']=q.evaluate('document.documentElement.scrollWidth>innerWidth');report['errors']=errors;assert not errors;assert not report['mobileOverflow'];(out/'test-ui.json').write_text(json.dumps(report,indent=2));print(json.dumps({'default':report['final'],'race':report['race'],'errors':errors,'mobileOverflow':report['mobileOverflow']},indent=2));b.close()
