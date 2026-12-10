"""Scheletro simmetrico: ogni osso pari di sinistra diventa lo specchio del gemello destro.

Uso:  .venv/bin/python -I script/simmetrizza.py dati/ossa dati/ossa_sim

Piano di specchio: sagittale, x = media delle x dei centri delle due anche (dati/ossa/centri.json).
Le ossa mediane (colonna, sacro, sterno, cranio...) restano quelle del dataset.
Serve a dimezzare i calcoli (le tabelle della gamba sinistra si ottengono specchiando
quelle della destra) e a togliere l'asimmetria del soggetto del dataset (~1-2 mm).
Poi: centri_articolari.py dati/ossa_sim, cinematica_articolare.py dati/ossa_sim --simmetrico.
"""
import csv
import json
import shutil
import sys
from pathlib import Path

import numpy as np

src, dst = Path(sys.argv[1]), Path(sys.argv[2])
C = json.loads((src / "centri.json").read_text())
x0 = (C["anca_dx"][0] + C["anca_sx"][0]) / 2
(dst / "obj").mkdir(parents=True, exist_ok=True)

righe = list(csv.DictReader(open(src / "elenco_ossa.csv", encoding="utf-8")))
per_nome = {r["nome"]: r for r in righe}
gemello = lambda n: n.replace("Left", "Right").replace("left", "right")
n_spec = 0
for r in righe:
    out = dst / "obj" / f"{r['file']}.obj"
    if "left" not in r["nome"].lower():
        shutil.copy(src / "obj" / f"{r['file']}.obj", out)
        continue
    rd = per_nome[gemello(r["nome"])]
    testa = [l for l in open(src / "obj" / f"{r['file']}.obj", encoding="utf-8") if l.startswith("#")]
    corpo, V = [], []
    for l in open(src / "obj" / f"{rd['file']}.obj", encoding="utf-8"):
        if l.startswith("#"):
            continue
        t = l.split()
        if t and t[0] in ("v", "vn"):
            x = float(t[1])
            x = 2 * x0 - x if t[0] == "v" else -x
            if t[0] == "v":
                V.append([x, float(t[2]), float(t[3])])
            corpo.append(f"{t[0]} {x:.6f} {t[2]} {t[3]}\n")
        elif t and t[0] == "f":
            corpo.append("f " + " ".join(reversed(t[1:])) + "\n")     # lo specchio inverte l'orientamento
        else:
            corpo.append(l)
    testa.insert(0, f"# SPECCHIO di {rd['file']} ({rd['nome']}) rispetto al piano x = {x0:.3f}\n")
    out.write_text("".join(testa + corpo), encoding="utf-8")
    V = np.array(V)
    r.update({"triangoli": rd["triangoli"], "vertici": rd["vertici"], "volume_cm3": rd["volume_cm3"]})
    for k, v in zip(("xmin", "ymin", "zmin"), V.min(0)):
        r[k] = f"{v:.3f}"
    for k, v in zip(("xmax", "ymax", "zmax"), V.max(0)):
        r[k] = f"{v:.3f}"
    n_spec += 1
with open(dst / "elenco_ossa.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(righe[0].keys()))
    w.writeheader()
    w.writerows(righe)
print(f"piano x = {x0:.3f} mm; ossa sinistre sostituite dallo specchio: {n_spec}; scritto {dst}")
