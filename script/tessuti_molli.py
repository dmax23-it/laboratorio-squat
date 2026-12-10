"""Volumi dei tessuti molli per i contatti coscia–polpaccio e addome–coscia.

1. Dalla pelle BodyParts3D (FJ2810) ricava "tubi": sezioni perpendicolari a un asse, ognuna con il raggio
   della pelle in 24 direzioni (profilo polare). Tubi: coscia destra (anca → ginocchio), gamba destra
   (ginocchio → caviglia), addome (sezioni orizzontali dal pube allo xifoide, centrate sul piano di simmetria).
   Il raggio in ogni direzione è quello del punto di pelle più vicino all'asse (così mani, braccia e l'altra
   coscia, che stanno più in fuori, non entrano).
2. Misura sul modello le circonferenze come le definisce ANSUR II (coscia al solco gluteo, polpaccio massima,
   vita all'ombelico, profondità della vita).
3. Regressioni ANSUR II (US Army 2012, dati pubblici): log(misura) = a + b·log(peso) + c·log(statura), per sesso,
   con deviazione standard dei residui (serve per i percentili di "corporatura").

Uso: python -I script/tessuti_molli.py dati/bp3d_4.0/estratto/isa_BP3D_4.0_obj_99/FJ2810.obj dati/ossa_sim dati/ansur2
Scrive dati/ossa_sim/tessuti.json (lo incorpora costruisci_visore.py). Coordinate BodyParts3D (mm).
"""
import csv, json, sys
from pathlib import Path
import numpy as np

pelle_obj, src, ansur = Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3])
V, F = [], []
for l in open(pelle_obj, encoding="utf-8"):
    if l.startswith("v "):
        V.append([float(x) for x in l.split()[1:4]])
    elif l.startswith("f "):
        F.append([int(x.split("/")[0]) - 1 for x in l.split()[1:4]])
V, F = np.array(V), np.array(F)
C = {k: np.array(v) for k, v in json.loads((src / "centri.json").read_text()).items() if isinstance(v, list) and len(v) == 3 and isinstance(v[0], (int, float))}
NA = 24      # direzioni del profilo polare


def sezione(c, n, e1):
    """Intersezione pelle–piano (centro c, normale n): segmenti → profilo polare (raggio minimo per direzione)."""
    n = n / np.linalg.norm(n)
    e1 = e1 - n * e1.dot(n); e1 /= np.linalg.norm(e1); e2 = np.cross(n, e1)
    d = (V - c) @ n
    s = np.sign(d[F])
    tri = F[(s.min(1) < 0) & (s.max(1) > 0)]
    pts = []
    for t in tri:
        for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
            if (d[a] < 0) != (d[b] < 0):
                w = d[a] / (d[a] - d[b]); pts.append(V[a] + w * (V[b] - V[a]))
    pts = np.array(pts) - c
    u, v = pts @ e1, pts @ e2
    ang, rr = np.arctan2(v, u), np.hypot(u, v)
    r = np.full(NA, np.nan)
    k = np.round(ang / (2 * np.pi / NA)).astype(int) % NA
    for i in range(NA):
        sel = rr[(k == i) & (rr > 20)]
        if len(sel):
            r[i] = sel.min()
    # direzioni senza punti: interpolazione circolare
    ok = ~np.isnan(r)
    if ok.sum() < NA:
        idx = np.arange(NA)
        r = np.interp(idx, np.r_[idx[ok] - NA, idx[ok], idx[ok] + NA], np.r_[r[ok], r[ok], r[ok]])
    return r, e1, e2


def perimetro(r):
    a = np.arange(NA) * 2 * np.pi / NA
    P = np.c_[r * np.cos(a), r * np.sin(a)]
    return float(np.linalg.norm(np.roll(P, -1, 0) - P, axis=1).sum())


def tubo(A, B, t0, t1, passo, avanti, rmax):
    """Sezioni perpendicolari all'asse A→B, da t0 a t1 (frazioni della lunghezza)."""
    asse = B - A; Lt = np.linalg.norm(asse); n = asse / Lt
    out = []
    for t in np.arange(t0, t1 + 1e-9, passo / Lt):
        c = A + t * asse
        r, e1, e2 = sezione(c, n, avanti)
        r = np.minimum(r, rmax)
        # direzioni anomale (il piano esce dalla pelle, es. coscia vicino all'inguine): raggio arrivato al massimo ammesso → interpolate dai vicini
        bad = r >= rmax - 0.5
        if bad.any() and (~bad).sum() >= 3:
            idx = np.arange(NA); ok = ~bad
            r = np.interp(idx, np.r_[idx[ok] - NA, idx[ok], idx[ok] + NA], np.r_[r[ok], r[ok], r[ok]])
        out.append({"t": round(float(t * Lt), 1), "r": [round(float(x), 1) for x in r]})
    return {"A": A.round(2).tolist(), "B": B.round(2).tolist(), "e1": e1.round(4).tolist(), "e2": e2.round(4).tolist(), "sez": out}


avanti = np.array([0.0, -1.0, 0.0])     # anteriore = y negativa
# coscia: da appena sotto l'anca al ginocchio; gamba: dal ginocchio a sopra i malleoli
coscia = tubo(C["anca_dx"], C["ginocchio_dx"], 0.12, 0.95, 12, avanti, 140)
gamba = tubo(C["ginocchio_dx"], C["caviglia_dx"], 0.04, 0.85, 12, avanti, 110)
# addome: asse verticale sul piano di simmetria, dal pube allo xifoide (repere stimati dalle altezze delle anche)
xm = (C["anca_dx"][0] + C["anca_sx"][0]) / 2
ym = (C["anca_dx"][1] + C["anca_sx"][1]) / 2
z_anca = C["anca_dx"][2]
A, B = np.array([xm, ym, z_anca + 10]), np.array([xm, ym, z_anca + 400])   # dalla piega inguinale (circa all'altezza delle anche) allo xifoide
addome = tubo(A, B, 0, 1, 15, avanti, 260)

def togli_spine(tb, k=1.2):
    """Raggi che crescono di colpo rispetto alla sezione vicina (verso il centro del tubo) = pelle di un'altra parte
    (braccia lungo i fianchi in cima all'addome, piede in fondo alla gamba): presi dalla sezione vicina."""
    S = tb["sez"]; m = len(S) // 2
    for sz in S:      # punte isolate in una direzione: mediana delle 5 direzioni vicine
        r = np.array(sz["r"]); w = np.stack([np.roll(r, d) for d in (-2, -1, 0, 1, 2)]); med = np.median(w, axis=0)
        sz["r"] = [round(float(x), 1) for x in np.where(r > 1.15 * med, med, r)]
    for ordine in (range(m + 1, len(S)), range(m - 1, -1, -1)):
        for i in ordine:
            j = i - 1 if i > m else i + 1
            r, r0 = S[i]["r"], S[j]["r"]
            S[i]["r"] = [min(x, round(k * y, 1)) for x, y in zip(r, r0)]
for tb in (coscia, gamba, addome):
    togli_spine(tb)

# circonferenze del modello come in ANSUR II
def circ_max(tb, da, a):
    return max(perimetro(np.array(s["r"])) for s in tb["sez"] if da <= s["t"] <= a)
Lc = np.linalg.norm(C["ginocchio_dx"] - C["anca_dx"])
mod = {
    "thighcircumference": circ_max(coscia, 0.12 * Lc, 0.30 * Lc),   # ANSUR: circonferenza massima della coscia, al solco gluteo
    "calfcircumference": circ_max(gamba, 0, 1e9),
}
# vita all'ombelico: disco L3-L4 (come nella pagina) ≈ 0,62 della distanza anca–xifoide: si usa la sezione più larga tra 0,45 e 0,75
sez_a = [(s, perimetro(np.array(s["r"]))) for s in addome["sez"] if 0.40 * 390 <= s["t"] <= 0.75 * 390]
s_vita, mod["waistcircumference"] = max(sez_a, key=lambda x: x[1])
rv = np.array(s_vita["r"])
mod["waistdepth"] = float(rv[0] + rv[NA // 2])
mod = {k: round(v, 1) for k, v in mod.items()}

# regressioni ANSUR II (log-log)
VAR = ["thighcircumference", "calfcircumference", "waistcircumference", "waistdepth"]
reg = {}
for sx, f in (("m", "ANSUR_II_MALE_Public.csv"), ("f", "ANSUR_II_FEMALE_Public.csv")):
    righe = list(csv.DictReader(open(ansur / f, encoding="latin-1")))
    W = np.array([float(r["weightkg"]) / 10 for r in righe]); H = np.array([float(r["stature"]) for r in righe])
    X = np.c_[np.ones(len(W)), np.log(W), np.log(H)]
    reg[sx] = {"n": len(righe), "peso_p1_p99": np.percentile(W, [1, 99]).round(1).tolist()}
    for v in VAR:
        y = np.log(np.array([float(r[v]) for r in righe]))
        c, *_ = np.linalg.lstsq(X, y, rcond=None); e = y - X @ c
        pes = W > 110
        reg[sx][v] = {"a": round(float(c[0]), 5), "b": round(float(c[1]), 5), "c": round(float(c[2]), 5), "sd": round(float(e.std()), 5)}
        print(f"{sx} {v:20} b={c[1]:.3f} c={c[2]:.3f} sd={e.std():.3f} R2={1 - e.var() / y.var():.2f} bias>110kg {np.expm1(e[pes].mean()) * 100 if pes.any() else 0:+.1f}%")
print("circonferenze del modello (mm):", mod)

out = {"coscia": coscia, "gamba": gamba, "addome": addome, "modello": mod, "ansur": reg, "NA": NA,
       "fonte": "BodyParts3D 4.0 FJ2810 (pelle); ANSUR II public data (US Army 2012, openlab.psu.edu/ansur2)"}
(src / "tessuti.json").write_text(json.dumps(out))
print(f"sezioni: coscia {len(coscia['sez'])}, gamba {len(gamba['sez'])}, addome {len(addome['sez'])}; scritto {src / 'tessuti.json'}")
