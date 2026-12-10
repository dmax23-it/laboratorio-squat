"""Controlli numerici automatici dello scheletro articolato (prima del controllo visivo).

Uso:  .venv/bin/python -I script/controlli_numerici.py pagina/squat.html dati/ossa [passo_s]
      .venv/bin/python -I script/controlli_numerici.py pagina/laboratorio.html dati/ossa 0.25 --preset Realistico

Apre la pagina, la porta a vari istanti del copione, legge la posa di ogni segmento
e misura sulle mesh vere:
- compenetrazioni tra coppie di ossa (punti di A dentro B, profondità massima)
- spazi articolari (distanza minima tra superfici) per ginocchio, rotula, anca, caviglia, spalla
- lunghezza del tendine rotuleo (apice rotula -> tuberosità tibiale) rispetto alla stazione eretta
- simmetria destra/sinistra degli angoli misurati e ginocchio rispetto alla punta del piede
Stampa una tabella con OK / ATTENZIONE e salva il dettaglio in controlli/numerici.json.
"""
import asyncio
import csv
import json
import pathlib
import sys

import numpy as np
from playwright.async_api import async_playwright
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot

# opzione --preset Nome: nel laboratorio imposta il modello A su quel preset
ARGS = [a for a in sys.argv[1:] if not a.startswith("--")]
PRESET = next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == "--preset"), None)
IMPOSTA = next((sys.argv[i + 1] for i, a in enumerate(sys.argv) if a == "--imposta"), None)   # JSON di regole per A
ARGS = [a for a in ARGS if a not in (PRESET, IMPOSTA)]
PAGE, SRC = ARGS[0], pathlib.Path(ARGS[1])
PASSO = float(ARGS[2]) if len(ARGS) > 2 else 0.25

# soglie
SOGLIA_COMPENETRAZIONE = 1.0   # mm di profondità
SPAZIO_ATTESO = {"femore-tibia": 5.0, "rotula-femore": 5.0, "caviglia": 2.3}
TOLL_SPAZIO = 1.5              # mm
TOLL_TENDINE = 1.5             # mm
TOLL_SIMMETRIA = 3.0           # gradi (il dataset ha gambe diverse di ~0.5 mm)
TOLL_GINOCCHIO_PUNTA = 10.0    # gradi


async def leggi_pagina():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        pg = await b.new_page(viewport={"width": 900, "height": 700})
        await pg.goto(pathlib.Path(PAGE).resolve().as_uri())
        await pg.wait_for_function("window.squat !== undefined", timeout=60000)
        await pg.evaluate("squat.inPlay(false)")
        if PRESET:
            await pg.evaluate(f"squat.modo('A'); squat.preset('A', '{PRESET}')")
        if IMPOSTA:
            await pg.evaluate(f"squat.imposta('A', {IMPOSTA})")
        centro = await pg.evaluate("squat.centro")
        segmenti = await pg.evaluate("squat.segmenti()")
        fine = await pg.evaluate("squat.chiavi().slice(-1)[0].t")
        pose = []
        for t in np.arange(0, fine / 2 + 1e-6, PASSO):      # discesa fino al fondo (simmetrica la risalita)
            await pg.evaluate(f"squat.vaiA({t})")
            pose.append({"t": round(float(t), 2),
                         "M": await pg.evaluate("squat.matrici()"),
                         "misure": await pg.evaluate("JSON.parse(JSON.stringify(squat.misure))")})
        await b.close()
    return centro, segmenti, pose


def leggi_obj(fj, centro):
    vs, fs = [], []
    for l in open(SRC / "obj" / f"{fj}.obj"):
        if l.startswith("v "):
            vs.append(list(map(float, l.split()[1:4])))
        elif l.startswith("f "):
            idx = [int(t.split("/")[0]) - 1 for t in l.split()[1:]]
            fs += [[idx[0], idx[k], idx[k + 1]] for k in range(1, len(idx) - 1)]
    v = np.array(vs)
    v3 = np.c_[v[:, 0] - centro[0], v[:, 2] - centro[2], -(v[:, 1] - centro[1])]   # come la pagina
    return v3, np.array(fs)


def campiona(V, F, n=3):
    bc = np.array([(i / n, j / n, 1 - i / n - j / n) for i in range(n + 1) for j in range(n + 1 - i)])
    return np.einsum("bk,mkd->mbd", bc, V[F]).reshape(-1, 3)


def dentro(P, V, F):
    """Punti di P dentro la mesh chiusa (V,F): parità delle intersezioni di un raggio
    diretto lungo (1,1,1). Considera solo i triangoli che il raggio può incontrare."""
    lo, hi = V.min(0) - 1, V.max(0) + 1
    cand = np.where(((P > lo) & (P < hi)).all(1))[0]
    res = np.zeros(len(P), bool)
    if len(cand) == 0:
        return res
    plo = P[cand].min(0)
    F = F[(V[F].max(1) >= plo).all(1)]           # il raggio va verso + su tutti gli assi
    d = np.array([0.5773, 0.5774, 0.5775])
    v0, e1, e2 = V[F[:, 0]], V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]
    h = np.cross(d, e2)
    a = (e1 * h).sum(1)
    ok = np.abs(a) > 1e-12
    v0, e1, e2, h, a = v0[ok], e1[ok], e2[ok], h[ok], a[ok]
    f = 1 / a
    for i in range(0, len(cand), 400):
        idx = cand[i:i + 400]
        s = P[idx][:, None, :] - v0[None]
        u = f * (s * h).sum(2)
        q = np.cross(s, e1)
        v = f * (q @ d)
        t = f * (q * e2[None]).sum(2)
        hit = (u >= 0) & (u <= 1) & (v >= 0) & (u + v <= 1) & (t > 1e-9)
        res[idx] = hit.sum(1) % 2 == 1
    return res


def trasforma(V, M):
    M = np.array(M).reshape(4, 4).T            # three salva in colonna
    return V @ M[:3, :3].T + M[:3, 3]


def main():
    centro, segmenti, pose = asyncio.run(leggi_pagina())
    nomi = {r["file"]: r["nome"] for r in csv.DictReader(open(SRC / "elenco_ossa.csv", encoding="utf-8"))}
    C = json.loads((SRC / "centri.json").read_text())
    seg_di = {fj: s for s, fl in segmenti.items() for fj in fl}
    per_nome = {v: k for k, v in nomi.items()}

    cache = {}

    def osso(nome):
        if nome not in cache:
            V, F = leggi_obj(per_nome[nome], centro)
            if nome == "Mandible" and "mandibola" in C:          # come nella pagina
                mb = C["mandibola"]
                asse = np.array([mb["asse"][0], mb["asse"][2], -mb["asse"][1]])
                c = np.array([mb["centro"][0] - centro[0], mb["centro"][2] - centro[2], -(mb["centro"][1] - centro[1])])
                R = Rot.from_rotvec(asse / np.linalg.norm(asse) * np.radians(mb["angolo"])).as_matrix()
                V = (V - c) @ R.T + c
            cache[nome] = (V, F, campiona(V, F))
        return cache[nome]

    def posato(nome, M):
        V, F, S = osso(nome)
        m = M[seg_di[per_nome[nome]]]
        return trasforma(V, m), F, trasforma(S, m)

    # coppie: (etichetta, A, B, tipo) tipo = spazio atteso o None (solo collisione)
    coppie = []
    for lato, L in (("dx", "Right"), ("sx", "Left")):
        coppie += [
            (f"femore-tibia {lato}", f"{L} femur", f"{L} tibia", "femore-tibia"),
            (f"rotula-femore {lato}", f"{L} patella", f"{L} femur", "rotula-femore"),
            (f"rotula-tibia {lato}", f"{L} patella", f"{L} tibia", None),
            (f"femore-anca {lato}", f"{L} femur", f"{L} hip bone", "spazio"),
            (f"tibia-astragalo {lato}", f"{L} tibia", f"{L} talus", "caviglia"),
            (f"astragalo-calcagno {lato}", f"{L} talus", f"{L} calcaneus", None),
            (f"astragalo-navicolare {lato}", f"{L} talus", f"Navicular bone of {L.lower()} foot", None),
            (f"calcagno-cuboide {lato}", f"{L} calcaneus", f"{L} cuboid bone", None),
            (f"navicolare-cuneiforme {lato}", f"Navicular bone of {L.lower()} foot", f"{L} medial cuneiform bone", None),
            (f"perone-astragalo {lato}", f"{L} fibula", f"{L} talus", "spazio"),
            (f"omero-scapola {lato}", f"{L} humerus", f"{L} scapula", "spazio"),
            (f"omero-clavicola {lato}", f"{L} humerus", f"{L} clavicle", None),
            (f"femore-perone {lato}", f"{L} femur", f"{L} fibula", None),
            (f"omero-coste {lato}", f"{L} humerus", f"{L} fifth rib", None),
            (f"radio-femore {lato}", f"{L} radius", f"{L} femur", None),
            (f"ulna-femore {lato}", f"{L} ulna", f"{L} femur", None),
        ]
    coppie.append(("mandibola-mascella", "Mandible", "Right maxilla", None))

    # punti per il tendine rotuleo (a riposo, poi seguono le ossa)
    tend = {}
    for lato, L in (("dx", "Right"), ("sx", "Left")):
        Vp = osso(f"{L} patella")[0]
        Vt = osso(f"{L} tibia")[0]
        K = np.array(C[f"ginocchio_{lato}"])
        Ky = K[2] - centro[2]
        zona = np.where((Vt[:, 1] < Ky - 35) & (Vt[:, 1] > Ky - 75))[0]
        tend[lato] = (int(Vp[:, 1].argmin()), int(zona[Vt[zona, 2].argmax()]))   # apice; più anteriore (+z)

    # piatti tibiali divisi per compartimento (a riposo, poi seguono la tibia)
    piatti = {}
    for lato, L in (("dx", "Right"), ("sx", "Left")):
        Vt, Ft, St = osso(f"{L} tibia")
        Kx = C[f"ginocchio_{lato}"][0] - centro[0]
        med = 1.0 if lato == "dx" else -1.0
        top = St[:, 1].max()
        lx = (St[:, 0] - Kx) * med
        sel = (St[:, 1] > top - 16) & (np.abs(lx) > 9) & (np.abs(lx) < 42)
        piatti[lato] = (np.where(sel & (lx > 0))[0], np.where(sel & (lx < 0))[0])

    risultati = []
    L0 = {}
    for posa in pose:
        M, riga = posa["M"], {"t": posa["t"], "voci": []}
        for et, a, b, tipo in coppie:
            Pa, Fa, Sa = posato(a, M)
            Pb, Fb, Sb = posato(b, M)
            prova = np.vstack([Pa, Pa[Fa].mean(1)])  # vertici + baricentri
            ins = dentro(prova, Pb, Fb)
            prof = 0.0
            if ins.any():
                prof = float(cKDTree(Sb).query(prova[ins])[0].max())
            dmin = float(cKDTree(Sb).query(Sa)[0].min()) if not ins.any() else 0.0
            stato = "OK"
            note = ""
            if prof > SOGLIA_COMPENETRAZIONE:
                stato, note = "ATTENZIONE", f"compenetrazione {prof:.1f} mm ({ins.sum()} punti)"
            elif tipo in SPAZIO_ATTESO and abs(dmin - SPAZIO_ATTESO[tipo]) > TOLL_SPAZIO and not ins.any():
                stato, note = "ATTENZIONE", f"spazio {dmin:.1f} mm, atteso {SPAZIO_ATTESO[tipo]:.0f}"
            riga["voci"].append({"coppia": et, "dist_min": round(dmin, 2), "compenetrazione": round(prof, 2),
                                 "punti_dentro": int(ins.sum()), "stato": stato, "note": note})
        for lato, L in (("dx", "Right"), ("sx", "Left")):
            St = posato(f"{L} tibia", M)[2]
            tf = cKDTree(posato(f"{L} femur", M)[2])
            for nome_c, idx in zip(("mediale", "laterale"), piatti[lato]):
                d = float(tf.query(St[idx])[0].min())
                ok = abs(d - SPAZIO_ATTESO["femore-tibia"]) <= TOLL_SPAZIO
                riga["voci"].append({"coppia": f"femore-tibia {nome_c} {lato}", "dist_min": round(d, 2), "compenetrazione": 0.0,
                                     "punti_dentro": 0, "stato": "OK" if ok else "ATTENZIONE",
                                     "note": "" if ok else f"compartimento {nome_c} a {d:.1f} mm, atteso 5"})
        for lato, L in (("dx", "Right"), ("sx", "Left")):
            ia, it = tend[lato]
            pa = posato(f"{L} patella", M)[0][ia]
            pt = posato(f"{L} tibia", M)[0][it]
            lt = float(np.linalg.norm(pa - pt))
            L0.setdefault(lato, lt)
            d = lt - L0[lato]
            riga["voci"].append({"coppia": f"tendine rotuleo {lato}", "lunghezza": round(lt, 1), "variazione": round(d, 1),
                                 "stato": "OK" if abs(d) <= TOLL_TENDINE else "ATTENZIONE",
                                 "note": "" if abs(d) <= TOLL_TENDINE else f"varia di {d:+.1f} mm"})
        m = posa["misure"]
        for k in ("caviglia", "ginocchio", "anca"):
            d = abs(m["dx"][k] - m["sx"][k])
            riga["voci"].append({"coppia": f"simmetria {k}", "diff": round(d, 2),
                                 "stato": "OK" if d <= TOLL_SIMMETRIA else "ATTENZIONE",
                                 "note": "" if d <= TOLL_SIMMETRIA else f"dx {m['dx'][k]:.1f}° sx {m['sx'][k]:.1f}°"})
        for lato in ("dx", "sx"):
            if m[lato]["ginocchio"] < 20:          # a ginocchio quasi esteso l'angolo non ha senso
                continue
            a = m[lato]["ginocchio_vs_punta"]
            riga["voci"].append({"coppia": f"ginocchio-punta {lato}", "angolo": round(a, 1),
                                 "stato": "OK" if abs(a) <= TOLL_GINOCCHIO_PUNTA else "ATTENZIONE",
                                 "note": "" if abs(a) <= TOLL_GINOCCHIO_PUNTA else f"{a:+.1f}°"})
            if m[lato]["distacco_anca"] > 2.0:
                riga["voci"].append({"coppia": f"anca raggiungibile {lato}", "stato": "ATTENZIONE",
                                     "note": f"anca staccata di {m[lato]['distacco_anca']:.1f} mm"})
        riga["misure"] = m
        risultati.append(riga)

    # stampa
    print(f"{'t':>5}  {'ginocchio':>9}  {'anca':>5}  problemi")
    for r in risultati:
        prob = [f"{v['coppia']}: {v['note']}" for v in r["voci"] if v["stato"] != "OK"]
        print(f"{r['t']:5.2f}  {r['misure']['dx']['ginocchio']:9.1f}  {r['misure']['dx']['anca']:5.1f}  " + ("; ".join(prob) or "nessuno"))
    fondo = risultati[-1]
    print("\nIn fondo allo squat (distanze minime, mm):")
    for v in fondo["voci"]:
        if "dist_min" in v:
            print(f"  {v['coppia']:22s} dist {v['dist_min']:6.2f}  compenetrazione {v['compenetrazione']:5.2f} ({v['punti_dentro']} punti)  {v['stato']}")
        elif "lunghezza" in v:
            print(f"  {v['coppia']:22s} {v['lunghezza']} mm ({v['variazione']:+.1f})  {v['stato']}")
    n_att = sum(v["stato"] != "OK" for r in risultati for v in r["voci"])
    print(f"\nTotale segnalazioni: {n_att}")
    out = pathlib.Path("controlli") / "numerici.json"
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(risultati, indent=1, ensure_ascii=False))
    print("dettaglio in", out)


main()
