"""Regressione locale: copia A/B, regole, salti temporali e retroversione.
Uso: .venv/bin/python -I script/verifica_determinismo.py index.html controlli/determinismo
Non cambia copioni o regole salvate: usa un profilo browser temporaneo.
I valori provati sono impostazioni del modello, non nuovi limiti anatomici.
"""
import asyncio
import json
from pathlib import Path
import sys
from playwright.async_api import async_playwright

PAGE = Path(sys.argv[1] if len(sys.argv) > 1 else 'index.html').resolve()
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else 'controlli/determinismo')
CASI = [
    ('squat', {}), ('squat', {'equilibrio': 'vincolato'}),
    *[('squat', {'bilanciere': b, 'equilibrio': 'vincolato'}) for b in ('low', 'high', 'front')],
    ('squat', {'molli': 'si', 'pesoKg': 120, 'equilibrio': 'vincolato'}),
    ('stacco', {}), ('stacco', {'presaTipo': 'mista'}),
]
HELPERS = """() => {
    window.verifica = {
        diff: (a,b) => Math.max(...Object.keys(a).flatMap(k => a[k].map((x,i) =>
            Number.isFinite(x) && Number.isFinite(b[k][i]) ? Math.abs(x-b[k][i]) : Infinity))),
        copia: k => {
            document.querySelector(`#schede button[data-k="${k}"]`).click();
            [...document.querySelectorAll('#preset button')].find(b => b.textContent === "Copia nell'altro").click();
        },
        scegli: (selettore, testo) => [...document.querySelectorAll(selettore)].find(b => b.textContent === testo).click(),
    };
}"""

async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    errors, console, report = [], [], {'casi': [], 'retroversione': []}
    async with async_playwright() as pw:
        browser = await pw.chromium.launch()
        pg = await browser.new_page(viewport={'width': 1320, 'height': 1000})
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('console', lambda m: console.append(m.text) if m.text.startswith('RETRO ') else None)
        await pg.goto(PAGE.as_uri())
        await pg.wait_for_function('window.squat !== undefined', timeout=60000)
        await pg.evaluate('squat.inPlay(false)')
        await pg.evaluate(HELPERS)
        for esercizio, opzioni in CASI:
            r = await pg.evaluate("""([es, opts]) => {
                const s=squat, v=verifica;
                s.esercizio(es); s.modo('fantasma');
                s.preset('A', es==='squat' ? 'Realistico' : 'Agonisti (70%)'); s.imposta('A',opts);
                s.vaiA(1.7); v.copia('A');
                const times=es==='squat' ? [0,0.8,1.3,1.9,2.5] : [0,1.5,2.5,3.6,6.3,7.4];
                const ref={}; let copia=0,storia=0; const start=performance.now();
                for(const t of times){s.vaiA(t); ref[t]=s.matrici(); copia=Math.max(copia,v.diff(s.matrici(),s.matrici('B')));}
                for(const t of [...times].reverse().concat([times[2],times[0],times[2]])){
                    s.vaiA(t); storia=Math.max(storia,v.diff(ref[t],s.matrici()));
                    copia=Math.max(copia,v.diff(s.matrici(),s.matrici('B')));
                }
                const ms=(performance.now()-start)/(times.length*2+3);
                // Copia inversa e istanza rimasta nascosta mentre l'altra si muoveva.
                s.modo('A'); s.vaiA(times.at(-1)); s.vaiA(times[0]); s.modo('fantasma');
                v.copia('B'); s.vaiA(times[2]); copia=Math.max(copia,v.diff(s.matrici(),s.matrici('B')));
                // Cache fredda (reimpostazione) contro cache già usata.
                const warm=s.matrici(); s.imposta('A',opts); s.vaiA(times[2]);
                storia=Math.max(storia,v.diff(warm,s.matrici()));
                return {es,opts,copia,storia,ms};
            }""", [esercizio, opzioni])
            report['casi'].append(r)
            print(json.dumps(r), flush=True)

        report['regole'] = await pg.evaluate("""() => {
            const s=squat,v=verifica; s.esercizio('squat');s.modo('fantasma');s.preset('A','Realistico');
            s.imposta('A',{equilibrio:'vincolato'});v.copia('A');s.vaiA(1.9);
            let errore=0;
            const confronta=()=>{s.imposta('B',{...s.cfg.A});errore=Math.max(errore,v.diff(s.matrici(),s.matrici('B')));};
            for(const [k,val] of Object.entries({retro:30,retroInizio:90,retroPiena:120,larghezza:450,
                extrarot:15,tallone:20,rollback:1,rotazione:0.5,astragalo:'cupola',limiti:'attivi'})){
                s.imposta('A',{[k]:val});confronta();
            }
            // Percorsi reali dell'interfaccia: preset, cursore, scelta a pulsanti, entrambe le schede.
            for(const k of ['A','B']){
                document.querySelector(`#schede button[data-k="${k}"]`).click();
                v.scegli('#preset button','Realistico');
                const d=[...document.querySelectorAll('#regole .cursore')].find(d=>d.querySelector('label').textContent.startsWith('Larghezza talloni'));
                const i=d.querySelector('input');i.value='420';i.dispatchEvent(new Event('input',{bubbles:true}));
                v.scegli('#regole button','Limiti attivi (solo muscoli)');v.copia(k);
                errore=Math.max(errore,v.diff(s.matrici(),s.matrici('B')));
            }
            return {errore};
        }""")

        for retro, inizio, piena in [(15,110,130),(30,110,130),(15,90,120),(30,90,120)]:
            r = await pg.evaluate("""([retro,inizio,piena]) => {
                const s=squat;s.modo('A');s.preset('A','Realistico');
                s.imposta('A',{retro,retroInizio:inizio,retroPiena:piena,equilibrio:'vincolato'});
                const campiona=(dt,log)=>{
                    const rows=[];let maxRho=0,maxPhi=0;
                    for(let i=0;i<=Math.round(2.5/dt);i++){
                        const t=i*dt;s.vaiA(t);const r={t,rho:s.misure.retroversione,phi0:s.misure.phi0};
                        if(rows.length){const p=rows.at(-1);maxRho=Math.max(maxRho,Math.abs(r.rho-p.rho));maxPhi=Math.max(maxPhi,Math.abs(r.phi0-p.phi0));}
                        rows.push(r);if(log)console.log('RETRO '+JSON.stringify({retro,inizio,piena,...r}));
                    }
                    return {dt,maxRho,maxPhi,rows:log?rows:undefined};
                };
                // Il test a 1 ms distingue scatti numerici dalla velocità del copione a 20 ms.
                return {retro,inizio,piena,campioni:campiona(0.02,true),fitti:campiona(0.001,false)};
            }""", [retro, inizio, piena])
            report['retroversione'].append(r)
            print(json.dumps({**r, 'campioni': {k:v for k,v in r['campioni'].items() if k!='rows'}}), flush=True)

        for es in ('squat', 'stacco'):
            await pg.evaluate("""es=>{squat.esercizio(es);squat.modo('fantasma');verifica.copia('A');
                squat.vaiA(es==='squat'?2.5:0);squat.vista('Lato dx');}""", es)
            await pg.locator('#stage').screenshot(path=str(OUT/f'{es}_fantasma.png'))
        report['errors'] = errors
        (OUT/'risultati.json').write_text(json.dumps(report,indent=2))
        (OUT/'console.txt').write_text('\n'.join(console)+'\n')
        await browser.close()
    assert not errors, errors
    assert all(r['copia']==0 and r['storia']==0 for r in report['casi']), 'Pose dipendenti dalla storia'
    assert report['regole']['errore']==0, 'Regole o preset non invalidano lo stato'
    assert all(r['fitti']['maxRho']<=1 and r['fitti']['maxPhi']<=1 for r in report['retroversione']), 'Discontinuità nel campionamento fitto'
    print('PASS: matrici identiche; nessuno scatto >1° a 1 ms. Consultare risultati.json per il criterio a 20 ms.')

asyncio.run(main())
