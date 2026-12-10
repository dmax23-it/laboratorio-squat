"""Assi del gomito e della prono-supinazione, aggiunti a centri.json.

Uso: python asse_gomito.py dati/ossa_sim   (dopo centri_articolari.py)

- gomito_asse_<lato>:       due punti (mediale, laterale) dell'asse di flessione = retta per i centri dei cerchi
                            adattati alle sezioni sagittali di troclea e capitello dell'omero
- avambraccio_asse_<lato>:  centro della testa del radio e centro della testa dell'ulna (asse della prono-supinazione)
Il destro si misura, il sinistro è lo specchio (scheletro simmetrico, stesso piano dei centri delle anche).
"""
import csv, json, pathlib, sys
import numpy as np

src = pathlib.Path(sys.argv[1])
righe = {r["nome"]: r["file"] for r in csv.DictReader(open(src / "elenco_ossa.csv"))}


def mesh(nome):
    V, F = [], []
    for l in open(src / "obj" / f"{righe[nome]}.obj"):
        if l.startswith("v "): V.append(list(map(float, l.split()[1:4])))
        elif l.startswith("f "): F.append([int(x.split("/")[0]) - 1 for x in l.split()[1:4]])
    return np.array(V), np.array(F)


def sezione(V, F, x):
    """Punti (y, z) dove la mesh taglia il piano sagittale x."""
    out = []
    for i, j in ((0, 1), (1, 2), (2, 0)):
        a, b = V[F[:, i]], V[F[:, j]]
        m = (a[:, 0] - x) * (b[:, 0] - x) < 0
        t = ((x - a[m, 0]) / (b[m, 0] - a[m, 0]))[:, None]
        out.append((a[m] + t * (b[m] - a[m]))[:, 1:])
    return np.vstack(out)


def cerchio(P):
    s = np.linalg.lstsq(np.c_[2 * P, np.ones(len(P))], (P ** 2).sum(1), rcond=None)[0]
    return s[:2], np.sqrt(s[2] + s[:2] @ s[:2])


H, FH = mesh("Right humerus")
R, _ = mesh("Right radius")
U, _ = mesh("Right ulna")
z0 = H[:, 2].min()
xr = R[R[:, 2] > R[:, 2].max() - 8][:, 0].mean()          # testa del radio: sotto il capitello
xu = H[np.abs(H[:, 2] - z0) < 1e-6][0, 0]                  # punto più basso della troclea (labbro mediale)
centri = []
for x in np.arange(xr - 2, xu + 2, 1.5):
    P = sezione(H, FH, x)
    P = P[P[:, 1] < P[:, 1].min() + 24]
    c = np.array([P[P[:, 1] < P[:, 1].min() + 12][:, 0].mean(), P[:, 1].min() + 11]); r = 11.0
    for _ in range(25):                                     # parte articolare: davanti e sotto, vicino al cerchio
        d = np.linalg.norm(P - c, axis=1)
        m = (np.abs(d - r) < 1.5) & (P[:, 1] < c[1] + 5) & (P[:, 0] < c[0] + 8)
        if m.sum() < 6: break
        c, r = cerchio(P[m])
    d = np.abs(np.linalg.norm(P[m] - c, axis=1) - r)
    if m.sum() >= 6 and 6 < r < 16 and d.mean() < 0.6:
        centri.append([x, *c, r, d.mean()])
        print(f"x {x:.1f}  centro y {c[0]:.1f} z {c[1]:.1f}  raggio {r:.1f}  errore {d.mean():.2f}  punti {m.sum()}")
Q = np.array(centri)[:, :3]
for _ in range(4):
    o = Q.mean(0); a = np.linalg.svd(Q - o)[2][0]
    e = np.linalg.norm((Q - o) - np.outer((Q - o) @ a, a), axis=1)
    if e.max() < 1.5: break
    Q = Q[e < max(1.5, np.median(e) * 2)]
a = a if a[0] > 0 else -a                                   # verso mediale
print(f"asse del gomito: {a.round(3)} per {o.round(1)}, scarto medio dei centri {e.mean():.2f} mm, {len(Q)} sezioni")
t = R[R[:, 2] > R[:, 2].max() - 8]; tr = (t.min(0) + t.max(0)) / 2
u = U[(U[:, 2] > U[:, 2].min() + 5) & (U[:, 2] < U[:, 2].min() + 12)]; tu = (u.min(0) + u.max(0)) / 2
print(f"asse prono-supinazione: testa radio {tr.round(1)}, testa ulna {tu.round(1)}")

f = src / "centri.json"
C = json.loads(f.read_text())
xm = (C["anca_dx"][0] + C["anca_sx"][0]) / 2
sp = lambda p: [2 * xm - p[0], p[1], p[2]]
G = [(o + 15 * a).tolist(), (o - 15 * a).tolist()]; A = [tr.tolist(), tu.tolist()]
C["gomito_asse_dx"], C["avambraccio_asse_dx"] = G, A
C["gomito_asse_sx"], C["avambraccio_asse_sx"] = [sp(p) for p in G], [sp(p) for p in A]
f.write_text(json.dumps(C, indent=1))
print("aggiornato", f)
