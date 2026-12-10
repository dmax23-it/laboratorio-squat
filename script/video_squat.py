"""Video MP4 verticale di anteprima dello squat (fotogramma per fotogramma, poi ffmpeg).
Uso:  .venv/bin/python -I script/video_squat.py pagina/squat.html video/squat_anteprima.mp4 ["JS iniziale"]
Nasconde il pannello, porta il copione a ogni istante e fotografa lo stage."""
import asyncio
import pathlib
import shutil
import subprocess
import sys
import tempfile

from playwright.async_api import async_playwright

PAGE, OUT = sys.argv[1], pathlib.Path(sys.argv[2])
PRIMA = sys.argv[3] if len(sys.argv) > 3 else ""   # JS da eseguire prima (es. laboratorio: "squat.modo('A'); squat.preset('A','Realistico')")
FPS = 30
VISTE = ["Lato dx", "3/4 dx"]


async def main():
    tmp = pathlib.Path(tempfile.mkdtemp())
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 720, "height": 1280})
        await pg.goto(pathlib.Path(PAGE).resolve().as_uri())
        await pg.wait_for_function("window.squat !== undefined", timeout=60000)
        await pg.add_style_tag(content="#pannello,#tempo,#hud,#etichette,#avvisiSw{display:none!important} #app{flex-direction:row!important}")
        await pg.evaluate("squat.inPlay(false); " + PRIMA + "; window.dispatchEvent(new Event('resize'))")
        fine = await pg.evaluate("squat.chiavi().slice(-1)[0].t")
        n = 0
        for v in VISTE:
            await pg.evaluate(f"squat.vistaVideo ? squat.vistaVideo('{v}') : squat.vista('{v}')")
            for i in range(int(fine * FPS)):
                await pg.evaluate(f"squat.vaiA({i / FPS})")
                await pg.screenshot(path=str(tmp / f"f{n:05d}.png"))
                n += 1
        await b.close()
    OUT.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(FPS), "-i", str(tmp / "f%05d.png"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", str(OUT)], check=True)
    shutil.rmtree(tmp)
    print(f"{n} fotogrammi -> {OUT} ({OUT.stat().st_size / 1e6:.1f} MB)")


asyncio.run(main())
