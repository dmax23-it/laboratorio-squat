"""Calcola i centri articolari dalle mesh BodyParts3D 4.0.

Uso:  .venv/bin/python -I script/centri_articolari.py dati/ossa
Scrive dati/ossa/centri.json (coordinate BodyParts3D, mm: z su, y anteriore
negativo, destra a x negativa) e stampa i controlli di plausibilità.

- anca:    sfera ai minimi quadrati sulla testa del femore
- spalla:  sfera ai minimi quadrati sulla testa dell'omero
- ginocchio: punto medio degli epicondili del femore
- caviglia:  punto medio delle punte dei malleoli (tibia mediale, perone laterale)
- gomito:  punto medio degli epicondili dell'omero (serve per l'asse del braccio)
- punta del piede: testa del 2º metatarso; tallone: punto più posteriore del calcagno
- T1: centro del corpo vertebrale (parte anteriore della vertebra)
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np

src = Path(sys.argv[1])
righe = {r["nome"]: r["file"] for r in csv.DictReader(open(src / "elenco_ossa.csv", encoding="utf-8"))}


def V(nome):
    pts = [list(map(float, l.split()[1:4])) for l in open(src / "obj" / f"{righe[nome]}.obj") if l.startswith("v ")]
    return np.array(pts)


def sfera(P):
    A = np.c_[2 * P, np.ones(len(P))]
    b = (P ** 2).sum(1)
    sol = np.linalg.lstsq(A, b, rcond=None)[0]
    c = sol[:3]
    r = np.sqrt(sol[3] + c @ c)
    res = np.abs(np.linalg.norm(P - c, axis=1) - r)
    return c, r, res.mean()


def testa_sferica(P, lato, alto_mm):
    """Vertici della parte alta e mediale (verso la linea mediana) dell'osso, poi sfera.
    Due passaggi: il secondo tiene solo i punti vicini alla sfera del primo."""
    top = P[P[:, 2] > P[:, 2].max() - alto_mm]
    med = top[:, 0] > np.median(top[:, 0]) if lato == "dx" else top[:, 0] < np.median(top[:, 0])
    Q = top[med]
    c, r, _ = sfera(Q)
    for _ in range(3):
        d = np.abs(np.linalg.norm(Q - c, axis=1) - r)
        Q2 = Q[d < 2.5]
        c, r, e = sfera(Q2)
    return c, r, e, len(Q2)


def epicondili(P, dal_basso_min, dal_basso_max, dal_alto=False):
    z0 = P[:, 2].max() if dal_alto else P[:, 2].min()
    if dal_alto:
        S = P[(P[:, 2] < z0 - dal_basso_min) & (P[:, 2] > z0 - dal_basso_max)]
    else:
        S = P[(P[:, 2] > z0 + dal_basso_min) & (P[:, 2] < z0 + dal_basso_max)]
    a, b = S[S[:, 0].argmin()], S[S[:, 0].argmax()]
    return a, b


out = {}
for lato, L in (("dx", "Right"), ("sx", "Left")):
    fem = V(f"{L} femur")
    c, r, e, n = testa_sferica(fem, lato, 60)
    out[f"anca_{lato}"] = c.tolist()
    print(f"anca {lato}: {c.round(1)}  raggio testa {r:.1f} mm  errore medio {e:.2f} mm  ({n} punti)")

    a, b = epicondili(fem, 15, 60)
    k = (a + b) / 2
    out[f"ginocchio_{lato}"] = k.tolist()
    out[f"epicondili_{lato}"] = [a.tolist(), b.tolist()]
    print(f"ginocchio {lato}: {k.round(1)}  distanza epicondili {np.linalg.norm(a - b):.1f} mm")

    tib, fib = V(f"{L} tibia"), V(f"{L} fibula")
    mm = tib[tib[:, 2].argmin()]  # punta malleolo mediale = punto più basso della tibia
    ml = fib[fib[:, 2].argmin()]  # punta malleolo laterale
    ca = (mm + ml) / 2
    out[f"caviglia_malleoli_{lato}"] = ca.tolist()
    # Centro di rotazione della caviglia: centro della cupola (troclea) dell'astragalo.
    # Il punto medio dei malleoli è troppo basso/posteriore: la tibia scivolerebbe in
    # avanti contro il collo dell'astragalo in dorsiflessione.
    tal = V(f"{L} talus")
    Q = tal[tal[:, 2] > tal[:, 2].max() - 9]
    c, r, _ = sfera(Q)
    for _ in range(3):
        Q2 = Q[np.abs(np.linalg.norm(Q - c, axis=1) - r) < 2]
        c, r, e = sfera(Q2)
    print(f"cupola astragalo {lato}: centro {c.round(1)} raggio {r:.1f} mm errore {e:.2f}")
    ca = c
    out[f"caviglia_{lato}"] = ca.tolist()
    out[f"malleoli_{lato}"] = [mm.tolist(), ml.tolist()]
    print(f"caviglia {lato}: {ca.round(1)}  malleolo mediale z {mm[2]:.1f}, laterale z {ml[2]:.1f}")

    hum = V(f"{L} humerus")
    c, r, e, n = testa_sferica(hum, lato, 50)
    out[f"spalla_{lato}"] = c.tolist()
    print(f"spalla {lato}: {c.round(1)}  raggio testa {r:.1f} mm  errore medio {e:.2f} mm  ({n} punti)")
    a, b = epicondili(hum, 0, 30)
    out[f"gomito_{lato}"] = ((a + b) / 2).tolist()

    met = V(f"{L} second metatarsal bone")
    punta = met[met[:, 1].argmin()]  # più anteriore (y negativa)
    cal = V(f"{L} calcaneus")
    tallone = cal[cal[:, 1].argmax()]
    out[f"punta_{lato}"] = punta.tolist()
    out[f"tallone_{lato}"] = tallone.tolist()
    d = punta - tallone
    ang = np.degrees(np.arctan2(abs(d[0]), -d[1]))
    print(f"piede {lato}: lunghezza tallone-testa 2º metatarso {np.linalg.norm(d[:2]):.0f} mm, extrarotazione {ang:.1f}°")

T1 = V("First thoracic vertebra")
corpo = T1[T1[:, 1] < T1[:, 1].min() + 0.35 * (T1[:, 1].max() - T1[:, 1].min())]
out["T1"] = corpo.mean(0).tolist()

for lato in ("dx", "sx"):
    H, K, A = (np.array(out[f"{j}_{lato}"]) for j in ("anca", "ginocchio", "caviglia"))
    print(f"{lato}: coscia {np.linalg.norm(H - K):.0f} mm, gamba {np.linalg.norm(K - A):.0f} mm")
H = (np.array(out["anca_dx"]) + np.array(out["anca_sx"])) / 2
print(f"distanza tra i centri delle anche {np.linalg.norm(np.array(out['anca_dx']) - np.array(out['anca_sx'])):.0f} mm")
t = np.array(out["T1"]) - H
print(f"inclinazione tronco a riposo (anche→T1): {np.degrees(np.arctan2(-t[1], t[2])):.1f}° (positivo = in avanti)")

json.dump(out, open(src / "centri.json", "w"), indent=1)
print("scritto", src / "centri.json")
