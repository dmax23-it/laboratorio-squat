"""Tabelle di cinematica articolare calcolate sul contatto reale tra le mesh.

Uso:  .venv/bin/python -I script/cinematica_articolare.py dati/ossa
Legge dati/ossa/centri.json (da centri_articolari.py) e ci aggiunge:

- ginocchio_<lato>: per ogni flessione f (0..150°, passo 2.5) la posa della tibia
  relativa al femore: rotazione di f attorno all'asse w (normale al piano della gamba)
  passante per il centro del ginocchio K, più una traslazione t(f) che
    * fa rotolare il femore indietro sulla tibia (rollback): 12 mm a 120°, lineare
    * mantiene la distanza minima femore–tibia uguale a quella in stazione eretta
  e la distanza D(f) anca–caviglia che ne risulta (serve all'IK).
- rotula_<lato>: per ogni f la rotazione g(f) della rotula attorno a w per K e la
  traslazione p(f), scelte così che la rotula resti alla stessa distanza dal femore
  della stazione eretta e il tendine rotuleo (apice rotula → tuberosità tibiale)
  resti lungo uguale.
- mandibola: angolo di chiusura attorno all'asse dei condili finché le arcate si toccano.
- spalla_<lato>: articolazione sterno-clavicolare, acromion-clavicolare, normale al
  piano della scapola (per il ritmo scapolo-omerale nella pagina).

Coordinate BodyParts3D (mm, z su, y anteriore negativo, destra a x negativa).
"""
import csv
import json, time, sys
import multiprocessing as mp
import sys
from pathlib import Path

import numpy as np
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation as Rot

src = Path(sys.argv[1])
C = json.loads((src / "centri.json").read_text())
righe = {r["nome"]: r["file"] for r in csv.DictReader(open(src / "elenco_ossa.csv", encoding="utf-8"))}


def V(nome):
    return np.array([list(map(float, l.split()[1:4])) for l in open(src / "obj" / f"{righe[nome]}.obj") if l.startswith("v ")])


def VF(nome):
    vs, fs = [], []
    for l in open(src / "obj" / f"{righe[nome]}.obj"):
        if l.startswith("v "):
            vs.append(list(map(float, l.split()[1:4])))
        elif l.startswith("f "):
            idx = [int(t.split("/")[0]) - 1 for t in l.split()[1:]]
            fs += [[idx[0], idx[k], idx[k + 1]] for k in range(1, len(idx) - 1)]
    return np.array(vs), np.array(fs)


def denso(Vv, F, maschera, n=5):
    """Punti campionati dentro i triangoli i cui vertici rispettano la maschera (passo ~1 mm)."""
    F = F[maschera[F].all(1)]
    bc = np.array([(i / n, j / n, 1 - i / n - j / n) for i in range(n + 1) for j in range(n + 1 - i)])
    T = Vv[F]                                   # (m,3,3)
    return np.einsum("bk,mkd->mbd", bc, T).reshape(-1, 3)


def unit(v):
    return v / np.linalg.norm(v)


def rot(axis, ang_deg, centro, P):
    R = Rot.from_rotvec(unit(axis) * np.radians(ang_deg)).as_matrix()
    return (P - centro) @ R.T + centro, R


FLEX = np.arange(0, 150.01, 10.0)  # la pagina interpola in mezzo (5° e 10° danno lo stesso risultato: verificato)
# Spazio articolare da mantenere (mm). None = quello della stazione eretta del dataset
# (circa 1 mm: il dataset non ha cartilagini né menischi). Con menischi/cartilagini
# visibili portarlo a valori anatomici, es. 5.0 e 4.0.
SPAZIO_FEMORE_TIBIA = 5.0    # JSW radiografico sano 4.8-5.7 mm (PMC2542509)
SPAZIO_ROTULA_FEMORE = 5.0   # cartilagine rotula + troclea
ROLLBACK_120 = 12.0  # mm, medio dei due condili (laterale ~22, mediale ~0: Johal 2005)
ROLLBACK_150 = 9.0   # mm in più da 120° a 150° (Johal 2005: mediale +9, laterale +10)
# rotazione interna della tibia sul femore (x1 = valore "realistico"): ~20° a 120°
# (Johal 2005, J Biomech 38:269), screw-home ~10° nei primi 20° (stima, Kim 2015 ~15-17°)
ROT_F = [0, 10, 20, 30, 60, 90, 120, 150]
ROT_G = [0, 6, 10, 12, 14, 16, 20, 25]
KR = [0.0, 0.5, 1.0]          # griglia rollback (x ROLLBACK)
SR = [0.0, 0.5, 1.0, 1.5]     # griglia rotazione (x ROT_G)
VV = [0, 1]                   # varo-valgo bloccato (contatto solo dove la distanza è minima) / libero
INSALL_SALVATI = 1.0          # tendine rotuleo / lunghezza rotula (normale 0.8-1.2, Insall & Salvati 1971)
PROCESSI = 4
if "--prova" in sys.argv:
    VV, KR, SR = [1], [0.5], [1.0]
VAR_FN = None


def _variante(args):
    return VAR_FN(*args)

SIMMETRICO = "--simmetrico" in sys.argv
TAB_DA = next((sys.argv[i + 1] for i, x in enumerate(sys.argv) if x == "--tabelle-da"), None)
x0 = (C["anca_dx"][0] + C["anca_sx"][0]) / 2
SP = np.array([-1.0, 1.0, 1.0])
spec_p = lambda P: [2 * x0 - P[0], P[1], P[2]]          # punto specchiato rispetto a x = x0
spec_v = lambda v: [-v[0], v[1], v[2]]                  # vettore specchiato
spec_rv = lambda rv: [rv[0], -rv[1], -rv[2]]            # rotazione specchiata (vettore assiale)


def specchia_tab(rows):
    out = []
    for r in rows:
        q = dict(r)
        if "rv" in q:
            q["rv"] = spec_rv(q["rv"])
        for k in ("t", "p"):
            if k in q:
                q[k] = spec_v(q[k])
        out.append(q)
    return out


for lato, L in (("dx", "Right"), ("sx", "Left")):
    if TAB_DA and lato == "dx":
        # tabelle della gamba destra già calcolate su ossa identiche (es. dati/ossa -> dati/ossa_sim)
        T0 = json.loads(Path(TAB_DA).read_text())
        assert all(T0[f"{j}_dx"] == C[f"{j}_dx"] for j in ("anca", "ginocchio", "caviglia", "punta", "tallone")), "centri diversi"
        for k in ("ginocchio_var_dx", "rotula_var_dx", "ginocchio_tab_dx", "rotula_tab_dx"):
            C[k] = T0[k]
        print("dx: tabelle copiate da", TAB_DA)
    if SIMMETRICO and lato == "sx":
        # scheletro simmetrico (script/simmetrizza.py): la gamba sinistra è lo specchio della destra
        Vd = C["ginocchio_var_dx"]
        mapg = lambda G: [[[specchia_tab(t) for t in r] for r in v] for v in G]
        C["ginocchio_var_sx"] = {**Vd, "perno": spec_p(Vd["perno"]), "asse": [-a for a in spec_v(Vd["asse"])], "centro": spec_p(Vd["centro"]), "tab": mapg(Vd["tab"])}
        C["rotula_var_sx"] = mapg(C["rotula_var_dx"])
        Td = C["ginocchio_tab_dx"]
        C["ginocchio_tab_sx"] = {**Td, "asse": [-a for a in spec_v(Td["asse"])], "centro": spec_p(Td["centro"]), "tab": specchia_tab(Td["tab"])}
        C["rotula_tab_sx"] = specchia_tab(C["rotula_tab_dx"])
        print("sx: tabelle ottenute specchiando la destra")
        continue
    H, K, A = (np.array(C[f"{j}_{lato}"]) for j in ("anca", "ginocchio", "caviglia"))
    pole = np.array(C[f"punta_{lato}"]) - np.array(C[f"tallone_{lato}"])
    pole[2] = 0
    pole = unit(pole)
    u = unit(H - A)
    v = unit(pole - pole.dot(u) * u)
    w = np.cross(u, v)

    (fem, Ff), (tib, Ft), (pat, Fp) = VF(f"{L} femur"), VF(f"{L} tibia"), VF(f"{L} patella")
    # Superfici articolari soltanto (le mesh a riposo si compenetrano un po' tra spine
    # tibiali e gola intercondilica), campionate fitte perché la mesh è molto ridotta.
    mediale = 1.0 if lato == "dx" else -1.0
    lat_x = lambda P: (P[:, 0] - K[0]) * mediale
    ztop = tib[:, 2].max()
    m_pi = (tib[:, 2] > ztop - 16) & (np.abs(lat_x(tib)) > 9) & (np.abs(lat_x(tib)) < 42)
    piatti = denso(tib, Ft, m_pi)
    piatti = piatti[piatti[:, 2] > np.percentile(piatti[:, 2], 35)]
    condili = denso(fem, Ff, (fem[:, 2] < K[2] + 15) & (np.abs(lat_x(fem)) > 7))
    tree_c = cKDTree(condili)
    g0 = tree_c.query(piatti)[0].min() if SPAZIO_FEMORE_TIBIA is None else SPAZIO_FEMORE_TIBIA
    tree_f = cKDTree(denso(fem, Ff, fem[:, 2] < K[2] + 75))
    patd = denso(pat, Fp, np.ones(len(pat), bool), n=3)
    patd = patd[tree_f.query(patd)[0] < 20]       # solo la faccia articolare (verso il femore)
    QB = dict(distance_upper_bound=30.0, workers=2)

    s = 1.0 if rot(w, 10, K, A[None])[0][0][1] > A[1] else -1.0

    zona = tib[(tib[:, 2] < K[2] - 35) & (tib[:, 2] > K[2] - 75)]
    tub = zona[zona[:, 1].argmin()]
    apice = pat[pat[:, 2].argmin()]
    Lp0 = np.linalg.norm(apice - tub)
    Lp = INSALL_SALVATI * np.ptp(pat[:, 2])   # tendine = rapporto x lunghezza della rotula
    gp0 = tree_f.query(patd)[0].min() if SPAZIO_ROTULA_FEMORE is None else SPAZIO_ROTULA_FEMORE

    Pm = piatti[lat_x(piatti) > 0].mean(0)          # centro del piatto mediale (perno)
    if TAB_DA and lato == "dx":
        C["ginocchio_var_dx"]["perno"] = Pm.tolist()
        continue
    lx_pi = lat_x(piatti)
    # asse di flessione anatomico: centri delle sfere adattate ai condili posteriori (asse
    # geometrico dei condili); verso concorde con l'asse del piano della gamba
    def sfera_ls(Pt):
        Am_ = np.c_[2 * Pt, np.ones(len(Pt))]
        sol = np.linalg.lstsq(Am_, (Pt ** 2).sum(1), rcond=None)[0]
        return sol[:3], float(np.sqrt(sol[3] + sol[:3] @ sol[:3]))
    post = denso(fem, Ff, (fem[:, 1] > K[1]) & (fem[:, 2] < K[2] + 20) & (fem[:, 2] > K[2] - 35) & (np.abs(lat_x(fem)) > 7))
    post = post[post[:, 1] > K[1] + 5]
    (cM, rM), (cL, rL) = sfera_ls(post[lat_x(post) > 0]), sfera_ls(post[lat_x(post) < 0])
    wa = unit(cL - cM)
    if wa @ w < 0:
        wa = -wa
    Kc = (cM + cL) / 2
    print(f"{lato}: condili posteriori, raggio mediale {rM:.1f} mm, laterale {rL:.1f} mm; asse anatomico a "
          f"{np.degrees(np.arccos(np.clip(wa @ w, -1, 1))):.1f}° dall'asse del piano della gamba")

    def radice(fun, x0, g, lo, hi, tol=0.003, passo=1.0):
        """x con fun(x) = g, fun decrescente. Secante partendo dalla soluzione precedente x0
        (pochi passi); se non converge, bisezione classica su [lo, hi]."""
        f0 = fun
        fun = lambda x: (lambda y: y if np.isfinite(y) else 1e3)(f0(x))   # fuori dal raggio di ricerca = lontano
        x1 = min(max(x0, lo), hi); f1 = fun(x1) - g
        if abs(f1) < tol:
            return x1
        x2 = min(max(x1 + (passo if f1 > 0 else -passo), lo), hi); f2 = fun(x2) - g
        for _ in range(10):
            if abs(f2) < tol:
                return x2
            if f2 == f1:
                break
            x3 = min(max(x2 - f2 * (x2 - x1) / (f2 - f1), lo), hi)
            x1, f1, x2, f2 = x2, f2, x3, fun(x3) - g
        a_, b_ = lo, hi
        for _ in range(20):
            m = (a_ + b_) / 2
            if fun(m) > g:
                a_ = m
            else:
                b_ = m
        return (a_ + b_) / 2

    VM = [6.0]

    def vicini(P, dirz, x0, albero):
        """Sottoinsieme dei punti che possono toccare (vicini al contatto attorno a x0).
        Al primo angolo, senza una soluzione precedente, li tiene tutti."""
        if VM[0] > 1e6:
            return P
        d = albero.query(P + x0 * dirz, **QB)[0]
        d[~np.isfinite(d)] = 1e9
        margine = VM[0]
        return P[d < np.min(d) + margine]

    def variante(kr, sr, vv):
      tab_g, tab_p = [], []
      sv_prev, b_prev, v_prev, r_prev, m_prev = 0.0, 0.0, 0.0, 0.0, 0.0
      for f in FLEX:
        VM[0] = 1e9 if f == FLEX[0] else 6.0
        # --- tibia relativa al femore: flessione, rotazione assiale sul perno mediale,
        #     rollback, poi contatto sui piatti ---
        _, R1 = rot(wa, s * f, Kc, piatti[:1])
        lung = R1 @ np.array([0, 0, 1.0])
        lung = unit(lung - lung.dot(wa) * wa)
        th = sr * np.interp(f, ROT_F, ROT_G)
        R2 = Rot.from_rotvec(lung * np.radians(mediale * th)).as_matrix()
        pv = R1 @ (Pm - Kc) + Kc
        tr0 = lambda P: ((P - Kc) @ R1.T + Kc - pv) @ R2.T + pv
        ant = R2 @ R1 @ np.array([0, -1.0, 0])
        ant = unit(ant - ant.dot(lung) * lung)
        a = kr * (ROLLBACK_120 * min(f, 120) / 120 + ROLLBACK_150 * max(0, f - 120) / 30)
        pi_r = tr0(piatti)
        c3 = tr0(K[None])[0]

        def contatto_v(v, b0, finale=True):
            # varo-valgo v (gradi) attorno all'asse antero-posteriore della tibia, poi
            # contatto (distanza minima g0) lungo l'asse lungo; restituisce b, R3, ln, gap mediale e laterale
            R3 = Rot.from_rotvec(ant * np.radians(v)).as_matrix()
            P = (pi_r - c3) @ R3.T + c3 + a * ant
            ln = R3 @ lung
            if finale:
                Pm_, Pl_ = P[lx_pi > 0], P[lx_pi < 0]
                Sm, Sl = vicini(Pm_, ln, b0, tree_c), vicini(Pl_, ln, b0, tree_c)
                Ps = np.vstack([Sm, Sl])
            else:
                Ps = vicini(P, ln, b0, tree_c)
            b = radice(lambda x: tree_c.query(Ps + x * ln, **QB)[0].min(), b0, g0, -30.0, 30.0)
            if not finale:
                return b, R3, ln, None, None
            return b, R3, ln, tree_c.query(Sm + b * ln, **QB)[0].min(), tree_c.query(Sl + b * ln, **QB)[0].min()

        v = 0.0
        if vv:      # varo-valgo libero: entrambi i compartimenti allo stesso spazio (secante dal valore precedente)
            stato = {"b": b_prev}

            def sbil(v):
                r = contatto_v(v, stato["b"])
                stato["b"] = r[0]
                return r[3] - r[4]        # mediale - laterale: decresce con v? lo gestisce radice col segno
            # radice vuole funzione decrescente: verifico il verso sul valore precedente
            e0, e1 = sbil(v_prev), sbil(v_prev + 0.5)
            segno_f = 1.0 if e1 < e0 else -1.0
            v = radice(lambda x: segno_f * sbil(x), v_prev, 0.0, -15.0, 15.0, tol=0.01, passo=0.5)
            v_prev = v
        b, R3, ln, g_med, g_lat = contatto_v(v, b_prev)
        b_prev = b
        tr = a * ant + b * ln
        trasf = lambda P: (tr0(P) - c3) @ R3.T + c3 + tr
        Rt = R3 @ R2 @ R1
        tK = trasf(K[None])[0] - K                  # x' = Rt (x-K) + K + tK
        A_f = trasf(A[None])[0]
        # segno: + = varo (la tibia distale va verso mediale)
        A0 = tr0(A[None])[0] + a * ant + b * ln
        varo = float(np.sign((A_f - A0)[0] * mediale) * abs(v)) if v else 0.0
        tab_g.append({"f": float(f), "rv": Rot.from_matrix(Rt).as_rotvec().round(6).tolist(),
                      "t": tK.round(3).tolist(), "D": float(np.linalg.norm(H - A_f)), "rot": round(float(th), 2),
                      "varo": round(varo, 2), "gap_m": round(float(g_med), 2), "gap_l": round(float(g_lat), 2)})

        # --- rotula: rotazione fissa 0.7 f; traslazione che rispetta contatto e tendine ---
        tub_f = trasf(tub[None])[0]
        gam = 0.7 * f
        P1, _ = rot(wa, s * gam, Kc, patd)
        ap1 = rot(wa, s * gam, Kc, apice[None])[0][0]
        rad_d = unit(K - P1.mean(0))
        rad_d = unit(rad_d - rad_d.dot(wa) * wa)
        tan_d = np.cross(wa, rad_d)
        # scorrimento medio-laterale lungo l'asse dei condili: la rotula si incastra dove scende
        # più a fondo nella troclea / gola intercondilica (contatto radiale massimo). In estensione
        # resta dove la mette il dataset; entra nella troclea tra 0 e 30° di flessione.
        def contatto_m(m, sv, r0):
            Pv = vicini(P1 + m * wa + sv * tan_d, rad_d, r0, tree_f)
            return radice(lambda x: tree_f.query(Pv + x * rad_d, **QB)[0].min(), r0, gp0, -25.0, 40.0)
        # massimo di r(m): griglia larga solo al primo angolo, poi sezione aurea attorno al valore precedente
        if f == FLEX[0]:
            ms = np.linspace(-14, 14, 15)
            rs = [contatto_m(m, sv_prev, r_prev) for m in ms]
            k0 = int(np.argmax(rs))
            a_, b_ = ms[max(0, k0 - 1)], ms[min(len(ms) - 1, k0 + 1)]
        else:
            a_, b_ = m_prev - 4.0, m_prev + 4.0
        for _ in range(9):                       # sezione aurea sul massimo
            c1, c2 = b_ - 0.618 * (b_ - a_), a_ + 0.618 * (b_ - a_)
            if contatto_m(c1, sv_prev, r_prev) > contatto_m(c2, sv_prev, r_prev):
                b_ = c2
            else:
                a_ = c1
        peso_m = np.clip(f / 30.0, 0, 1)
        peso_m = peso_m * peso_m * (3 - 2 * peso_m)
        m_opt = (a_ + b_) / 2
        m_prev = m_opt
        m_ml = float(peso_m * m_opt)
        P1 = P1 + m_ml * wa
        ap1 = ap1 + m_ml * wa

        def contatto(sv):
            Pv = vicini(P1 + sv * tan_d, rad_d, r_prev, tree_f)
            return radice(lambda x: tree_f.query(Pv + x * rad_d, **QB)[0].min(), r_prev, gp0, -25.0, 40.0)

        def err(sv):
            r = contatto(sv)
            return np.linalg.norm(ap1 + sv * tan_d + r * rad_d - tub_f) - Lp, r

        if f == FLEX[0]:     # primo angolo: ricerca larga del ramo giusto, come prima
            cand = np.linspace(-30, 30, 61)
            errs = [err(c)[0] for c in cand]
            sv = cand[int(np.argmin(np.abs(errs)))]
            for i in range(len(cand) - 1):
                if errs[i] * errs[i + 1] <= 0:
                    sv = (cand[i] + cand[i + 1]) / 2
                    break
        else:
            sv = sv_prev
        # err cresce o cala con sv: secante sul ramo vicino al valore precedente
        e0, e1 = err(sv)[0], err(sv + 0.5)[0]
        sg = 1.0 if e1 < e0 else -1.0
        sv = radice(lambda x: sg * err(x)[0], sv, 0.0, sv - 15, sv + 15, tol=0.01, passo=0.5)
        sv_prev = sv
        e, r = err(sv)
        r_prev = r
        tab_p.append({"f": float(f), "g": float(gam), "p": (m_ml * wa + sv * tan_d + r * rad_d).round(3).tolist(), "ml": round(m_ml, 2), "ml_opt": round(float(m_opt), 2), "err_tendine": round(float(e), 2)})
      return tab_g, tab_p

    t0 = time.time()
    VAR_FN = variante
    compiti = [(v, i, j) for v in range(len(VV)) for i in range(len(KR)) for j in range(len(SR))]
    with mp.get_context("fork").Pool(PROCESSI) as pool:
        ris = {}
        for (v, i, j), r in zip(compiti, pool.imap(_variante, [(KR[i], SR[j], VV[v]) for v, i, j in compiti])):
            ris[v, i, j] = r
            print(f"  {lato} varo-valgo {'libero' if VV[v] else 'bloccato'} rollback x{KR[i]} rotazione x{SR[j]}: fatto ({time.time() - t0:.0f} s)", flush=True)
    griglia_g = [[[ris[v, i, j][0] for j in range(len(SR))] for i in range(len(KR))] for v in range(len(VV))]
    griglia_p = [[[ris[v, i, j][1] for j in range(len(SR))] for i in range(len(KR))] for v in range(len(VV))]
    C[f"ginocchio_var_{lato}"] = {"perno": Pm.tolist(), "asse": wa.tolist(), "centro": Kc.tolist(), "segno": s, "v": VV, "k": KR, "s": SR, "tab": griglia_g}
    C[f"rotula_var_{lato}"] = griglia_p
    print(f"  {lato}: tendine rotuleo del dataset {Lp0:.1f} mm, usato {Lp:.1f} mm (Insall-Salvati {INSALL_SALVATI})")
    tab_g, tab_p = griglia_g[0][-1][0], griglia_p[0][-1][0]
    C[f"ginocchio_tab_{lato}"] = {"asse": wa.tolist(), "centro": Kc.tolist(), "segno": s, "tab": tab_g}
    C[f"rotula_tab_{lato}"] = tab_p
    print(f"{lato}: spazio piatti-condili a riposo {g0:.2f} mm, rotula-femore {gp0:.2f} mm, tendine rotuleo {Lp:.1f} mm")
    for k in [i for i, r in enumerate(tab_g) if r["f"] in (0, 30, 60, 90, 120, 125, 150)]:
        g, p = tab_g[k], tab_p[k]
        print(f"   f {g['f']:5.1f}  D {g['D']:.1f}  t {np.round(g['t'], 1)}  rotula sposta {np.round(p['p'], 1)}  errore tendine {p['err_tendine']} mm")

# --- mandibola: chiusura attorno all'asse dei condili ---
man, mx = V("Mandible"), np.vstack([V("Right maxilla"), V("Left maxilla")])
top = man[man[:, 2] > man[:, 2].max() - 15]
cd = top[top[:, 0] < 0][top[top[:, 0] < 0][:, 2].argmax()]
cs = top[top[:, 0] > 0][top[top[:, 0] > 0][:, 2].argmax()]
asse = unit(cs - cd)
centro = (cd + cs) / 2
tree_m = cKDTree(mx)
ant = man[man[:, 1] < man[:, 1].min() + 25]      # parte anteriore (denti/arco)
s = 1.0 if rot(asse, 5, centro, ant)[0][:, 2].mean() > ant[:, 2].mean() else -1.0
ang = 0.0
for a in np.arange(0, 15.01, 0.1):
    d = tree_m.query(rot(asse, s * a, centro, man)[0])[0].min()
    if d < 0.6:
        break
    ang = a
C["mandibola"] = {"centro": centro.tolist(), "asse": asse.tolist(), "angolo": float(s * ang)}
print(f"mandibola: chiusura {ang:.1f}° (distanza minima dalla mascella a riposo {tree_m.query(man)[0].min():.1f} mm)")

# --- cingolo scapolare ---
for lato, L in (("dx", "Right"), ("sx", "Left")):
    cl, sc = V(f"{L} clavicle"), V(f"{L} scapula")
    sterno = cl[np.abs(cl[:, 0]).argmin()]
    acromio = cl[np.abs(cl[:, 0]).argmax()]
    c0 = sc.mean(0)
    _, _, vt = np.linalg.svd(sc - c0)
    n = vt[2]
    ang_inf = sc[sc[:, 2].argmin()]
    # verso: rotazione positiva porta l'angolo inferiore lateralmente
    p2 = rot(n, 10, acromio, ang_inf[None])[0][0]
    if abs(p2[0]) < abs(ang_inf[0]):
        n = -n
    C[f"cingolo_{lato}"] = {"sc": sterno.tolist(), "ac": acromio.tolist(), "normale_scapola": n.tolist()}
    print(f"cingolo {lato}: SC {sterno.round(0)}  AC {acromio.round(0)}  clavicola {np.linalg.norm(acromio - sterno):.0f} mm")

# --- caviglia: spazio tibia/astragalo in stazione eretta (serve alla pagina per
# portarlo a SPAZIO_CAVIGLIA sollevando la tibia lungo il suo asse) ---
for lato, L in (("dx", "Right"), ("sx", "Left")):
    (tal, Fa), (tib, Ft) = VF(f"{L} talus"), VF(f"{L} tibia")
    cup = denso(tal, Fa, tal[:, 2] > tal[:, 2].max() - 12)
    pla = denso(tib, Ft, tib[:, 2] < tib[:, 2].min() + 25)
    g = float(cKDTree(cup).query(pla)[0].min())
    C[f"spazio_caviglia_riposo_{lato}"] = g
    print(f"caviglia {lato}: spazio tibia-astragalo a riposo {g:.2f} mm")

json.dump(C, open(src / "centri.json", "w"), indent=1)
print("aggiornato", src / "centri.json")
