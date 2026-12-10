# Laboratorio squat e stacco 3D · 3D squat and deadlift lab

**Versione 0 · Version 0 (work in progress)**

👉 **Apri la pagina · Open the page: https://dmax23-it.github.io/laboratorio-squat/**

👉 **Stacco regular · Conventional deadlift: https://dmax23-it.github.io/laboratorio-squat/#stacco**

di / by **Lorenzo Di Maio** — personal trainer, powerlifter ([@dmax23](https://www.instagram.com/dmax23/))

[Italiano](#italiano) · [English](#english)

---

## Italiano

Uno scheletro 3D (ossa reali di BodyParts3D) che fa squat o stacco regular, nella stessa pagina. Si possono cambiare le regole delle articolazioni e vedere cosa succede: rollback e rotazione del ginocchio, sottoastragalica, mesopiede, limiti articolari, retroversione del bacino, larghezza dei piedi. Si possono anche aggiungere peso corporeo e bilanciere (high bar, low bar, front) e mettere il baricentro su un punto del piede.

Ci sono due modelli, A e B, con regole diverse e gli stessi comandi. Si possono vedere sovrapposti (B trasparente) oppure affiancati. Funziona anche dal telefono.

È un **modello didattico** e siamo alla **versione 0**: molti valori vengono dalla letteratura (le fonti sono nelle note in fondo alla pagina), altri sono stime dichiarate. Non sostituisce una valutazione.

### Cosa calcola
- **Ginocchio**: contatti femore-tibia precalcolati dalle mesh, asse di flessione sui condili, rotazione accoppiata (Johal 2005) e rapporto Insall-Salvati per la rotula.
- **Piede e caviglia**: catena chiusa con piede a terra, sottoastragalica sull'asse di Inman, mesopiede (Smith 2019), limite osseo della tibio-tarsica con lo spessore reale della cartilagine (Millington 2007).
- **Baricentro**: masse dei segmenti di de Leva 1996 (uomo/donna, peso corporeo) più il bilanciere. Braccia e scapole si adattano alla presa.
- **Equilibrio**: libero, oppure vincolato su un punto del piede. Il compenso si divide tra bacino, tronco, caviglia e braccia in percentuali regolabili.
- **Avvisi**: quando le impostazioni sono impossibili, la pagina spiega perché.

### Stacco regular
Si apre con il pulsante Stacco in alto. La sbarra è a terra e le braccia sono tese: cambiando curva lombare, curva dorsale o scapole la pagina ricalcola la partenza e mostra quanto contribuisce ognuna ad altezza delle anche, angoli e leva. È un modello geometrico: le leve sono distanze, non momenti. L'escursione delle scapole è una stima.

### Velocità, copioni e preset
La velocità di riproduzione va da 0,10× a 2×. Il movimento è un copione a righe (tempo e angoli): copioni e preset si salvano nel browser e si esportano o importano come file JSON. Il formato è descritto in [FORMATO_COPIONE.md](FORMATO_COPIONE.md), così anche altri programmi possono scrivere copioni.

### Contribuire
Consigli, correzioni anatomiche, fonti migliori e codice sono **benvenuti**. Apri una *issue* (anche solo per dire "questo valore è sbagliato, ecco la fonte") oppure una *pull request*. Vedi [CONTRIBUTING.md](CONTRIBUTING.md).

### Se lo usi
Se lo usi per reel, video, lezioni o articoli **mi fa piacere se mi citi**: "Laboratorio squat di Lorenzo Di Maio (@dmax23)" con il link a questo repository. Va sempre citato anche BodyParts3D (obbligatorio per licenza, vedi sotto).

---

## English

A 3D skeleton (real bone meshes from BodyParts3D) performing a squat or a conventional deadlift, on the same page. You can change the joint rules and see what happens: knee rollback and rotation, subtalar joint, midfoot, joint limits, posterior pelvic tilt, stance width. You can also add body mass and a barbell (high bar, low bar, front) and keep the centre of mass over a chosen point of the foot.

There are two models, A and B, with different rules and the same controls. You can overlay them (B as a ghost) or show them side by side. It also works on phones.

The interface is in Italian for now; an English version is a welcome contribution.

This is a **teaching model** at **version 0**. Many values come from the literature (sources are listed in the notes at the bottom of the page); others are declared estimates. It is not a clinical tool.

### What it computes
- **Knee**: femur-tibia contacts precomputed from the meshes, flexion axis through the condyles, coupled tibial rotation (Johal 2005), patellar tendon set by Insall-Salvati.
- **Foot and ankle**: closed chain with the foot on the floor, subtalar joint on Inman's axis, midfoot contribution (Smith 2019), bony talocrural limit using real cartilage thickness (Millington 2007).
- **Centre of mass**: de Leva 1996 segment parameters (male/female, body mass) plus the barbell. Arms and scapulae adapt to the bar position.
- **Balance**: free, or constrained over a point of the foot. The correction is shared between pelvis, trunk, ankle and arms by adjustable weights.
- **Warnings**: when settings are impossible, the page explains why.

### Conventional deadlift
Open it with the Stacco button at the top. The bar is on the floor and the arms are straight: change the lumbar curve, thoracic curve or scapulae and the page recomputes the start position and shows how much each one contributes to hip height, joint angles and lever arm. The model is geometric: lever arms are distances, not moments. The scapular range is an estimate.

### Speed, scripts and presets
Playback speed goes from 0.10× to 2×. The movement is a row-by-row script (time and joint angles): scripts and presets are saved in the browser and can be exported or imported as JSON files. The format is described in [FORMATO_COPIONE.md](FORMATO_COPIONE.md) (in Italian), so other programs can write scripts too.

### Contributing
Suggestions, anatomical corrections, better sources and code are **very welcome**. Open an *issue* (even just "this value is wrong, here is the source") or a *pull request*. See [CONTRIBUTING.md](CONTRIBUTING.md).

### If you use it
If you use it in reels, videos, classes or articles, **I'd appreciate a credit**: "3D squat lab by Lorenzo Di Maio (@dmax23)" with a link to this repository. BodyParts3D must always be credited too (required by its licence, see below).

---

## Struttura · Structure

| Percorso · Path | Cosa · What |
|---|---|
| `index.html` | pagina pronta, costruita · built page (generated, do not edit by hand) |
| `stacco.html` | rimanda allo stacco nella pagina unica · redirects to the deadlift |
| `FORMATO_COPIONE.md` | formato dei copioni e dei preset · script and preset file format |
| `pagina/laboratorio_modello.html` | struttura e stile della pagina · page template |
| `pagina/laboratorio.js` | tutta la logica: cinematica, baricentro, interfaccia · all the logic |
| `dati/ossa_sim/` | ossa BodyParts3D 4.0 (lato sinistro = specchio del destro) e centri articolari calcolati · bone meshes and computed joint data |
| `script/` | script Python per rigenerare dati e pagina, schermate di controllo · Python build and check scripts |

## Rigenerare la pagina · Rebuilding

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python -m playwright install chromium        # solo per le schermate · only for screenshots

# dopo aver modificato laboratorio.js o il modello · after editing the JS or template:
.venv/bin/python -I script/costruisci_visore.py dati/ossa_sim pagina/laboratorio_modello.html index.html

# dopo aver cambiato ossa o regole del ginocchio (~2 min) · after changing bones or knee rules:
.venv/bin/python -I script/centri_articolari.py dati/ossa_sim
.venv/bin/python -I script/asse_gomito.py dati/ossa_sim
.venv/bin/python -I script/cinematica_articolare.py dati/ossa_sim --simmetrico

# controlli · checks
.venv/bin/python -I script/screenshot_laboratorio.py index.html controlli v1
.venv/bin/python -I script/controlli_numerici.py index.html dati/ossa_sim 0.25 --preset Realistico
```

Da zero, con i dati originali · From scratch with the original data: download `isa_BP3D_4.0_obj_99.zip` and the `isa_*.txt` files from the [BodyParts3D site](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html) into `dati/bp3d_4.0/`, unzip into `dati/bp3d_4.0/estratto/`, then:

```bash
.venv/bin/python -I script/estrai_ossa.py dati/bp3d_4.0 dati/ossa
.venv/bin/python -I script/simmetrizza.py dati/ossa dati/ossa_sim
```

Coordinate BodyParts3D · coordinates: mm, z up, anterior = negative y, right side = negative x. Nella pagina · in the page: three.js (x, z, −y).

## Licenze · Licences

- **Codice · Code**: [MIT](LICENSE) © Lorenzo Di Maio.
- **Ossa · Bone meshes**: BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International ([licence](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)). Modifiche · changes: le ossa pari di sinistra sono lo specchio di quelle destre, vertici quantizzati nella pagina · left paired bones mirrored from the right, vertices quantised in the page. Vedi · see [DATI_LICENZA.md](DATI_LICENZA.md).
- **three.js** r128 (MIT), caricato da cdnjs · loaded from cdnjs.
