"""Profilo della pelle del tronco dove appoggia il bilanciere (BodyParts3D 4.0, pelle FJ2810).

Per ogni altezza (passo 2 mm) tra il petto e la testa trova, dentro una fascia larga
±240 mm dal piano di simmetria (la sbarra è dritta e appoggia sul punto più sporgente
lungo tutta la sua lunghezza tra le mani):
  - post: profondità del punto di pelle più posteriore (y massima, mm BodyParts3D)
  - ant:  profondità del punto di pelle più anteriore (y minima)
  - tpost, tant: spessore dei tessuti sotto quel punto (distanza dall'osso più vicino)
Usa solo la metà destra della pelle (la sinistra delle ossa è lo specchio della destra).

Uso: python -I script/pelle_appoggio.py dati/bp3d_4.0/estratto/isa_BP3D_4.0_obj_99/FJ2810.obj dati/ossa_sim
Scrive dati/ossa_sim/pelle_tronco.json (lo incorpora costruisci_visore.py).
"""
import csv, json, sys
from pathlib import Path
import numpy as np
from scipy.spatial import cKDTree

pelle_obj, src = Path(sys.argv[1]), Path(sys.argv[2])
leggi = lambda f: np.array([[float(x) for x in l.split()[1:4]] for l in open(f, encoding="utf-8") if l.startswith("v ")])
pelle = leggi(pelle_obj)
C = json.loads((src / "centri.json").read_text())
x0 = (C["anca_dx"][0] + C["anca_sx"][0]) / 2
ossa = np.vstack([leggi(src / "obj" / f"{r['file']}.obj") for r in csv.DictReader(open(src / "elenco_ossa.csv", encoding="utf-8"))])
albero = cKDTree(ossa)

FASCIA, PASSO, H0, H1 = 240.0, 2.0, 1250.0, 1560.0
P = pelle[(pelle[:, 0] <= x0) & (x0 - pelle[:, 0] < FASCIA) & (pelle[:, 2] >= H0) & (pelle[:, 2] < H1)]
k = ((P[:, 2] - H0) // PASSO).astype(int)
n = int((H1 - H0) / PASSO)
post, ant, tpost, tant = [None] * n, [None] * n, [None] * n, [None] * n
for i in range(n):
    Q = P[k == i]
    if not len(Q):
        continue
    a, b = Q[Q[:, 1].argmax()], Q[Q[:, 1].argmin()]
    post[i], ant[i] = round(float(a[1]), 1), round(float(b[1]), 1)
    tpost[i], tant[i] = round(float(albero.query(a)[0]), 1), round(float(albero.query(b)[0]), 1)
# buchi (altezze senza vertici): valore del vicino
for L in (post, ant, tpost, tant):
    for i in range(n):
        if L[i] is None:
            j = min((j for j in range(n) if L[j] is not None), key=lambda j: abs(j - i))
            L[i] = L[j]
out = {"h0": H0, "passo": PASSO, "fascia": FASCIA, "post": post, "ant": ant, "tpost": tpost, "tant": tant,
       "fonte": "BodyParts3D 4.0 FJ2810 (skin), metà destra"}
(src / "pelle_tronco.json").write_text(json.dumps(out))
print(f"{len(P)} vertici di pelle nella fascia; scritto {src / 'pelle_tronco.json'}")
