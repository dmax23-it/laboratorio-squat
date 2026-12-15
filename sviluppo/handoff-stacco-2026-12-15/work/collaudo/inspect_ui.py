"""Read-only smoke inspection, run only after delivery of the relevant model.
Usage: python inspect_ui.py --route strada-a [--mobile]
Blocks all external network requests and records real UI, console and public API.
"""
import argparse, json, pathlib
from playwright.sync_api import sync_playwright

p=argparse.ArgumentParser()
p.add_argument('--route', required=True, choices=['strada-a','strada-b'])
p.add_argument('--mobile', action='store_true')
p.add_argument('--wait-ms',type=int,default=2000)
a=p.parse_args()
root=pathlib.Path('/Users/lorenzo/Documents/Codex/2026-12-13/ele/outputs/collaudo')
out=root/a.route/('mobile' if a.mobile else 'desktop')
out.mkdir(parents=True,exist_ok=True)
events={'console':[],'errors':[],'failed_requests':[],'blocked_external':[]}
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True)
    page=browser.new_page(viewport={'width':390,'height':844} if a.mobile else {'width':1440,'height':1000},device_scale_factor=1)
    def route(request_route):
        u=request_route.request.url
        if u.startswith(('http://127.0.0.1:8765/','data:','blob:','about:')): request_route.continue_()
        else:
            events['blocked_external'].append(u)
            request_route.abort()
    page.route('**/*',route)
    page.on('console',lambda msg:events['console'].append({'type':msg.type,'text':msg.text}))
    page.on('pageerror',lambda err:events['errors'].append(str(err)))
    page.on('requestfailed',lambda req:events['failed_requests'].append({'url':req.url,'failure':req.failure}))
    page.goto(f'http://127.0.0.1:8765/{a.route}/',wait_until='networkidle',timeout=60000)
    page.wait_for_timeout(a.wait_ms)
    info=page.evaluate('''() => ({
       title:document.title, text:document.body.innerText,
       viewport:{width:innerWidth,height:innerHeight,documentWidth:document.documentElement.scrollWidth},
       controls:[...document.querySelectorAll('input,button,select,textarea')].map(e=>({tag:e.tagName,id:e.id,type:e.type,text:e.innerText,value:e.value,min:e.min,max:e.max,disabled:e.disabled})),
       api:Object.fromEntries(Object.entries(window.stacco||{}).map(([k,v])=>[k,typeof v]))
    })''')
    page.screenshot(path=str(out/'initial.png'),full_page=True)
    (out/'inspection.json').write_text(json.dumps({'ui':info,'events':events},ensure_ascii=False,indent=2))
    print(json.dumps({'out':str(out),'api':info['api'],'errors':events['errors'],'external':events['blocked_external']},ensure_ascii=False))
    browser.close()
