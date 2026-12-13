# Progetto: animazioni anatomiche 3D per reel

## 12 dicembre 2026 — audit del risolutore statico dello stacco

Il prototipo statico/dinamico è stato auditato e riportato alla base stabile:
non è collegato al playback e non va presentato come motore concluso. Il
prototipo precedente usava una relazione arbitraria tra ginocchio e tronco,
non imponeva la quota della sbarra come residuo geometrico e aveva un fallback
che mostrava comunque la posa meno peggiore anche con la presa incompatibile.
La riscrittura corretta dovrà prima trovare una posa di partenza valida a
quota zero, fissare la coordinata sagittale iniziale della sbarra, chiudere
separatamente entrambe le mani con lunghezze rigide e scartare ogni candidato
incompatibile; solo dopo potrà interpolare pose statiche già valide. Lo stile
più squat/hip hinge resta una preferenza tra soluzioni compatibili, non una
formula anatomica inventata.

## 12 dicembre 2026 — primo nucleo di chiusura rigida

Nel ramo `motore-stacco-statico` il fallback a griglia è stato rimosso. Per
ogni ginocchio candidato il tronco viene chiuso con bisezione sulla presa; la
funzione obiettivo usa il massimo errore tra mano destra e sinistra. Un
candidato non compatibile resta invalido e non viene mostrato come soluzione.
Il playback della pagina resta sul motore precedente finché il pre-calcolo di
tutte le righe statiche non supera il test completo di tempo, presa, quota e
controllo visivo.

Il collegamento è stato poi aggiunto: al caricamento del copione dello stacco
le righe vengono pre-calcolate in `STATICO`; `vaiA()` interpola soltanto le
pose valide e le applica senza richiamare la ricerca geometrica a ogni frame.
Se una riga non è valida, quella posa non viene applicata.

## 12 dicembre 2026 — nuovo ramo motore statico/dinamico dello stacco

Il lavoro riparte nel ramo `motore-stacco-statico`. L'architettura approvata è
separata in un risolutore statico per ogni riga del copione e in un risolutore
dinamico che interpola solo pose statiche già verificate. Il contratto completo
è in `sviluppo/MOTORE_STACCO_STATICO.md`. Il motore pubblicato precedente non
viene modificato finché il nuovo ramo non supera i controlli visivi e numerici.

La prima pagina sperimentale è `pagina/stacco_statico.html`, costruita da
`pagina/stacco_statico_modello.html` e `pagina/stacco_statico.js`. Il nucleo
isolato espone `squat.risolviStatico`, `squat.interpolaStatico` e
`squat.statiche`; al momento rifiuta le pose con presa non chiusa e non è
collegato al playback.

Proprietario: Lorenzo Di Maio, personal trainer e powerlifter. Rispondi in italiano, diretto, niente preamboli.
Lorenzo conosce benissimo anatomia e movimento: non spiegargli quelle. Spiegagli invece i passaggi tecnici (3D, codice, licenze) in modo semplice.

## Regole di lavoro (obbligatorie)

1. **Prima di far partire ogni passo lungo** (download, conversioni, rendering, giri di revisione) dì a Lorenzo cosa stai per lanciare, quanto pesa e quanto ci vorrà. Poi tienilo aggiornato mentre lavori.
2. **Controllo visivo da un agente separato** prima di consegnare qualsiasi animazione o prototipo visivo. L'agente non deve aver scritto il codice. Confronta le schermate con i riferimenti in `riferimenti/` e con l'anatomia reale. Riporta i difetti con le coordinate.
3. **Tutto in locale** su questo Mac. Niente servizi cloud per i dati o l'elaborazione, salvo richiesta esplicita.
4. **Fai vedere presto.** Mostra subito una prima versione e rifinisci dopo, invece di fare 4 giri di revisione prima di mostrare qualcosa.
5. **Se non sei sicuro, dillo** e indica quanto è affidabile quello che dici. Cita le fonti.

## Obiettivo

Reel verticali in cui un'articolazione **si costruisce pezzo per pezzo** mentre si spiega a cosa serve ogni struttura. Il riferimento è lo stile dei video di dr.stefano.gaudio / buonrecupero su Instagram (fotogrammi in `riferimenti/`).

Requisito numero uno: **anatomicamente corretto**. La bellezza della resa viene dopo.

Obiettivo successivo: **pezzi che si muovono tra loro**, per esempio uno scheletro intero che fa uno squat.

## Dove siamo arrivati (9 dicembre 2026, lavoro fatto nella chat di claude.ai)

- `pagina/ginocchio.html`: prototipo funzionante, ginocchio destro con ossa vere BodyParts3D (femore, tibia, perone, rotula). Pagina unica con three.js r128 da cdnjs e dati 3D incorporati in JSON.
  - **Copione a righe**, nel formato `tempo | pezzi | direzione | etichetta | didascalia`. Ogni pezzo entra dalla direzione indicata.
  - Femore semitrasparente quando entrano le strutture interne.
  - Camera a tre quarti, con zoom e rotazione per ogni passo.
  - Etichette scure con linea guida, anelli di annotazione, didascalie in pillola blu.
  - Pubblicata anche come artifact su claude.ai: "Ginocchio che si costruisce".
- `script/costruisci_ginocchio.py`: legge gli STL, genera **legamenti e menischi** (non presenti nel dataset) ancorati alle inserzioni reali e scrive il JSON da incollare nella pagina, dentro `<script id="kd">`.
- `script/screenshot_controllo.py`: schermate dello stage a vari secondi, da usare per il controllo visivo.

### Difetti residui noti del ginocchio

- **Tendine rotuleo:** in vista mediale è leggermente staccato dalla tibia nel tratto basso. Di fronte ha angoli netti (sembra una striscia di carta). Correzioni possibili: punto medio con offset 1.5 invece di 2.5, estremità arrotondate.
- **Collaterale mediale:** taglio netto all'estremità femorale. Correzione: offset -1 sul primo campione.
- **Menischi:** una banda scura sotto il bordo esterno, dovuta all'ombra della parete esterna.

## Dati: BodyParts3D

- Sito ufficiale: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html
- File da scaricare, tutti in `https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/`:
  - `isa_BP3D_4.0_obj_99.zip`: **136 MB**, versione 4.0 (2013), poligoni ridotti del 99%. Un OBJ per ogni struttura elementare. È quello da usare.
  - `isa_parts_list_e.txt`: ID FMA → nome inglese.
  - `isa_element_parts.txt`: concetto FMA → file ELEMENT che lo compongono.
  - `isa_inclusion_relation_list.txt`: gerarchia delle strutture.
  - `README_e.html`.
- Il README dice che **solo le strutture elementari (ELEMENT) hanno una mesh**. Per un concetto come "right femur" usa `isa_element_parts.txt` per trovare i suoi file. Non conosco con certezza il formato dei nomi dei file nella 4.0 (probabilmente `FJ<numero>.obj`): verifica aprendo lo zip.
- **Unità e coordinate non documentate.** Nella versione 3.0 erano: **millimetri, z verso l'alto, y anteriore negativo, x laterale destro negativo** (il lato destro del corpo sta a x negativa, quindi per la gamba destra il mediale è verso x positiva). Verifica che la 4.0 usi lo stesso sistema, per esempio confrontando i bounding box del femore destro.
- **Cosa c'è:** ossa di tutto il corpo, muscoli (anche vasti, gastrocnemio, popliteo, ischiocrurali, glutei, adduttori), vasi, nervi, organi, pelle.
- **Cosa NON c'è:** menischi, crociati, collaterali e legamento rotuleo del ginocchio, cartilagini articolari, capsule. I pochi legamenti presenti sono di laringe, occhio e piede. I tessuti molli delle articolazioni vanno costruiti a mano, ancorati alle inserzioni (vedi `script/costruisci_ginocchio.py`).
- La copia su GitHub `Kevin-Mattheus-Moerman/BodyParts3D` è la versione 3.0 in STL (934 file). È stata usata in chat per il ginocchio, ma ora preferisci la 4.0 ufficiale.

### Licenza

- Licenza ufficiale attuale: **CC BY 4.0** (aggiornata il 27/2/2025, https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). Uso commerciale ammesso con attribuzione, senza obbligo di condividere i lavori derivati con la stessa licenza.
- Credito da mettere nella descrizione di ogni video o pagina:
  `BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International`
- **Non usare Z-Anatomy** senza chiederlo a Lorenzo: è CC BY-SA, cioè con obbligo di condivisione.

## Inserzioni usate per i tessuti molli del ginocchio

Coordinate in mm nel sistema della versione 3.0. Ogni punto è proiettato sulla superficie dell'osso e poi spostato di un piccolo offset lungo la normale.

| Struttura | Origine | Inserzione | Note |
|---|---|---|---|
| Crociato anteriore | femore (-89,-50,418), lato posteromediale del condilo laterale | tibia (-79,-80,401), area intercondilica anteriore | corda, torsione 1.4 rad |
| Crociato posteriore | femore (-72,-72,414), parete laterale del condilo mediale | tibia (-78,-44,394), area intercondilica posteriore, sotto il piatto | corda |
| Collaterale mediale | epicondilo mediale (-33,-64,434) | tibia (-52,-67,345), circa 6 cm sotto la rima | banda larga 12→10 mm, sulla superficie, spinta fuori dal menisco alla rima |
| Collaterale laterale | epicondilo laterale (-113,-64,428) | testa del perone (-124.5,-62.7,380) | cordone, passaggio a (-116,-63,405) |
| Tendine rotuleo | apice della rotula (-87,-103,399) | tuberosità tibiale (-90,-97,360) | 25→20 mm |
| Menisco mediale | C, centro (-58,-64), raggi 17×24 mm, apertura 75° verso il centro | | cuneo alto 5 mm |
| Menisco laterale | quasi O, centro (-96,-71), raggi 13.5×19 mm, apertura 43° | | cuneo alto 5 mm |

Piatti tibiali: laterale circa z 402, mediale circa z 401. Femore più basso: laterale z 408, mediale z 403.

## Ossa BodyParts3D 4.0 (estratte il 9 dicembre 2026)

- Scaricati in `dati/bp3d_4.0/` lo zip (142,7 MB) e i file di testo. Lo zip è scompattato in `dati/bp3d_4.0/estratto/` (2.234 OBJ, 479 MB).
- `script/estrai_ossa.py` copia le ossa in `dati/ossa/obj/` e scrive `dati/ossa/elenco_ossa.csv` (file, categoria, FMA, nome, triangoli, bounding box, volume).
- **205 ossa** (512.450 triangoli) e **14 cartilagini costali**. Rispetto alle 206 classiche: mancano il coccige e i 6 ossicini dell'orecchio. Lo sterno è diviso in 3 pezzi (manubrio, corpo, xifoide) e ci sono 4 sesamoidi del piede in più. Nella gerarchia FMA lo sterno non sta sotto "bone organ", per questo è aggiunto a mano. L'osso ioide doppio (FJ3201) viene scartato.
- Ogni OBJ ha nell'intestazione il nome inglese, l'ID FMA e il bounding box.
- **Coordinate 4.0 verificate:** millimetri, z verso l'alto (da circa -70 sotto il calcagno a 1636 in cima al cranio), y anteriore negativo (la rotula ha y più negativa del femore), lato destro a x negativa (femore destro x da -150 a -32).
- **Attenzione:** la 4.0 sembra traslata rispetto alla 3.0 usata per il ginocchio. Il piatto tibiale destro sta a z 374 circa, contro 401 nella 3.0, e la rotula è più anteriore di circa 20 mm. Prima di riusare la tabella delle inserzioni qui sotto con le mesh 4.0, calcola l'offset preciso confrontando le stesse ossa nelle due versioni.

## Tessuti assenti e spazio articolare (verificato il 9 dicembre 2026)

- Nella 4.0 NON ci sono cartilagini articolari, menischi, labbri (acetabolare, glenoideo) e capsule. Ci sono invece i 24 **dischi intervertebrali** (utili per la flessione della colonna) e le cartilagini costali, nasali e laringee.
- In stazione eretta lo spazio tra le ossa è piccolo: circa 1 mm tra piatti tibiali e condili, 1-1,5 mm tra rotula e femore. Valori reali (a memoria, da verificare): 4-6 mm tra femore e tibia in carico.
- Nella cinematica (`script/cinematica_articolare.py`) lo spazio articolare è un parametro: per ora resta uguale alla stazione eretta. Quando si aggiungono menischi e cartilagini visibili va portato a valori anatomici.

## Prossimi passi proposti

1. Scaricare lo zip 4.0 ed estrarre **tutte le ossa**, aiutandosi con `isa_element_parts.txt` e le parole "bone", "vertebra", "rib" e simili. Fare un elenco con nomi e numero di triangoli.
2. Fare una **pagina-visore dello scheletro intero**, con verifica delle coordinate e dei lati destro/sinistro.
3. **Scheletro articolato.** Definire i centri articolari (anca, ginocchio, caviglia, colonna per segmenti, spalle) e una gerarchia di rotazioni, poi uno **squat** guidato da angoli (anca, ginocchio, caviglia, inclinazione del tronco), con i talloni a terra. Lorenzo può dare gli angoli realistici.
4. Poi, se serve qualità video: rendering in **Blender** sul Mac (M2) per esportare l'MP4 verticale 1080×1920.

## Comandi utili

```bash
pip install numpy scipy playwright && python3 -m playwright install chromium
python3 script/costruisci_ginocchio.py dati/stl/ knee.json
python3 script/screenshot_controllo.py pagina/ginocchio.html controlli v1
```

## Squat articolato e laboratorio (9 dicembre 2026)

- `pagina/squat.html` (da `squat_modello.html`): squat "versione 4", stance larga regolabile, ginocchia sulle punte.
- `pagina/laboratorio.html` (da `laboratorio_modello.html` + `laboratorio.js`): **due modelli A e B** dello stesso scheletro con regole diverse, confronto "A + B fantasma" (B trasparente sovrapposto) o "Affiancati" (schermo diviso, stessa camera). Preset: Rigido, Versione 4, Realistico. Variabili per modello: rollback e rotazione del ginocchio, ginocchio rispetto alla punta (valgo), astragalo (col piede / segue la tibia / sottoastragalica di Inman con asse regolabile), tallone rialzato, larghezza e extrarotazione dei piedi, retroversione del bacino (massima, inizio, piena) scaricata su 6 livelli lombari.
- Il costoso (contatti del ginocchio) è precalcolato da `script/cinematica_articolare.py` su una griglia rollback (0, 0.5, 1) × rotazione (0, 0.5, 1, 1.5): circa 2 minuti (prima 15: ora parte dalla soluzione dell angolo precedente). La pagina interpola: cambiare regole è istantaneo. `--prova` fa solo 2 varianti per test veloci.
- Rotazione 100% = circa 20° di rotazione interna della tibia a 120° con perno sul piatto mediale (Johal 2005, J Biomech 38:269), screw-home stimato circa 10° nei primi 20°.
- **Asse di flessione del ginocchio = asse geometrico dei condili** (centri delle sfere adattate ai condili posteriori, raggi ~18 mm). Differisce di ~20° dall'asse perpendicolare al piano anca-caviglia-punta usato prima (torsione tibiale): con quello vecchio il compartimento laterale si apriva di 15-20 mm in flessione.
- **Varo-valgo**: griglia anche su varo-valgo bloccato (contatto solo dove è più vicino) / libero (mediale e laterale entrambi a 5 mm; servono da −3° a +2°).
- **Rotula**: tendine rotuleo imposto = lunghezza della rotula (Insall-Salvati 1,0, normale 0,8-1,2). Il dataset ha la rotula bassa (rapporto 0,56, tendine 22 mm).
- **Piede**: sottoastragalica di Inman con range limitato (supinazione 25°, pronazione 10°, regolabili); riferimento neutro = stazione eretta con la stance scelta. Ginocchio "guidato sulla punta" (la lassità assiale assorbe il resto) oppure "catena chiusa" (la direzione del ginocchio risulta da piede e accoppiamento).
- Il calcolo della griglia usa 4 processi; attenzione all'ordine dei parametri di `variante(kr, sr, vv)`.
- **Scheletro simmetrico (scelta di Lorenzo, 9/12/2026)**: `dati/ossa_sim/` = ossa pari di sinistra sostituite dallo specchio delle destre (`script/simmetrizza.py`, piano x = metà tra le anche). Le pagine si costruiscono da `dati/ossa_sim`. Le tabelle si calcolano solo a destra e la sinistra si specchia (`--simmetrico`); se le tabelle destre esistono già (stesse ossa destre) `--tabelle-da file.json` le riusa: 5 secondi.
```bash
.venv/bin/python -I script/simmetrizza.py dati/ossa dati/ossa_sim
.venv/bin/python -I script/centri_articolari.py dati/ossa_sim
.venv/bin/python -I script/asse_gomito.py dati/ossa_sim      # asse del gomito e della prono-supinazione
.venv/bin/python -I script/cinematica_articolare.py dati/ossa_sim --simmetrico      # ~2 min (solo destra; secante con partenza dalla soluzione precedente)
.venv/bin/python -I script/costruisci_visore.py dati/ossa_sim pagina/laboratorio_modello.html pagina/laboratorio.html
```
- Comandi:
```bash
.venv/bin/python -I script/screenshot_laboratorio.py pagina/laboratorio.html controlli/laboratorio v1
.venv/bin/python -I script/controlli_numerici.py pagina/laboratorio.html dati/ossa_sim 0.25 --preset Realistico
```

## Catena chiusa e limiti articolari (9 dicembre 2026)

- Con astragalo "Inman" la gamba si risolve in catena chiusa nella pagina (`catenaChiusa` in `pagina/laboratorio.js`, Levenberg-Marquardt, <2 ms): piede fermo → sottoastragalica β → tibio-tarsica α (tibia vincolata al mortaio) → ginocchio (tabelle + lassità γ sull'asse caviglia–piatto mediale) → femore → testa nel centro dell'anca. "Guidato sulla punta" aggiunge la direzione del ginocchio come equazione morbida: in fondo allo squat la tibia è quasi parallela all'asse della sottoastragalica e il ginocchio va dove lo porta l'asse dei malleoli (6-10° dentro il 2º dito con queste ossa).
- Limiti articolari selezionabili (nessuno / attivi / passivi / personalizzati), valori e fonti nella nota della pagina (`LIMITI`). Caviglia, sottoastragalica e lassità entrano nel risolutore; con "le anche arretrano" il bacino si sposta indietro finché la dorsiflessione rientra nel limite. Gli altri limiti sono solo segnalati in rosso.
- **Limite osseo della caviglia con la cartilagine reale** (1,1 mm astragalo + 1,16 mm tibia, Millington 2007, PubMed 16949841; niente cartilagine sul collo dell'astragalo): il bordo anteriore della tibia tocca il collo a ~33° (prima, con 2,3 mm ovunque, risultava 28°). Limite passivo della tibio-tarsica = 38° (scelta di Lorenzo 9/12/2026: media della letteratura, accetta ~4 mm di compenetrazione in fondo; 33° = limite delle mesh). In letteratura weight-bearing lunge 39-45°, di cui il 91,8% alla tibio-tarsica (Smith MD et al. 2019, JOSPT, PubMed 31337266; prima citato per errore come "Smith et al. 2019"), cioè ~36-41°: restano 3-8° di differenza (cerniera rigida, mesh semplificate). In fondo resta 1,8 mm di compenetrazione tibia-astragalo (la cerniera della pagina non solleva la tibia sulla cupola).
- **Mesopiede**: segmenti calcagno_ e mesopiede_ (navicolare, cuboide, cuneiformi). Il retropiede ruota sull'appoggio del tallone (arco che si abbassa) per l'8,2/91,8 della dorsiflessione tibio-tarsica (Smith et al. 2019); il mesopiede ruota della metà. Limite passivo 4° (stima). Calcagno-cuboide si compenetra già nel dataset in piedi (2,4 mm).
- `catenaChiusa` riparte dalla flessione stimata se la soluzione del fotogramma precedente non chiude l'anca (bug v9: gambe staccate dopo un salto di tempo).

## Laboratorio sul telefono (9 dicembre 2026)

- Pubblicato come artifact privato su claude.ai (scelta di Lorenzo): "Laboratorio squat", slug `56b84098-7d54-4bb1-b414-cdb633e15aaa`, https://claude.ai/artifact/Bi6UGu258eETEYAtR1smZj. Dopo ogni modifica ricostruire `pagina/laboratorio.html` e ripubblicarlo con publish_files (slug + base_version).
- Layout telefono (sotto 760 px): scena 58% in alto, pannello che scorre sotto, comandi da 44 px. Su schermo verticale la camera usa `vistaVideo` (inquadra tutto il movimento). Controllo: `controlli/telefono/`.
- Video: `script/video_squat.py pagina/laboratorio.html video/x.mp4 "squat.modo('A'); squat.preset('A','Realistico')"` (camera fissa su tutto il movimento, ~6 min).

## Baricentro, bilanciere ed equilibrio (10 dicembre 2026)

- Masse e baricentri dei segmenti da de Leva 1996 (J Biomech 29:1223; file BMClab/BMC). Uomo/donna e peso corporeo selezionabili. In piedi il baricentro sta al 55% della statura. L'ombelico (OMPH) è stimato: disco L3-L4, 20 mm davanti alla linea xifoide–sinfisi.
- Bilanciere nessuno/high/low/front con carico (kg). Posizioni stimate (i repere vengono dalla letteratura, le distanze no):
  - high bar 20 mm sotto e 35 mm dietro l'apice di C7;
  - low bar 45 mm sotto e 30 mm dietro il punto più posteriore della spina della scapola (circa 5 cm sotto l high bar);
  - front sopra i deltoidi anteriori, contro la base del collo (vedi "Front rack, testa e limiti con fonti").
- **Braccia e scapole** seguono il bilanciere (`SCAP` in `laboratorio.js`): segmenti braccio_/avambraccio_/mano_.
  - Back squat: cinematica inversa spalla-gomito-palmo, con il gomito orientato per stile. La scapola è retratta (high −15°, low −20°) e abbassata di 8°.
  - Front: omero fisso in avanti (gomiti alti), gomito al massimo 150°, polso esteso verso la sbarra. Scapola protratta di 12° ed elevata.
  - Le dita sono rigide: la mano non avvolge la sbarra.
- **Equilibrio vincolato**: la correzione verso il punto del piede scelto (% dal tallone) si divide tra bacino, tronco, caviglia e braccia secondo i pesi del menu (predefiniti 30/60/10/0). Se un compenso arriva al limite, cede la sua quota agli altri.
  - Lo spostamento in avanti del bacino si applica prima del limite di dorsiflessione, quello indietro dopo.
- **Ottimizzazioni**:
  - limite di caviglia con regula falsi che parte dal fotogramma precedente (3-5 soluzioni della catena invece di 18);
  - le sensibilità dell'equilibrio si riusano tra fotogrammi finché la configurazione non cambia.
  - Tempi: 1-6 ms a fotogramma.
- Test: `bari.py`, `shot_bar.py`, `zoom_braccia.py` nello scratchpad della sessione; schermate in `controlli/baricentro/`.
- **Avvisi** (`avvisi()` in `laboratorio.js`, riquadro `#avvisi`): spiegano le impostazioni impossibili. Casi coperti:
  - equilibrio con tutti i compensi a 0%;
  - baricentro che non arriva al bersaglio, con i compensi già al limite;
  - baricentro fuori dal piede in modalità libera;
  - catena chiusa che non arriva all'anca;
  - limiti articolari superati;
  - mani che non arrivano alla sbarra.
  Sul telefono si vede solo la prima frase, il resto al tocco.

## Pubblicazione su GitHub (10 dicembre 2026)

- Repository pubblico (scelta di Lorenzo): https://github.com/dmax23-it/laboratorio-squat. Pagina: https://dmax23-it.github.io/laboratorio-squat/ (GitHub Pages da `main`, `index.html` nella radice).
- **Versione 0.** README in italiano e inglese. Codice MIT. Le ossa restano CC BY 4.0 (vedi `DATI_LICENZA.md`). Con `CITATION.cff` e una richiesta di citare @dmax23 se ci fanno reel.
- `.gitignore` esclude: CLAUDE.md, controlli/, video/, riferimenti/ (fotogrammi Instagram di altri), i dati originali, i prototipi vecchi e il ginocchio 3.0.
- Commit con l'email noreply di GitHub.
- **Per aggiornare il sito**:
  1. `.venv/bin/python -I script/costruisci_visore.py dati/ossa_sim pagina/laboratorio_modello.html index.html && cp index.html pagina/laboratorio.html`
  2. Commit e push. Regola di Lorenzo (10/12/2026): ogni modifica approvata va insieme su Mac, artifact e GitHub; quella approvata vale come conferma del push.
- Va ripubblicato anche l'artifact privato.

## Mani, polsi e bilanciere IPF (10 dicembre 2026, pubblicato: commit 10c2afd, artifact 1796865544-1698)

- Mano: dita a tre falangi (segmenti `dito<i><j>_`) chiuse sulla sbarra fino al contatto con i tessuti molli, spessori palmari misurati sulla pelle BodyParts3D FJ2810 (`TESS`). Pollice senza presa, addotto accanto all'indice. Asse della mano = 3º metacarpo; lato palmare dal pisiforme.
- Polso, deviazione, prono-supinazione e rotazione del gomito scelti minimizzando un costo (comfort O'Driscoll 1992, limiti AAOS `ROM`, regole dei gomiti per stile). Gomito fino a 160° (passivo).
- Low bar (senza pollice, palmo sopra) e front rack (2-3 dita, palmo su): scelta di Lorenzo. (Superato per il back squat: vedi "Presa del back squat, radio e ulna". L'idea che il polso dritto fosse impossibile era sbagliata.)
- La sbarra appoggia sulla pelle del tronco (`script/pelle_appoggio.py` → `dati/ossa_sim/pelle_tronco.json`, incorporato da costruisci_visore) e affonda della compressione scelta (`compTess`, 20%).
- Bilanciere e dischi da IPF Technical Rulebook 2026 (2.3-2.4): `BIL` e `DISCHI` in laboratorio.js, tacche a 81 cm, dischi colorati 25 rosso, 20 blu, 15 giallo Ø 450, 10 verde Ø 325, 5 bianco Ø 228, 2,5 nero Ø 190, 1,25 cromo Ø 160.
- Difetti noti della mano: in buca il pollice si alza di 1,5-2 cm; le punte delle dita restano abbastanza dritte.

## Pannello (10 dicembre 2026, pubblicato: commit af8868b, artifact 1796895737-58bc)

- Famiglie apribili (`details.fam`: vista, movimento, regole, misure, note) e, dentro Regole, gruppi `details.gr` definiti dalle righe `{ sez, id, ries }` di `REGOLE` (Corpo, Bilanciere e presa, Posizione dei piedi, Equilibrio, Ginocchio, Caviglia e piede, Bacino e colonna, Limiti). Stato aperto/chiuso e switch avvisi in localStorage `labSquatUI` (`UI`).
- Copione = `righe` [{t, v:{caviglia, ginocchio, tronco, braccia}}], null = stazione eretta; `chiavi` derivate da `aggiornaChiavi()`. Primo tocco su una riga la seleziona (cursori spostati sotto la riga e scrivono in quella riga), secondo tocco modifica il numero. Il testo resta in un riquadro apribile.
- Switch `#avvisiSw`; sul telefono gli avvisi stanno sotto l'HUD e lo switch in basso a destra. `video_squat.py` nasconde anche lo switch.
- Ancora aperti: scelte del bilanciere a pulsanti larghi (diverso dai preset a pillola); in "Affiancati" sul telefono l'inquadratura taglia i bordi.

## Tessuti molli e bibliografia (10 dicembre 2026, pubblicato: commit c55861e, artifact 1796901627-7fcb)

- `script/tessuti_molli.py` (pelle FJ2810 + ANSUR II in `dati/ansur2/`, non su GitHub) → `dati/ossa_sim/tessuti.json`: tubi di coscia, gamba e addome (24 raggi per sezione, punte filtrate), circonferenze del modello e regressioni log-log ANSUR per sesso.
```bash
.venv/bin/python -I script/tessuti_molli.py dati/bp3d_4.0/estratto/isa_BP3D_4.0_obj_99/FJ2810.obj dati/ossa_sim dati/ansur2
```
- Nella pagina: interruttore `molli` (spento di default, scelta di Lorenzo: "in sviluppo"). Modi `tessuti` blocca/segnala/ignora, `compMolli` 50%, `volumi`, percentili cosce/addome. `posaT` = posa + blocco: ginocchio fermato a `ginMax`, tronco cercato per bisezione sulla compressione addome–coscia (l'addome segue i segmenti lombari). Con il tronco fermato le sensibilità dell'equilibrio si ricalcolano (niente dipendenza dalla storia).
- Taratura (stima): zone escluse `ESCL` ginC 100, ginG 80, ancaC0 160, ancaC1 260, add0 100 mm. 80 kg: contatto coscia–polpaccio 123°, blocco 149° (Zelle 2007: >130°, max 151,8°). 120 kg: addome da 86° di anca, tronco fermo a ~22°.
- **Limite dichiarato**: solo ingombro, nessuna forza. Prossimo passo chiesto da Lorenzo: **resistenza elastica** (forza di contatto in funzione della compenetrazione tarata su Zelle 2007), poi eventualmente momenti articolari statici.
- Caso noto: 120 kg + low bar 200 kg in buca = baricentro dietro il tallone, con avviso. Proposta non ancora decisa: opzione "perdi profondità".
- Costo: 5-15 ms a fotogramma, ~32 ms con bilanciere e tronco bloccato.
- Bibliografia: `FONTI` in laboratorio.js, pagina a tutto schermo `#biblio` (pulsante in Note). 4 citazioni "da completare": J Biomech 2017 (contatto coscia–polpaccio), studio robotico sulla rotazione del ginocchio, Medicina 2026 (bilanciere), McGillivary 2015.
- Citazioni verificate il 10/12/2026 (commit 8908941, artifact 1796901987-b40a). Correzioni: "Ward 2019" = Smith MD et al. JOSPT 2019; 31,5° della sottoastragalica = Tejero 2023 (Foot Ankle Surg); retroversione a 110° = Mata 2021 (Int J Exerc Sci); lombare 602 pazienti = Galbusera 2021 (Eur Spine J). Singh 2013 (PubMed 23183157) non ritrovata. Non riverificate: PMC2542509, PMC8167346.
- **Resistenza elastica**: piano completo nel ramo git locale `resistenza-elastica` (commit 0e1bc3f), file `sviluppo/RESISTENZA_ELASTICA.md`. Pubblicato anche su GitHub (origin/resistenza-elastica). Per riprendere: `git checkout resistenza-elastica`.

## Stacco regular (10 dicembre 2026)

- **Pubblicato** in una pagina separata dallo squat: https://dmax23-it.github.io/laboratorio-squat/stacco.html (`stacco.html` nella radice). Artifact privato "Laboratorio stacco", slug `7de4b005-4551-4ca5-b9d9-6473ed77ec03`, https://claude.ai/artifact/GYfDU9mc57aUkgkg4d7rHp.
- Per aggiornare: costruire `pagina/stacco.html`, copiarlo in `stacco.html`, commit e push, ripubblicare l'artifact (publish_files, slug + base_version).
- Le righe qui sotto fino a "Decisioni di Lorenzo" descrivono la prima versione; la seconda, quella pubblicata, è in fondo al file.

- File: `pagina/stacco.js` (copia modificata di `laboratorio.js` del 10/12 ore 13:38), `pagina/stacco_modello.html` → `pagina/stacco.html`.
- Logica (`bilanciere: 'terra'`): il copione dà ginocchio e tronco. Braccia tese → altezza della sbarra; `profiloGambe` (pelle + rotula) → sbarra a filo della gamba; `equilibraStacco` → caviglia che tiene il baricentro sul punto del piede; `troncoTerra` → inclinazione con la sbarra a terra (valore `terra` nel copione). Interpolazione `pchip`.
- Presa: dita a gancio (`gancio` in `presaMano`), doppia prona o mista. Il pollice non avvolge la sbarra.
- Partenza predefinita: ginocchio 75°, tronco ~69°, tibia ~8°, spalla ~7 cm davanti alla sbarra. Scelta geometrica, angoli non ancora validati da Lorenzo.
- Schermate: `controlli/stacco/`. Dopo il regular: sumo.
```bash
.venv/bin/python -I script/costruisci_visore.py dati/ossa_sim pagina/stacco_modello.html pagina/stacco.html
```
- **Da fare alla ripresa (richiesta di Lorenzo, 10/12/2026, dopo le 15:30)**:
  - curva lombare e curva dorsale regolabili separatamente, con interruttore "si influenzano leggermente / rigidamente separate";
  - abduzione e adduzione scapolare regolabili;
  - mani sempre sulla sbarra a braccia tese: cambiando schiena o scapole si devono ricalcolare da soli tronco, anca, ginocchio e caviglia. Oggi il ginocchio di partenza è imposto: va ricavato, tenendo costante l'inclinazione del braccio (spalla rispetto alla sbarra);
  - mostrare quanto si guadagna rispetto alla schiena neutra (gradi di tronco, anca, ginocchio, caviglia; mm di leva sull'anca e di altezza delle anche).
- **Numeri misurati (10/12/2026)**: `sviluppo/stacco_letteratura.md` (fuori da git): tabelle regular/sumo, confronto col modello, valori proposti. Nel modello la leva anca-sbarra in partenza è ~40 cm contro 28-30 misurati; braccia dello scheletro ~33 mm più corte della media ANSUR a pari statura. Valori proposti non ancora approvati da Lorenzo.
- **Decisioni di Lorenzo (10/12/2026, per la ripresa delle 15:36)**:
  - braccia: tenere la lunghezza dello scheletro (niente media ANSUR come predefinita); i valori di letteratura sono il riferimento con cui confrontarsi;
  - scopo del modello: capire quanto contribuiscono flessione lombare, flessione dorsale e abduzione/adduzione scapolare, da sole e insieme, ad altezza delle anche, angoli e leve. Fare prove sistematiche da un estremo all'altro;
  - tutti quegli angoli devono essere regolabili nella pagina. Calcolo dal vivo se i tempi reggono, altrimenti griglia precalcolata e interpolata.

## Presa del back squat, radio e ulna (10 dicembre 2026, pubblicato: commit e9d54a0, artifact 1796913887-118e)

- Foto di riferimento di Lorenzo in `riferimenti/presa/` (non su GitHub).
- **Larghezza della presa = distanza tra gli indici** (`presa`, mm; tacche a 81 cm). Predefinita 75 cm low bar, 60 cm high bar (0 = tipica). Prima era tra i centri delle mani.
- **Low bar: polso piegato verso il dorso** (scelta di Lorenzo). Ci riesce da circa 60 cm tra gli indici in su. Sbarra in diagonale nel palmo fino a ±35° (`ob`), dita chiuse sulla diagonale.
- Ricerca della mano: griglia + 5 partenze affinate, nessuna dipendenza dalla storia. Cambiando bilanciere o presa si riparte da zero (`chiaveMani`).
- **Radio e ulna separati** (segmenti `radio_` e `ulna_`, funzione `braccioOssa`): l'ulna segue solo la flessione, il radio ruota attorno all'asse testa del radio – testa dell'ulna e porta la mano. Asse del gomito dai centri di troclea e capitello (`script/asse_gomito.py` → `centri.json`). A riposo il dataset è in supinazione completa (~90°).
- Valori: low polso 31° dorsale, 20° radiale (al limite), gomito 122°, supinazione 55°; high polso 32° dorsale, gomito 146°, supinazione 35°.
- Difetti noti: low bar con avambracci a 46° visti da dietro (nelle foto 10-25°); high bar omero–scapola −3,8 mm; semilunare spostato verso l'ulna già nel dataset a riposo.
- Controlli visivi: Haiku costa meno ma ha dato falsi allarmi sulla mano; per articolazioni usare il modello più forte.
- **Seconda versione dello stacco (approvata da Lorenzo il 10/12/2026, pubblicata: commit 5d99a19, artifact 1796917580-1071)**. Da qui in poi `pagina/stacco.js` si modifica direttamente.
  - Colonna: segmenti `T1`-`T12`, `C1`-`C7`, `testa`; `tronco` = sterno e cartilagini (media di T1-T7, porta clavicole e braccia); `costole` = SkinnedMesh tra vertebra e sterno. Tronco del copione = linea anche-T1.
  - Regole `retro` (lombare), `dorso`, `influenza`/`trascina`, `scapole`, `testa`, `inclBraccio`, `regola` (cosa resta uguale: tronco / braccio / ginocchio). Curve piene in partenza, zero in chiusura (`retroInizio`, `retroPiena`).
  - `partenza()` ricava ginocchio e tronco (`terra | terra` nel copione), 40-100 ms al cambio di regola (fino a 260 con dischi piccoli), poi ~2 ms a fotogramma. `contributi()` riempie la tabella "Quanto contribuiscono".
  - Risultati a tronco uguale: scapole da -20 a +25° = anche da -49 a +50 mm, ginocchio da +8 a -10°; lombare 33° = anche +5 mm ma anca -23°; dorsale 20° = anche -4 mm, anca -4°. A braccio uguale le scapole +25° danno tronco -7° e anche quasi ferme.
  - Appoggio della scapola: `appoggioScapola` (polinomio `APP`, adattato alle distanze scapola-coste sulle mesh), solo con `bilanciere: 'terra'`. `MARG` = margine mediale dalla linea mediana, 37-104 mm. Se cambiano `APP` o la cinematica della scapola, `MARG` va rimisurato. Residuo: con dorsale 25-30° e scapole abdotte l'angolo inferiore resta a ~4 cm dalle coste.
  - Aperti: leva sbarra-anca in partenza ~38 cm (misurata 28-30), pollice che non avvolge, escursione scapolare non verificata.

## Front rack, testa e limiti con fonti (10 dicembre 2026, pubblicato: commit 7430b27, artifact 1796919346-337f)

- **Regola di Lorenzo**: niente stime sui limiti articolari, sempre cercare la fonte. Se non c'è, dirlo e chiedere.
- **Front rack** dalle foto `riferimenti/presa/front_*.png`: `BARRA.front` (altezza = centro della spalla + `DELT` + raggio, profondità dalla pelle del collo senza compressione), `spallaFront(s, c)`. Se cambia `cingolo()` va cambiata anche `spallaFront`. Presa 58 cm tra gli indici, cinque dita nel calcolo.
- `protFront` = protrazione delle clavicole, cursore, predefinita **23°: tarata sulle foto, scelta di Lorenzo**. L'unica misura trovata è 10 ± 2° (Peeters 2023, cadavere, braccio lungo il fianco), con cui i gomiti crollano.
- Valori con 100 kg: polso 84° dorsale, gomito 148°, omero 5° sotto l'orizzontale in piedi e 27° in buca (tronco ~32°).
- **Testa**: segmenti `C1`-`C7` e `testa`, regola `testa` (60%), `COLLO_MAX` 57° uomini e 64° donne (Zárate-Tejero 2023).
- **Limiti** (`LIMITI`, `ROM`): attivi da Boone e Azen 1979 letti in Roaas 1982; polso passivo 84/91° e gomito 155° da Cejudo 2022; lombare 51° da Consmüller 2012; mesopiede 5° da Chimenti 2016. Soucie 2011 è passivo, non attivo.
- **Ancora senza fonte adatta**: divisione supinazione/pronazione della sottoastragalica; retrazione delle clavicole nel back squat (15° high, 25° low, contro 9 ± 2° di Peeters).
- Difetti noti del front: gomiti in buca più bassi che nelle foto (dipende dal tronco: con la correzione dell'equilibrio solo sul tronco l'omero risaliva di ~7°); angolo inferiore della scapola a 4-5 cm dalle coste; pollice ~2 mm dentro l'indice; dita poco agganciate.
- PubMed e PMC bloccano la lettura automatica delle pagine: usare l'API E-utilities (`efetch`, `db=pubmed` o `db=pmc`).

## Pagina unica squat e stacco (10 dicembre 2026, pubblicata: commit 207f304, artifact 1796920649-a90c)

- Squat e stacco stanno in `pagina/laboratorio.js` + `pagina/laboratorio_modello.html` → `index.html`. **`pagina/stacco.js` e `stacco_modello.html` non esistono più** (copia locale in `sviluppo/stacco_vecchio/`, fuori da git): le sezioni sopra che li citano valgono per il codice ora in `laboratorio.js`. `stacco.html` è solo un rimando a `./#stacco`.
- Per aggiornare si costruisce una pagina sola e si ripubblica un solo artifact (slug `56b84098-…`, "Laboratorio squat e stacco"). L'artifact "Laboratorio stacco" (`7de4b005-…`) è rimasto alla versione vecchia.
- Esercizi in `ESER` (canali, copione, limiti dei cursori, preset A e B, confronto); `cambiaEsercizio(n)`; `PRESETS.squat` / `PRESETS.stacco`. In `REGOLE` il campo `es` limita una regola a un esercizio, `SOLO_SQUAT` elenca quelle senza effetto nello stacco. Nel motore lo stacco è `c.bilanciere === 'terra'`.
- Velocità 0,10-2× (`velocita`), ricordata nel browser. Passaggio tra le righe: `fermate` (squat) o `continua` (stacco), variabile `tipoPasso`.
- Copioni e preset salvati in localStorage `labMovimentoArchivio`; formato JSON `laboratorio-movimento/1` in `FORMATO_COPIONE.md`, pensato per un futuro strumento che analizza un video e scrive il copione. Destra e sinistra si muovono uguali.
- Braccio dello stacco: `braccioTeso` (gomito esteso, soluzione diretta), pronazione `PRON_TERRA` 60° (stima, non è un limite). Nella presa mista le spalle assorbono la differenza di lunghezza (`_elv`).
- Finestre `confirm()` sostituite da un secondo tocco (`conferma`): nell'artifact sono bloccate. Nell'artifact anche i download non partono: si usa il testo.
- Aperti: front in buca, scapole che sembrano staccate dalle coste (visto dal revisore, non misurato); stacco sul telefono, disco sotto la barra del tempo.

## Correzioni Codex: pose ripetibili (10 dicembre 2026, ramo correzioni-codex)

- `Copia nell'altro`, preset, cursori e scelte delle regole invalidano lo stato dell'istanza interessata con `dimentica`. Anche `squat.preset` e `squat.imposta` passano da `applicaPreset`.
- Ogni posa riparte da uno stato deterministico: niente soluzioni di gambe, mani o equilibrio ereditate dal fotogramma precedente. La cache delle sensibilità `_eq` è rimossa: vengono calcolate dalla posa corrente. Restano i volumi costruiti e, nello stacco, solo `_pt`/`_tt`, indicizzate dagli ingressi completi; i loro calcoli ripartono sempre dallo stesso stato. Cambio di regola/esercizio: si cancellano anche queste cache.
- Squat: la retroversione usa `phi0` prima dei compensi dell'equilibrio, fissato per tutto il fotogramma. Una valutazione iniziale e fino a tre affinamenti (tolleranza numerica 0,0001°) stabilizzano la catena vicino all'estensione. `squat.misure.phi0` espone l'angolo usato; `retroversione` contiene rho. Nessun limite articolare, valore anatomico o copione modificato.
- Verifica ripetibile: `.venv/bin/python -I script/verifica_determinismo.py index.html controlli/determinismo`. Profilo Chromium temporaneo, risultati JSON, log console di rho/phi0 ogni 0,02 s e schermate. Confronta tutte le matrici dei segmenti: copia A→B/B→A, tempi avanti/indietro/ripetuti, modello nascosto, cache fredda/calda, preset e regole da API e interfaccia. Otto casi: squat libero/vincolato, low/high/front, tessuti a 120 kg, stacco prona/mista. Risultato: differenze esattamente zero, nessun errore JavaScript.
- Continuità: provati retro 15°/30°, soglie 110–130° e 90–120°. **Il criterio stretto ≤1° ogni 0,02 s NON è soddisfatto dal copione predefinito**: phi0 va da 5,75° a 131,87° fra 0,5 e 2,5 s (126,12° in 100 intervalli). Massimi a 0,02 s: rho 3,133°, phi0 2,002°; controllo più fitto a 0,001 s: rho 0,216°, phi0 0,643°. Non si è rallentato il copione per far passare il criterio. Il test distingue esplicitamente ripetibilità e campionamento fitto dal criterio a 20 ms; non dimostra continuità matematica in ogni configurazione.
- Prestazioni misurate nel browser locale, due modelli, senza costo di rendering: circa 11–13 ms con bilanciere nello squat, 17 ms con tessuti e 6 ms nello stacco (cache già costruita). Il costo iniziale dello stacco resta separato.
- Ricostruiti `index.html` e `pagina/laboratorio.html` (identici). Controllo visivo indipendente: modelli sovrapposti, nessuna nuova regressione evidente; resta l'inquadratura dello stacco con il disco dietro la barra del tempo, già nota. `CLAUDE.md` e la pagina locale rimangono esclusi da Git come da configurazione esistente. Nessun push né pubblicazione dell'artifact: serve l'ok di Lorenzo.

## Interfaccia e registro condiviso (10 dicembre 2026, Codex)

- Richiesta di Lorenzo: lasciare sempre una traccia comprensibile e reversibile delle modifiche, anche passando a Claude Code. Da ora aggiornare **`CHANGELOG.md` (tracciato in Git)** e questa nota locale a ogni intervento, indicando cosa cambia, perché, verifiche e come annullarlo. Usare commit separati per interventi coerenti; nessun push senza conferma.
- Velocità spostata vicino alla barra del tempo dentro `#stage`, con −/+ (0,05×), cursore e pulsante di ritorno a 1×. Passo fotogramma ±1/30 s (`FPS_PASSO`, come l’esportazione video), mette in pausa e si ferma agli estremi. Velocità e copione mantengono il comportamento precedente. `#scrub` usa step="any" per preservare il tempo esatto dei fotogrammi.
- Layout della barra: una riga ampia, due sotto 1100 px; controlli tattili sul telefono e switch Avvisi spostato sopra la barra. `#velT` rimosso; valore corrente in `#velV` dentro `#velUno`.
- Aiuti: `AIUTO_REGOLE`, `AIUTO_PRESET`, `pulsanteInfo`, `aiutoRegola`; dialogo nativo `#infoDialog`. Ogni preset/regola/cursore ha una “i” che spiega l’effetto senza selezionarlo. Le scelte sono ora racchiuse in `.sceltaInfo`, i preset in `.presetInfo`; per selezionare solo i pulsanti dei preset usare `#preset button[data-p]`, evitando gli indici numerici fra tutti i button.
- Fonte del 70% verificata sull’originale Bengtsson 2022: carico al 70% dell’1RM autostimato; i 33° sono l’impostazione della curva nel preset. Fonte nel dialogo e nel CHANGELOG. Nessun nuovo valore anatomico o limite introdotto; motore delle pose invariato.
- Verifiche mirate completate: tempo avanti/indietro ed estremi, velocità e reset, apertura/chiusura aiuti, larghezze 1320/820/390/320 px, nessun errore JavaScript. Revisore visivo separato: nessuna sovrapposizione o overflow nei controlli e negli aiuti. Sorgenti e pagine ricostruite.
- Stato prima di questo intervento: `6419444`; annullare il nuovo commit con `git revert` preserva le correzioni delle pose. Per rigenerare la copia locale usare il comando di costruzione abituale seguito da `cp index.html pagina/laboratorio.html`.

## Caviglia regolabile nello stacco (10 dicembre 2026, Codex)

- Il copione dello stacco in `pagina/laboratorio.js` ora usa `caviglia | ginocchio | tronco`. Per la caviglia `auto`, vuoto o `=` mantiene la soluzione precedente di `equilibraStacco`; un numero impone l’inclinazione della tibia.
- Nuova regola dello stacco: `Caviglia: dall’equilibrio`, `Caviglia: dal copione` oppure `Dal copione, il tronco compensa`. La prima è il comportamento precedente. La seconda lascia il baricentro libero, mostra la percentuale sul piede e avvisa se esce dalla base d’appoggio. La terza cerca di riportarlo verso il punto del piede con il tronco e segnala l’errore residuo se non c’è una soluzione geometrica.
- La sbarra continua a essere posizionata da `profiloGambe` e le braccia restano tese. `partenza()` e `contributi()` passano la caviglia imposta quando il copione usa `terra` per ginocchio e tronco.
- Ricostruiti `index.html` e `pagina/laboratorio.html`; verificati `node --check` e Chromium senza errori JavaScript. Nessun valore anatomico o limite articolare nuovo è stato introdotto.
- Per annullare solo questo intervento: `git revert` del commit dedicato, poi ricostruire le pagine con il comando abituale.
## Stabilizzazione del ginocchio nello stacco (10 dicembre 2026, Codex)

- Nel tratto circa 3,2–3,5 s il risolutore della catena chiusa poteva scegliere soluzioni diverse e far oscillare il ginocchio.
- `catenaChiusa()` ora prova semi numerici deterministici aggiuntivi e, nello stacco, anche il valore del ginocchio del copione; sceglie la chiusura geometrica migliore senza usare il fotogramma precedente.
- Verificato con scansione ogni 0,01 s tra 2,8 e 3,6 s: salto massimo 0,268°; posa a 3,4 s identica raggiunta da percorsi temporali diversi; nessun errore JavaScript.
- Ricostruiti `index.html` e `pagina/laboratorio.html`. Nessun nuovo limite o valore anatomico.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## Stabilizzazione del ginocchio nello squat (10 dicembre 2026, Codex)

- Nel copione dello squat il risolutore poteva alternare una soluzione quasi estesa e una con alcuni gradi di flessione, soprattutto da 0,57 s e da 4,85 s.
- `catenaChiusa()` usa ora anche il valore del ginocchio del copione come criterio numerico deterministico per scegliere tra soluzioni geometriche vicine. Non usa la posa del fotogramma precedente.
- Verificato ogni 0,01 s nei due intervalli: i salti di circa 4° sono scomparsi, nessuna inversione; la posa a 0,61 s è identica raggiunta da percorsi temporali diversi. Verificato anche lo stacco dopo la modifica.
- Ricostruiti `index.html` e `pagina/laboratorio.html`; nessun nuovo limite o valore anatomico.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## Layout mobile scena/controlli (10 dicembre 2026, Codex)

- Sotto 760 px la scena occupa circa il 70% dell’altezza e il pannello dei comandi il 30%.
- Il riquadro di riproduzione ha pulsanti, slider e manopole ridotti per lasciare visibile più movimento; non sono cambiate le funzioni.
- Verificato a 320 e 390 px: nessun overflow orizzontale, scena leggibile e controlli utilizzabili.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## Sbarra scorrevole nella partenza dello stacco (10 dicembre 2026, Codex)

- Con `Caviglia: dal copione`, se la soluzione della presa portava la sbarra sopra la quota del pavimento, il risolutore ora mantiene la sbarra a terra e cerca uno scorrimento sagittale in avanti, partendo dal contatto del profilo della gamba.
- L'avviso indica i millimetri di scorrimento (`barra_scivola`). La caviglia automatica e le altre regole non cambiano.
- Verificato con copione `terra | terra`, caviglia numerica e Chromium senza errori JavaScript. Il modello continua a segnalare separatamente quando braccia, chiusura della catena o baricentro rendono la posa non realizzabile.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## Pannello e barra di riproduzione regolabili (10 dicembre 2026, Codex)

- La sezione `Schermo e controlli` permette di regolare la larghezza del pannello su computer e la quota della scena su telefono.
- Etichette della scena, misure/HUD e barra di riproduzione sono nascondibili. La barra può essere spostata in alto, in basso, a sinistra o a destra; su telefono i lati vengono mantenuti in basso per non rendere i comandi troppo stretti.
- Le preferenze sono salvate nel `localStorage` del browser. Verificato a 1280×800 e 390×844, senza overflow o errori JavaScript.

## Partenza dello stacco vincolata alla sbarra (10 dicembre 2026, Codex)

- All'istante 0, quando il copione usa `terra` e la caviglia è numerica, `partenza()` conserva l'assetto naturale della partenza automatica. La sbarra resta vincolata alla quota del pavimento; se la tibia lo richiede, lo scorrimento sagittale viene calcolato nella posa della sbarra.
- Verificato con caviglia 10°, 20° e 30°: la partenza non ricade più sul ginocchio minimo; a 30° compare lo scorrimento e l'avviso. Restano separati gli avvisi per presa, baricentro e limiti geometrici.

## Sbarra a terra anche con il punto del piede avanzato (10 dicembre 2026, Codex)

- Con caviglia numerica nel copione, se il calcolo iniziale porta la sbarra sopra o sotto la quota del pavimento, `posa()` la vincola nuovamente al terreno e cerca la posizione sagittale compatibile con le braccia tese.
- Verificato con copione `terra | terra`, punto del piede all'80% e caviglia 10°: a 0 e 0,8 s la sbarra resta a quota 225 e non ci sono errori JavaScript. Gli avvisi su presa o baricentro restano indicatori della configurazione scelta.
## Vincolo sbarra–spalle nello stacco (11 dicembre 2026, Codex)

- Regola predefinita: `Dal copione, il tronco compensa`.
- All'istante 0, quando la caviglia è numerica, la sbarra resta a quota del pavimento; ginocchio e tronco cercano la posa compatibile e gli avvisi segnalano eventuali incompatibilità residue.
- Dopo l'inizio della fase numerica del copione, con caviglia impostata, la sbarra resta sul profilo anteriore tibia–ginocchio–coscia; la verticale del centro delle spalle resta una misura diagnostica. Tronco e ginocchio possono compensare il baricentro.
- Celle vuote, `=` o `auto` nella caviglia restano automatiche: non vengono convertite in 0°.
- Verificato con Chromium e tre controlli indipendenti: copione automatico e copione con caviglia numerica; nessun errore JavaScript, penetrazione del pavimento o crash. Quando la caviglia imposta rende la presa o il baricentro incompatibili, l'avviso resta visibile invece di deformare la posa.

## Sbarra aderente alla gamba e presa fissa nello stacco (11 dicembre 2026, Codex)

- La sbarra segue sempre il profilo anteriore tibia–ginocchio–coscia (`profiloGambe`), anche durante il sollevamento; la verticale delle spalle resta una misura diagnostica e non sposta più la sbarra fuori dalla gamba.
- La presa non viene modificata dinamicamente. La larghezza automatica resta quella già prevista dal modello; con una larghezza impostata dall'utente, eventuali incompatibilità restano segnalate.
- Verificato da tre controlli indipendenti: presa entro pochi millimetri, profilo aderente entro la discretizzazione, nessun avviso di presa, nessun crash o errore JavaScript. Restano possibili avvisi di baricentro fuori dal piede con caviglia numerica.

## Guide degli angoli nello stacco (11 dicembre 2026, Codex)

- Aggiunta la regola `Angoli`: automatici / guida caviglia / guida ginocchio / guida tronco. La guida scelta resta il riferimento; gli altri angoli vengono adattati per mantenere presa, catena e contatto sbarra–gamba.
- La presa resta fissa durante l'alzata. La caviglia guida non modifica dinamicamente la larghezza della presa.
- Testate le quattro guide con equilibrio libero e vincolato, caviglia 15° e ginocchio 70°: nessun crash o NaN, presa chiusa, profilo aderente e nessun salto paradossale. L'anticipo uniforme della fase di sollevamento conserva il vincolo al terreno all'istante 0.

## Scorrimento e compenso della caviglia nello stacco (11 dicembre 2026, Codex)

- Corretto il caso in cui lo slider della caviglia all'istante 0 lasciava le mani lontane dalla sbarra: la modalità `Guida: caviglia` ora adatta automaticamente il ginocchio su tutto l'intervallo già disponibile nel cursore (0–150°) e il tronco, senza modificare la presa durante l'alzata.
- Con `terra | terra` la sbarra resta vincolata al pavimento. Se la tibia richiesta lo impone, la sbarra scorre solo in avanti lungo il profilo della gamba e mostra l'avviso di scorrimento; il baricentro resta misurato e segnalato separatamente.
- La ricerca della presa usa direttamente la distanza delle mani dalla sbarra, oltre agli errori di altezza e simmetria; la ricerca sagittale arriva a 1000 mm solo come spazio numerico di soluzione, non come limite anatomico.
- Verifiche indipendenti a t=0 con caviglia 0°, 10°, 20° e 30°: nessun crash, NaN o sbarra sotto il pavimento; presa chiusa nei controlli visivi, baricentro dentro il piede nei controlli numerici, con avviso di scorrimento quando presente. A 0,4 e 0,8 s il copione torna regolarmente alla posa numerica.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## Copioni di prova dello stacco (11 dicembre 2026, Codex)

- Aggiunti tre pulsanti nella sezione del copione: `Squat`, `Hip hinge · tibie verticali` e `Partenza seduta → sculata`.
- Sono esempi compatibili con il formato attuale del copione e non cambiano la presa o i limiti del modello.
- La risoluzione della traiettoria verticale bloccata dopo la partenza usa un calcolo iniziale indipendente dalla storia.

## Altezza del bilanciere e contatto iniziale (11 dicembre 2026, Codex)

- Il copione dello stacco accetta anche il canale `altezza`, espresso in millimetri sopra il terreno; vuoto, `auto` o `terra` mantengono il calcolo automatico.
- La quota viene risolta prima della posa delle braccia; ginocchio e tronco cercano localmente la configurazione compatibile, senza cambiare la larghezza della presa.
- All’istante 0 la sbarra resta a terra. La ricerca locale finale del ginocchio chiude la catena spalla–braccia–mani–sbarra con errore inferiore al millimetro nel controllo default; dal primo fotogramma successivo la sbarra mantiene la coordinata sagittale iniziale e segue la verticale.
- I controlli indipendenti hanno verificato apertura senza errori JavaScript, assenza di NaN/crash e presa chiusa nel default a 0 e 0,4 s; il controllo mirato ha anche verificato il baricentro circa al 50% del piede.
- Dopo il controllo del caso reale con caviglia 25°, ginocchio 15° e tronco 15°, la stessa risoluzione viene applicata a tutta la fase a terra e alla transizione; la verifica è stata ripetuta a intervalli di 0,02 s per il tratto iniziale.
## Motore stacco con quota verticale e posa indipendente dalla storia (11 dicembre 2026, Codex)

- Il canale `altezza` del copione è ora vincolante quando contiene un numero: `0` significa sbarra a terra, i valori intermedi sono millimetri sopra il terreno e vengono interpolati senza spostamenti sagittali durante il sollevamento.
- Campo altezza vuoto, `auto` o assente mantiene il percorso automatico precedente; non viene interpretato come quota zero.
- Ogni riga a quota zero riapplica la posa a terra, anche durante il ritorno: bilanciere e mani tornano alla stessa soluzione della partenza, indipendentemente dal verso con cui si è arrivati all'istante.
- La presa resta rigida e non viene allargata; il controllo finale ha verificato mani collegate, sbarra a terra, baricentro dentro il piede e assenza di errori JavaScript sui tempi di salita e discesa.
- I preset di stacco includono quote esplicite e una riga di transizione prima del ritorno a terra, così l'esempio non interpola angoli di partenza mentre la sbarra è ancora sollevata.
- Residuo didattico del preset: la chiusura non è completamente eretta nei fotogrammi centrali; il copione resta modificabile per studiare questa variante senza alterare i vincoli rigidi.

## Correzione del 11 dicembre 2026 — stabilizzazione prima del nuovo risolutore

- Il tentativo di attivare quote esplicite nel preset predefinito è stato ritirato: il motore attuale eseguiva troppe ricerche complete per fotogramma e poteva rallentare o bloccare il browser.
- Il campo `altezza` resta disponibile nel formato del copione, ma non viene forzato nei preset finché non sarà implementato il risolutore per fotogramma separato dalla riproduzione.
- Corretta la fase iniziale a sbarra a terra: ginocchio e tronco non vengono interpolati verso la riga successiva prima del distacco; la presa resta chiusa nei controlli a 0–0,2 s.
- Aggiunti nella schermata principale i pulsanti dei tre preset dello stacco: più squat, più hip hinge e partenza seduta → sculata.
- Commit locali: `bd7f78b`, `eb3c41f`. Nessun push.

## 12 dicembre 2026 — Briefing approvato per il nuovo motore dello stacco

- Lorenzo ha approvato la riprogettazione da zero del motore secondo `SPEC_STACCO.md`.
- Il copione deve controllare comandi principali (altezza sbarra, squat/hip hinge, caviglia, forma lombare/dorsale e scapole); ginocchio, anca e tronco sono derivati nella modalità normale.
- Vincoli non negoziabili: lunghezze rigide, presa fissa, mani sempre sulla sbarra, bilanciere a terra all'istante 0, traiettoria verticale dopo il distacco, contatto continuo con tibia–ginocchio–coscia, nessun allungamento o allargamento automatico della presa.
- Forma lombare, dorsale e scapolare può restare fissa o evolvere nel tempo senza deformare la catena rigida.
- Soluzione approvata: risolutore cinematico ridotto con vincoli incorporati, geometria analitica dove possibile e Gauss–Newton/Jacobiano solo per le variabili residue; pre-calcolo a 60 fps per la riproduzione.
- Prima di ogni consegna: controllo visivo indipendente ogni 0,3 s, verifica di presa, verticalità, contatto, baricentro, avvisi, console e assenza di crash. Nessun push senza conferma.

## 12 dicembre 2026 — Stabilizzazione prima del risolutore per quota

- Il distacco della sbarra avviene al primo punto numerico del copione; prima di quel punto la sbarra e l'assetto restano quelli della posa a terra.
- La coordinata sagittale iniziale viene salvata per configurazione e riutilizzata durante il sollevamento, così la sbarra segue una traiettoria verticale senza dipendere dalla storia.
- Il canale `altezza` rimane nel formato del copione ma non è precompilato nei preset: il motore attuale non deve deformare ginocchio e tronco né aprire la presa per inseguire quote che il risolutore non sa ancora chiudere.
- Prima della consegna sono stati verificati 28 fotogrammi ogni 0,3 s con Chromium; il controllo visivo indipendente resta obbligatorio.

## 12 dicembre 2026 — Rientro della sbarra sopra il ginocchio

- La sbarra mantiene l'avanzamento imposto dalla tibia nella partenza; solo dopo aver superato il ginocchio può rientrare gradualmente verso la coscia, usando l'altezza del ginocchio e dell'anca calcolate dal modello.
- Il rientro è sagittale e continuo; presa, lunghezza delle braccia e traiettoria verticale restano rigide. Non vengono aggiunti valori anatomici nuovi.
- La modalità di guida del ginocchio usa una griglia di 5° nello stesso intervallo del cursore per evitare ricerche troppo lente a ogni fotogramma.
- Controllo obbligatorio prima della consegna: campionamento visivo ogni 0,3 s su salita e discesa, con verifica di mani sulla sbarra, contatto tibia–ginocchio–coscia, traiettoria, baricentro, avvisi, console e assenza di crash.
## 12 dicembre 2026 — Motore stacco per fotogramma (ramo `motore-stacco-risolutore`)

- Il nuovo percorso usa la quota `altezza` del copione come comando e risolve ginocchio e tronco per ogni fotogramma; la relazione squat/hip hinge guida la scelta ma non può violare presa e baricentro.
- La lunghezza delle braccia e la presa restano rigide: il solver non allarga la presa e non lascia mai le mani scollegate dalla sbarra. A quota zero riapplica la posa vincolata al terreno.
- Le quote dei preset sono state rese esplicite; il valore massimo dei preset è 360 mm perché è il massimo verificato senza errori con la catena rigida del modello. Quote maggiori restano possibili nel copione e mostrano l’avviso se geometricamente incompatibili.
- La ricerca rapida usa una griglia ridotta e una rifinitura locale; la posa completa viene calcolata solo dopo la scelta. Controllo visivo finale eseguito a 0, 1,8, 2,4 e 3,6 s dopo la ricostruzione.
## 12 dicembre 2026 — Correzione regressione prestazioni

- Il motore `risolutore` non è il default: la ricerca numerica completa per ogni frame produceva circa un frame ogni due secondi e pose errate in alcuni punti dell’alzata.
- Il default usa di nuovo il percorso di compatibilità, più fluido e già verificato; il risolutore resta selezionabile per test futuri, ma non va considerato consegnato finché non sarà pre-calcolato e validato sull’intero copione.
- A 1,90 s il controllo ha mostrato presa chiusa, baricentro al 50% del piede e nessun avviso; controllo visivo completato dopo la ricostruzione.

## 12 dicembre 2026 — Risolutore statico: isolamento delle prove

- Ogni valutazione candidata del risolutore statico riparte da uno stato pulito: non riusa orientamenti, presa, catena della gamba o soluzioni della riga precedente.
- Il controllo numerico ha confermato risultati identici anche invertendo l'ordine delle righe e nessun errore JavaScript.
- Le quote che non possono chiudere la catena rigida vengono segnalate come incompatibili; non vengono corrette deformando braccia o presa.

## 13 dicembre 2026 — Apertura stabile del ramo statico

- Il risolutore statico non parte più automaticamente quando il copione predefinito non contiene quote numeriche della sbarra: in quel caso resta attivo il percorso compatibile già disponibile.
- Disattivato il buffer WebGL conservato, che non era usato dall'applicazione e provocava sincronizzazioni GPU inutili durante il playback.
- Verificato il caricamento del file statico su Chromium, senza errori JavaScript; controllo visivo su viewport da telefono completato.

## 13 dicembre 2026 — Verifica dell'attivazione completa

- Il tentativo di pre-calcolare automaticamente tutte le righe del nuovo risolutore statico ha confermato un blocco del browser: il calcolo sincrono è ancora troppo costoso.
- L'attivazione automatica è stata quindi ritirata; il file consegnato resta caricabile e il percorso statico rimane isolato per il prossimo passaggio, che dovrà usare calcolo incrementale senza bloccare la UI.
