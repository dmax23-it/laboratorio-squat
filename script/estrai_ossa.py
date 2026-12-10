"""Estrae tutte le ossa da BodyParts3D 4.0.

Uso:  .venv/bin/python -I script/estrai_ossa.py dati/bp3d_4.0 dati/ossa

- Prende i file ELEMENT di FMA5018 "bone organ" + sterno + cartilagini costali
  da isa_element_parts.txt. Salta i duplicati identici.
- Copia gli OBJ in <uscita>/obj/ e scrive <uscita>/elenco_ossa.csv con
  file, FMA, nome, triangoli, vertici, bounding box (mm), volume.
"""
import csv
import re
import shutil
import sys
from pathlib import Path

src, out = Path(sys.argv[1]), Path(sys.argv[2])
objdir = src / "estratto" / "isa_BP3D_4.0_obj_99"
# concetto FMA -> categoria. FMA5018 "bone organ" copre quasi tutto; lo sterno
# nella 4.0 non e' sotto bone organ (is_a) e va aggiunto a parte.
CONCETTI = {
    "FMA5018": "osso",        # bone organ
    "FMA7486": "osso",        # manubrium
    "FMA7487": "osso",        # body of sternum
    "FMA7488": "osso",        # xiphoid process
    "FMA7591": "cartilagine", # costal cartilage
}

files = {}
with open(src / "isa_element_parts.txt", encoding="utf-8") as f:
    next(f)
    for line in f:
        cid, _name, fj = line.rstrip("\n").split("\t")
        if cid in CONCETTI:
            files.setdefault(fj, CONCETTI[cid])

(out / "obj").mkdir(parents=True, exist_ok=True)
rows = []
visti = set()
for fj in sorted(files):
    p = objdir / f"{fj}.obj"
    if not p.exists():
        print("manca", fj)
        continue
    head = {}
    nv = nf = 0
    with open(p, encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("v "):
                nv += 1
            elif line.startswith("f "):
                k = len(line.split()) - 1
                nf += max(k - 2, 0)  # poligono -> triangoli
            elif line.startswith("#") and ":" in line:
                k, v = line[1:].split(":", 1)
                head[k.strip()] = v.strip()
    chiave = (head.get("English name"), head.get("Bounds(mm)"))
    if chiave in visti:  # duplicato identico (es. osso ioide)
        print("duplicato saltato:", fj, chiave[0])
        continue
    visti.add(chiave)
    b = re.findall(r"-?\d+\.?\d*", head.get("Bounds(mm)", ""))
    rows.append({
        "file": fj,
        "categoria": files[fj],
        "fma": head.get("Concept ID", ""),
        "nome": head.get("English name", ""),
        "triangoli": nf,
        "vertici": nv,
        "xmin": b[0] if b else "", "ymin": b[1] if b else "", "zmin": b[2] if b else "",
        "xmax": b[3] if b else "", "ymax": b[4] if b else "", "zmax": b[5] if b else "",
        "volume_cm3": head.get("Volume(cm3)", ""),
    })
    shutil.copy2(p, out / "obj" / p.name)

rows.sort(key=lambda r: (r["categoria"] != "osso", r["nome"].lower()))
with open(out / "elenco_ossa.csv", "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
    w.writeheader()
    w.writerows(rows)

for cat in ("osso", "cartilagine"):
    rr = [r for r in rows if r["categoria"] == cat]
    print(f"{cat}: {len(rr)}  triangoli: {sum(r['triangoli'] for r in rr)}")
