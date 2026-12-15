# STACCO · Strada B

Modello cinematico locale dello stacco, con ossa reali BodyParts3D. I comandi del movimento sono **altezza sollevata** e **stile più squat / più hip hinge**. Caviglia, ginocchio, anca e tronco sono risultati del calcolo.

## Avvio

Aprire `http://127.0.0.1:8765/strada-b/` quando è attivo il server comune della consegna. Per un avvio indipendente, da questa cartella:

```sh
python3 -m http.server 8767 --bind 127.0.0.1
```

Poi aprire `http://127.0.0.1:8767/`. Non aprire `index.html` con `file://`: il browser richiede HTTP per caricare il Worker e i JSON. Tutte le librerie, le ossa e il calcolo sono locali. Non servono CDN, account o servizi esterni.

## Uso

- **Altezza**: millimetri sollevati dalla posizione con i dischi sul pavimento. Con disco da 450 mm, altezza 0 corrisponde all'asse della sbarra a 225 mm.
- **Stile**: il cursore modifica lo stile di tutte le righe del copione. Nel testo è possibile impostare una curva diversa riga per riga. `0` seleziona la soluzione più squat della famiglia trovata, `1` quella più hip hinge.
- Il copione contiene `secondi | millimetri sollevati | stile 0–1`. La prima riga deve essere `0 | 0 | ...`. Si interpolano i comandi con smoothstep monotona in ciascun intervallo.
- **Precalcola a 60 fps** risolve e controlla ogni campione. Una sola posa non valida rifiuta l'intero copione. Il risultato non viene sostituito da una posa “meno sbagliata”.
- **Play / Pausa**, cursore temporale e **Reset** usano esclusivamente i campioni verificati, con selezione del campione più vicino. Non vengono interpolati angoli, né invocati solver durante Play. Il campionamento temporale è di 1/60 s; non viene dichiarata validità di pose intermedie non calcolate.
- Ogni modifica del copione o dei comandi invalida il playback. Un calcolo annullato o relativo a dati superati non può riattivare Play.
- Le configurazioni statiche disponibili sono presa tra centri mani, massa corporea, carico, diametro dischi ed equilibrio libero/vincolato alla base. La massa non modifica ossa o profilo cutaneo.

## Metodo geometrico originale

`solver.js` non include né richiama il risolutore del laboratorio precedente. Riutilizza dati anatomici e trasformazioni della presa come asset di geometria.

1. La chiusura eretta viene costruita prima: ossa nella geometria di riferimento, contatto con il profilo anteriore della coscia e lunghezza spalla–polso fissa. Da queste condizioni si ricavano quota finale e coordinata sagittale della sbarra. Nel default la chiusura è a **590,729 mm sollevati**, con tutti gli angoli derivati a zero.
2. La coordinata sagittale così trovata è fissa anche in partenza: il solver cerca una partenza che la rispetti. Non sposta il bilanciere per correggere la presa.
3. Per una quota, l'inclinazione del femore è l'unica coordinata libera. Il contatto del cilindro della sbarra con il profilo corporeo determina la caviglia con una radice scalare.
4. La spalla è sulla circonferenza rigida centrata sull'anca; il polso è fissato dalla presa. L'intersezione di due circonferenze nel piano sagittale, sottratta la distanza laterale dalla portata del braccio, determina il tronco in forma analitica.
5. Una scansione deterministica monodimensionale e la rifinitura dei bordi individuano la famiglia ammissibile. Lo stile sceglie entro quella famiglia; ogni scelta viene nuovamente chiusa e verificata. Non interpola due scheletri già risolti.
6. Nell'ultimo 25% dell'altezza, una preferenza smoothstep converge progressivamente alla soluzione eretta. È una **regola di selezione del movimento**, non un limite anatomico né una formula che forza angoli violando i vincoli. Alla chiusura lo stile non ha più effetto.

La ricerca usa il ramo regolare: femore tra orizzontale e riferimento eretto, tronco fra riferimento eretto e orizzontale. La ricerca di caviglia va da −38° a +38°; il limite positivo di 38° era già adottato dal progetto, mentre l'estremo negativo è solo un bordo numerico del dominio esplorato. Non è presentato come limite anatomico. Il ginocchio non viene iperesteso e resta entro il riferimento di 155° presente nel progetto. Una soluzione assente in questo dominio viene chiamata **soluzione non trovata**, non impossibilità anatomica.

Le impossibilità geometriche dimostrate sono distinte: altezza negativa (dischi sotto il pavimento) e distanza laterale presa–spalla superiore alla portata rigida del braccio. Le quote sopra la chiusura eretta restano digitabili e sono rifiutate esplicitamente come non risolte dal ramo corrente. Non esiste una riduzione artificiale della corsa per evitare la chiusura eretta.

## Geometria e limiti dichiarati

Questo è un **modello cinematico didattico**, non una validazione clinica o una simulazione dei contatti articolari. Residui piccoli dimostrano che le equazioni dichiarate chiudono, non che ogni articolazione sia fisiologicamente perfetta.

- Le mesh delle ossa sono BodyParts3D 4.0, nella variante simmetrica del progetto. Ogni mesh subisce solo rotazioni e traslazioni; nessuna scala di ossa o braccia. Le dita sono mesh ossee reali nella presa chiusa estratta dal renderer storico. Il codice del vecchio solver non è incluso.
- Piedi e stance restano nella disposizione del dataset. Non si simulano arco plantare, sottoastragalica o sollevamento del tallone.
- Le gambe usano cerniere sagittali sui centri del progetto. **Non** riproducono rollback, screw-home, varo-valgo o gli spazi femoro-tibiali precalcolati del vecchio laboratorio. La rotula segue una rotazione intermedia geometrica; non viene simulato il vincolo del tendine. In flessione le giunzioni possono mostrare spazi e disallineamenti: sono un limite della cinematica, non deformazioni delle ossa.
- Bacino, colonna, gabbia toracica, scapole e cranio mantengono la forma del dataset e ruotano insieme. Non ci sono comandi di forma della colonna o scapole.
- Le braccia sono rigide e in estensione nella geometria della presa. La mano conserva orientamento globale e si raccorda al polso; non si risolve una nuova prono-supinazione fisiologica a ogni posa. Entrambi i polsi e i punti di presa effettivi vengono esposti per controllare la chiusura delle mesh.
- Il contatto della sbarra è con il **profilo corporeo** derivato dalle sezioni cutanee BodyParts3D presenti nel progetto, non con la superficie delle ossa. Il contatto cilindro–segmenti è analitico. Fra le sezioni terminali di tibia e coscia c'è un raccordo lineare dichiarato: presso il ginocchio il contatto si riferisce a questo raccordo, non a una cartilagine o a una pelle articolata simulata. Non viene aggiunta compressione arbitraria.
- I profili cutanei non cambiano con la massa. La massa cambia solo il baricentro.
- Il baricentro usa masse e marker de Leva già presenti nei dati del progetto, trasformati con i rispettivi segmenti rigidi, più il carico della sbarra. La modalità vincolata richiede la proiezione nella base sagittale tallone–punta; non impone un punto percentuale e non calcola forze, inerzie o stabilità dinamica. Simmetria e appoggi invariati riducono la verifica laterale al caso simmetrico.
- Il riferimento passivo dell'anca di 130° del progetto è un **avviso**, non un vincolo duro. Nel default la partenza geometrica lo supera di circa 5°. La UI lo segnala. Non si dichiara tale posa clinicamente validata.
- La collisione con il pavimento è verificata sui vertici degli involucri convessi delle mesh per ogni segmento e sui dischi. Poiché il piano è lineare, il minimo dell'involucro coincide con quello della mesh. Non è implementato un controllo generale delle collisioni reciproche tra tutte le ossa o con i tessuti molli.

Tolleranza numerica: **0,05 mm** per presa, quota, contatto, rigidità e pavimento. È una soglia di accettazione numerica, non una tolleranza fisiologica. Il profilo cutaneo e le mesh hanno la risoluzione e l'accuratezza del dataset originario.

## API per collaudo

L'oggetto `window.stacco` è disponibile dopo il caricamento. Attendere `stacco.stato().pronto === true`.

```js
await stacco.configura({presa:500,peso:80,carico:100,diametro:450,equilibrio:'libero'});
const esito = await stacco.risolvi(300, .5); // mm, stile 0..1
const max = stacco.stato().max;
await stacco.prepara([
  {t:0,h:0,style:.3},
  {t:3,h:max,style:.3},
  {t:6,h:0,style:.3}
]);
stacco.vaiA(1.8);  // campione verificato più vicino a 1/60 s
stacco.play(); stacco.pausa(); stacco.annulla();
stacco.vista('laterale'); // anche 'frontale', 'trequarti'
```

- `stato()` → configurazione, altezza di chiusura, posa visualizzata, ultimo esito, stato del pre-calcolo e conteggio campioni.
- `misure()` → posa attualmente visualizzata: angoli, punti della catena, baricentro, residui, contatto e minimo dal pavimento.
- `geometria()` → punti di presa **effettivamente renderizzati** destra/sinistra, polso del braccio e della mano, spalle, anche, ginocchia, caviglie; sbarra; matrici e scale di ogni gruppo osseo; minimo dal pavimento ricalcolato con le matrici renderizzate. `residui.manoDx/Sx` include l'eventuale scarto fra polso mano e polso braccio, oltre al punto di presa.
- `campioni()` → tutte le pose della traiettoria preparata, incluse quote e residui.
- `copione()` → righe correnti del testo.
- `risolvi()` su richiesta non valida lascia visualizzata l'ultima posa valida e restituisce il rifiuto. `stato().ultimoEsito` distingue l'esito dalla posa mantenuta.

## Test ripetibili

```sh
node test-solver.cjs
python test-browser.py http://127.0.0.1:8765/strada-b/
```

Il secondo comando richiede Playwright e Chromium. Su questo Mac è disponibile il Python `/Users/lorenzo/Documents/anatomia3d/.venv/bin/python`.

`test-solver-results.json` registra scansioni di tre configurazioni, stile ai due estremi, determinismo, chiusura eretta, contatto, rigidità, pavimento e rifiuti. `test-browser-results.json` registra il copione a 60 fps, punti delle mesh, scrubbing avanti/indietro, messaggi al Worker durante Play, invalidazione/cancellazione, stile applicato al copione, una configurazione vincolata e layout mobile. Questi controlli sono ripetibili; i file JSON riportano i risultati effettivi dell'ultima esecuzione.

## File e attribuzioni

- `solver.js`: solver statico autonomo, utilizzabile anche in Node.
- `worker.js`: pre-calcolo, validazione di ogni campione, cancellazione e progresso.
- `app.js`, `index.html`, `style.css`: rendering, UI e API.
- `anatomia.json`: mesh e dati del progetto; `model.json`: centri normalizzati, profili, presa rigida, masse e involucri convessi per il pavimento.
- `vendor/`: Three.js r128 e OrbitControls, licenza MIT. Nessun caricamento da rete.

**BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.** Dati ufficiali: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html ; licenza: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html . Geometria simmetrica, repere, profili cutanei, presa e masse provengono dal laboratorio locale di Lorenzo Di Maio. La provenienza è mantenuta nel campo `source` di `model.json`.

Masse segmentali: de Leva P. (1996), *Adjustments to Zatsiorsky-Seluyanov's segment inertia parameters*, Journal of Biomechanics 29, 1223–1230; valori già incorporati nel laboratorio. Dimensioni sbarra/disco riprese dai dati del progetto basati su IPF Technical Rulebook 2026. Non sono stati aggiunti nuovi limiti anatomici di letteratura.

Nessuna pubblicazione, push o modifica al progetto originale.
