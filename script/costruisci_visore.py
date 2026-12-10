"""Impacchetta le ossa estratte in un unico blocco dati per pagina/scheletro.html.

Uso:  .venv/bin/python -I script/costruisci_visore.py dati/ossa pagina/scheletro_modello.html pagina/scheletro.html
      .venv/bin/python -I script/costruisci_visore.py dati/ossa pagina/squat_modello.html pagina/squat.html
(se esiste dati/ossa/centri.json lo incorpora: serve alla pagina squat)

- Legge dati/ossa/elenco_ossa.csv e gli OBJ in dati/ossa/obj/.
- Vertici quantizzati a Int16 sul bounding box globale (passo circa 0.03 mm),
  indici Uint16 per osso. Tutto in base64 dentro <script id="dati">.
- Coordinate lasciate nel sistema BodyParts3D (mm, z su, y anteriore negativo,
  destra a x negativa): la conversione per three.js la fa la pagina.
- Aggiunge nome italiano, regione e lato.
"""
import base64
import csv
import json
import re
import sys
from pathlib import Path

import numpy as np

src, modello, uscita = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])

# ---------- nomi italiani ----------
ORD = {"first": "1ª", "second": "2ª", "third": "3ª", "fourth": "4ª", "fifth": "5ª",
       "sixth": "6ª", "seventh": "7ª", "eighth": "8ª", "ninth": "9ª", "tenth": "10ª",
       "eleventh": "11ª", "twelfth": "12ª"}
ORDM = {k: v.replace("ª", "º") for k, v in ORD.items()}
DITO_MANO = {"thumb": "pollice", "index finger": "indice", "middle finger": "medio",
             "ring finger": "anulare", "little finger": "mignolo"}
DITO_PIEDE = {"big toe": "alluce", "second toe": "2º dito", "third toe": "3º dito",
              "fourth toe": "4º dito", "little toe": "5º dito"}
SEMPLICI = {
    "femur": "femore", "patella": "rotula", "tibia": "tibia", "fibula": "perone",
    "humerus": "omero", "radius": "radio", "ulna": "ulna", "clavicle": "clavicola",
    "scapula": "scapola", "hip bone": "osso dell'anca", "calcaneus": "calcagno",
    "talus": "astragalo", "cuboid bone": "cuboide", "medial cuneiform bone": "cuneiforme mediale",
    "intermediate cuneiform bone": "cuneiforme intermedio", "lateral cuneiform bone": "cuneiforme laterale",
    "scaphoid": "scafoide", "lunate": "semilunare", "triquetral": "piramidale", "pisiform": "pisiforme",
    "trapezium": "trapezio", "trapezoid": "trapezoide", "capitate": "capitato", "hamate": "uncinato",
    "parietal bone": "parietale", "temporal bone": "temporale", "zygomatic bone": "zigomatico",
    "maxilla": "mascella", "nasal bone": "nasale", "lacrimal bone": "lacrimale",
    "palatine bone": "palatino", "inferior nasal concha": "cornetto nasale inferiore",
}
UNICI = {
    "Atlas": "atlante (C1)", "Axis": "epistrofeo (C2)", "Sacrum": "sacro", "Mandible": "mandibola",
    "Frontal bone": "frontale", "Occipital bone": "occipitale", "Sphenoid bone": "sfenoide",
    "Ethmoid": "etmoide", "Vomer": "vomere", "Hyoid bone": "ioide", "Manubrium": "manubrio sternale",
    "Body of sternum": "corpo dello sterno", "Xiphoid process": "processo xifoideo",
}


def italiano(n):
    if n in UNICI:
        return UNICI[n]
    m = re.match(r"(\w+) (cervical|thoracic|lumbar) vertebra", n)
    if m:
        lett = {"cervical": "C", "thoracic": "T", "lumbar": "L"}[m[2]]
        num = list(ORD).index(m[1].lower()) + 1
        nome = {"cervical": "cervicale", "thoracic": "toracica", "lumbar": "lombare"}[m[2]]
        return f"{ORD[m[1].lower()]} vertebra {nome} ({lett}{num})"
    lato = ""
    m = re.match(r"(Left|Right) (.*)", n)
    if m:
        lato = " sx" if m[1] == "Left" else " dx"
        n2 = m[2]
    else:
        n2 = n
    m = re.match(r"(\w+) rib$", n2)
    if m:
        return f"{ORD[m[1]]} costola{lato}"
    m = re.match(r"(\w+) costal cartilage$", n2)
    if m:
        return f"{ORD[m[1]]} cartilagine costale{lato}"
    m = re.match(r"(\w+) (metacarpal|metatarsal) bone$", n2)
    if m:
        return f"{ORDM[m[1]].replace('º', 'º')} {'metacarpo' if m[2] == 'metacarpal' else 'metatarso'}{lato}"
    m = re.match(r"(Proximal|Middle|Distal) phalanx of (left|right) (.*)$", n)
    if m:
        f = {"Proximal": "prossimale", "Middle": "intermedia", "Distal": "distale"}[m[1]]
        dito = DITO_MANO.get(m[3]) or DITO_PIEDE.get(m[3], m[3])
        return f"falange {f} {dito} {'sx' if m[2] == 'left' else 'dx'}"
    m = re.match(r"(Navicular|Sesamoid) bone of (left|right) foot", n)
    if m:
        return f"{'navicolare' if m[1] == 'Navicular' else 'sesamoide del piede'} {'sx' if m[2] == 'left' else 'dx'}"
    if n2.lower() in SEMPLICI:
        return SEMPLICI[n2.lower()] + lato
    return n


def regione(n, cat):
    l = n.lower()
    if cat == "cartilagine" or "rib" in l or "stern" in l or "manubri" in l or "xiphoid" in l:
        return "torace"
    if "vertebra" in l or l in ("atlas", "axis", "sacrum"):
        return "colonna"
    if "hip bone" in l:
        return "bacino"
    if "clavicle" in l or "scapula" in l:
        return "cingolo scapolare"
    if any(k in l for k in ("humerus", "radius", "ulna", "scaphoid", "lunate", "triquetral",
                            "pisiform", "trapez", "capitate", "hamate", "metacarpal",
                            "finger", "thumb")):
        return "arto superiore"
    if any(k in l for k in ("femur", "patella", "tibia", "fibula", "calcaneus", "talus",
                            "cuboid", "cuneiform", "navicular", "metatarsal", "toe",
                            "sesamoid")):
        return "arto inferiore"
    return "cranio"


def lato(n):
    l = n.lower()
    if re.search(r"\bleft\b", l):
        return "sx"
    if re.search(r"\bright\b", l):
        return "dx"
    return ""


# ---------- lettura mesh ----------
righe = list(csv.DictReader(open(src / "elenco_ossa.csv", encoding="utf-8")))
mesh = []
for r in righe:
    V, F = [], []
    for line in open(src / "obj" / f"{r['file']}.obj", encoding="utf-8"):
        if line.startswith("v "):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith("f "):
            idx = [int(t.split("/")[0]) - 1 for t in line.split()[1:]]
            for k in range(1, len(idx) - 1):
                F.append([idx[0], idx[k], idx[k + 1]])
    V = np.array(V, dtype=np.float64)
    F = np.array(F, dtype=np.int64)
    assert len(V) < 65536, r["file"]
    mesh.append((r, V, F))

tutti = np.vstack([m[1] for m in mesh])
lo, hi = tutti.min(0), tutti.max(0)
centro = (lo + hi) / 2
scala = (hi - lo).max() / 2 / 32000  # mm per unità Int16

pos, ind, ossa = [], [], []
vo = io = 0
for r, V, F in mesh:
    q = np.round((V - centro) / scala).astype(np.int16)
    pos.append(q)
    ind.append(F.astype(np.uint16))
    ossa.append({
        "f": r["file"], "en": r["nome"], "it": italiano(r["nome"]),
        "c": r["categoria"], "r": regione(r["nome"], r["categoria"]), "s": lato(r["nome"]),
        "vo": vo, "vn": len(V), "io": io, "in": F.size,
    })
    vo += len(V)
    io += F.size

dati = {
    "centro": centro.round(3).tolist(), "scala": scala,
    "ossa": ossa,
    "pos": base64.b64encode(np.concatenate(pos).tobytes()).decode(),
    "ind": base64.b64encode(np.concatenate(ind).tobytes()).decode(),
}
if (src / "centri.json").exists():
    dati["centri"] = json.loads((src / "centri.json").read_text())
if (src / "pelle_tronco.json").exists():   # profilo della pelle dove appoggia il bilanciere (script/pelle_appoggio.py)
    dati["pelle"] = json.loads((src / "pelle_tronco.json").read_text())
if (src / "tessuti.json").exists():   # tubi dei tessuti molli e regressioni ANSUR II (script/tessuti_molli.py)
    dati["tessuti"] = json.loads((src / "tessuti.json").read_text())
html = modello.read_text(encoding="utf-8")
# codice in un file a parte (es. pagina/laboratorio.js per pagina/laboratorio_modello.html)
js = modello.with_name(modello.stem.replace("_modello", "") + ".js")
if "/*CODICE*/" in html:
    html = html.replace("/*CODICE*/", js.read_text(encoding="utf-8"))
html = html.replace("/*DATI*/", json.dumps(dati, ensure_ascii=False))
uscita.write_text(html, encoding="utf-8")
non_tradotti = [o["en"] for o in ossa if o["it"] == o["en"]]
print(f"ossa {len(ossa)}  vertici {vo}  triangoli {io // 3}  pagina {uscita.stat().st_size / 1e6:.1f} MB")
print("non tradotti:", non_tradotti or "nessuno")
