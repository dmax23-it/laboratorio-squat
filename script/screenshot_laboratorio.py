"""Schermate di controllo di pagina/laboratorio.html (A = Realistico, B = Rigido).
Uso:  .venv/bin/python -I script/screenshot_laboratorio.py pagina/laboratorio.html controlli/laboratorio v1
Fotografa A da solo, A + B fantasma e affiancati, in piedi e in fondo, più primi piani di
ginocchio, caviglia e bacino; stampa le misure dei due modelli."""
import asyncio
import json
import pathlib
import sys

from playwright.async_api import async_playwright

PAGE, OUT = sys.argv[1], pathlib.Path(sys.argv[2])
PRE = sys.argv[3] if len(sys.argv) > 3 else "v"
def r(v):   # arrotonda numeri anche dentro dizionari e liste
    if isinstance(v, bool) or v is None or isinstance(v, str): return v
    if isinstance(v, (int, float)): return round(v, 1)
    if isinstance(v, dict): return {k: r(x) for k, x in v.items()}
    if isinstance(v, list): return [r(x) for x in v]
    return v


async def main():
    OUT.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 1320, "height": 1000})
        logs = []
        pg.on("console", lambda m: logs.append(f"{m.type}: {m.text}"))
        pg.on("pageerror", lambda e: logs.append(f"pageerror: {e}"))
        await pg.goto(pathlib.Path(PAGE).resolve().as_uri())
        await pg.wait_for_function("window.squat !== undefined", timeout=60000)
        await pg.evaluate("squat.inPlay(false)")
        st = pg.locator("#stage")
        for t in (0.0, 1.5, 2.5):
            await pg.evaluate(f"squat.vaiA({t})")
            print(f"t={t} A:", r(await pg.evaluate("JSON.parse(JSON.stringify(squat.misure))")))
            print(f"t={t} B:", r(await pg.evaluate("JSON.parse(JSON.stringify(squat.misureB()))")))
        for modo in ("A", "fantasma", "affiancati"):
            await pg.evaluate(f"squat.modo('{modo}')")
            for t in (0.0, 2.5):
                await pg.evaluate(f"squat.vaiA({t})")
                for v in ("Lato dx", "Fronte", "3/4 dx"):
                    await pg.evaluate(f"squat.vista('{v}')")
                    await pg.wait_for_timeout(400)
                    nome = v.replace("/", "").replace(" ", "_").lower()
                    await st.screenshot(path=str(OUT / f"{PRE}_{modo}_t{str(t).replace('.', '_')}_{nome}.png"))
        for modo in ("A", "fantasma"):
            await pg.evaluate(f"squat.modo('{modo}'); squat.vaiA(2.5)")
            for punto, raggio, viste in (("ginocchio_dx", 110, ["Lato dx", "Fronte"]),
                                         ("caviglia_dx", 100, ["Lato dx", "Fronte", "Dietro"]),
                                         ("anca_dx", 170, ["Lato dx"])):
                for v in viste:
                    await pg.evaluate(f"squat.vistaSu('{v}', '{punto}', {raggio})")
                    await pg.wait_for_timeout(300)
                    await st.screenshot(path=str(OUT / f"{PRE}_zoom_{modo}_{punto}_{v.replace(' ', '_').lower()}.png"))
        await pg.evaluate("squat.modo('fantasma'); squat.vaiA(2.5); squat.vista('3/4 dx')")
        await pg.screenshot(path=str(OUT / f"{PRE}_pagina.png"))
        print("\n".join(l for l in logs if "GPU stall" not in l) or "console pulita")
        await b.close()


asyncio.run(main())
