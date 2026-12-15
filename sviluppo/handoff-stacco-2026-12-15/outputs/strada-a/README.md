# STACCO · strada A

Prototipo autonomo locale, con 219 mesh anatomiche BodyParts3D e un risolutore del movimento nuovo. Comandi: **altezza del bilanciere** e **preferenza più squat ↔ più hip hinge**. Caviglia, ginocchio, anca e tronco sono risultati, non comandi.

## Avvio

Aprire `http://127.0.0.1:8765/strada-a/` mentre è attivo il server del collaudo. In alternativa, dalla cartella della consegna:

```sh
python3 -m http.server 8766 --bind 127.0.0.1
```

Aprire `http://127.0.0.1:8766/`. Serve HTTP locale per il Web Worker e il JSON; il doppio clic sul file non basta. Tutte le librerie, le ossa, il calcolo e il rendering sono locali. Nessuna richiesta a servizi remoti durante l'uso.

Il caricamento prepara automaticamente un copione di 8 secondi: terra, salita, chiusura eretta, discesa. I dischi di riferimento hanno diametro 450 mm: **altezza 0 = asse della sbarra a 225 mm dal pavimento**. La chiusura eretta default è a 600,296 mm sollevati, calcolati dalla geometria; non è il limite del cursore. Quote maggiori si possono chiedere e vengono risolte oppure rifiutate esplicitamente.

Lo slider dello stile cambia la posa corrente e aggiorna la colonna stile del copione. Dopo una modifica, premere **Prepara movimento**. Il campo quota consente anche valori non presenti nel cursore. Play usa solo campioni già risolti e verificati. Scrubbing sceglie il campione a 60 Hz più vicino: non interpola gli angoli.

## Risultati verificati

Il test numerico locale ha verificato 481 campioni su ciascuna di sei configurazioni (default; presa 520/stance 220; presa 600/stance 300 con 100 kg corpo e 180 kg carico; equilibrio vincolato; carico nullo; masse femminili). Tutti i campioni sono validi nei casi provati.

- Massimo residuo polso/braccio: circa 0,000015 mm; la piccola asimmetria residua proviene dalla calibrazione simmetrica originaria.
- Massimo residuo contatto: inferiore a 0,000001 mm rispetto al **profilo usato dal risolutore**, non accuratezza della superficie umana reale.
- Nessun vertice osseo sotto il pavimento nelle 30 pose verificate integralmente; tutti i campioni verificano il pavimento tramite gli inviluppi convessi delle mesh, equivalenti per il minimo di una coordinata dopo una trasformazione rigida.
- Lunghezze invarianti, determinante delle trasformazioni unitario, scale renderizzate `[1,1,1]`.
- Copione default: salto angolare massimo circa 0,905° tra campioni a 60 Hz. È una misura del copione, non una garanzia per qualsiasi copione modificato.
- Risultato identico con cache fredda/calda e ordine delle quote invertito.

Effetto dello stile a configurazione default:

| Sollevamento | Anca, più squat | Anca, più hip hinge | Ginocchio, più squat / hinge |
|---|---:|---:|---:|
| 0 mm | 606,1 mm | 783,8 mm | 87,5° / 55,3° |
| 100 mm | 667,6 mm | 847,1 mm | 72,5° / 33,2° |
| 300 mm | 765,1 mm | 866,8 mm | 52,1° / 20,4° |
| Chiusura eretta | 881,9 mm | 881,9 mm | 0° / 0° |

Alla chiusura eretta lo stile non ha libertà: converge alla medesima posa. Le preferenze sono selezioni geometriche, non preset biomeccanici convalidati su atleti.

I dettagli misurati sono in `controlli/test-numerico.json` e `controlli/test-ui.json`. Il secondo contiene anche prove di modifica del copione durante il calcolo, doppio prepare/configure, scrubbing e layout mobile. Le schermate di controllo sono in `controlli/`.

## API pubblica

Usare dalla console del browser, dopo `stacco.stato().pronto === true`. Coordinate mondo in millimetri: x laterale, y verticale, z anteriore; pavimento y=0.

```js
await stacco.configura({
  presa: 460,       // distanza tra i riferimenti di presa fissi, mm
  stance: 142.83585159008922, // distanza tra centri caviglia, mm
  peso: 80, carico: 100,
  sesso: 'm',       // 'm' o 'f': coefficienti di massa, stessa geometria
  equilibrio: 'libero' // oppure 'vincolato'
});
const p = await stacco.risolvi(300, 0.7); // quota, stile; applica solo se valida
const chiusura = stacco.stato().info.lock;
await stacco.prepara([
  {t: 0, h: 0, stile: 0.5},
  {t: 3, h: chiusura, stile: 0.5},
  {t: 6, h: 0, stile: 0.5}
]);
stacco.vaiA(1.5);     // sincrono, campione più vicino, nessuna ricerca
stacco.play(); stacco.pausa();
await stacco.annulla();
stacco.vista('laterale'); // anche 'frontale', 'trequarti'
```

`risolvi` restituisce `{valida, stato, motivo?, altezza, stile, q, matrici, punti, sbarra, contatto, profilo, misure}`. `q` contiene radianti; la diagnostica contiene gradi. Una posa rifiutata **non viene applicata**. `stato: 'non_trovata'` non dimostra impossibilità. `incompatibile` viene usato per ingresso fuori definizione oppure un limite geometrico dimostrabile, non per semplice insuccesso della ricerca.

`stacco.stato()`: configurazione, posa corrente, quota eretta, tempo e riepilogo traiettoria. `misure()` e `punti()` restituiscono la posa mostrata. Per ogni lato, i punti comprendono caviglia, ginocchio, anca, spalla, gomito, polso effettivo del braccio, polso della mano e riferimento di presa. `stacco.matrici()` legge le matrici **dei gruppi renderizzati** e le loro scale; `posa.matrici` contiene quelle calcolate. Matrici column-major Three.js. `stacco.campioni()` espone tutte le pose precalcolate. `copione()` legge le righe UI; `copione(righe)` le sostituisce (chiamare poi `prepara`).

Il campo `misure.manoDx/Sx` misura l'errore fra il polso del braccio rigido e il polso della mano fissata alla sbarra. Il riferimento locale di presa della mano è `[0,0,0]`, trasformato dai gruppi `mano_dx/sx`; così la verifica è collegata alle mesh realmente disegnate. I nomi `braccio_dx/sx` includono omero, radio e ulna già calibrati in estensione. Il piccolo valgo fisiologico del dataset resta, non si allungano le ossa per renderli collineari.

## Algoritmo e separazione dalla UI

`solver.js` non importa né chiama il motore storico. Le lunghezze sono incorporate nella parametrizzazione: piede fisso, tibia rigida, femore rigido, tronco rigido, due braccia rigide. La sbarra segue una verticale derivata dalla posa eretta compatibile. Le mani hanno un riferimento di presa costante.

Per una inclinazione candidata del femore si risolve il contatto mediante isolamento degli intervalli e bisezione sulla tibia. La spalla è poi determinata per intersezione analitica di due circonferenze nel piano sagittale: segmento tronco e portata del braccio, con componente laterale della presa già sottratta. Si sceglie una soluzione compatibile vicina alla preferenza di stile; se necessario si esplorano altri valori del femore e si affina la frontiera. Nessuna soluzione meno errata viene mostrata come valida.

`worker.js` risolve **ogni** campione a 60 Hz e verifica residui, pavimento, equilibrio richiesto. Interpola solo altezza/stile con smoothstep monotono fra righe. Le pose vengono conservate integralmente. `app.js` riproduce le matrici, senza ricerche cinematiche in Play. Cancellazione cooperativa ogni 24 campioni; guardie generazionali scartano risultati e progressi obsoleti. Configurazioni e preparazioni sovrapposte non riattivano copioni vecchi.

## Parametri numerici, anatomici e limiti onesti

- **Geometria reale riusata:** ossa BodyParts3D, centri articolari, tessuti e coefficienti di de Leva già presenti nel progetto. La calibrazione originaria delle dita e della pronazione è stata trasformata una volta in asset rigidi. Nessun fallback storico del movimento è riusato.
- **Modello semplificato:** ginocchio a cerniera fra centri geometrici, senza rollback o controllo di distanza fra tutte le superfici articolari. La rotula segue rigidamente il femore; il suo scorrimento fisiologico non è modellato. Piedi fissi, caviglia ridotta, colonna e scapole rigide nel loro assetto del dataset. Non si può dedurre da questo modello la pressione sulle cartilagini o l'assenza di collisioni interne fra tutte le ossa.
- **Contatto:** profilo anteriore delle sezioni di pelle tibia/coscia del dataset, con ponte del ginocchio che usa la rotula reale e i 6 mm di tessuto stimati già presenti nel progetto storico. Il profilo è una approssimazione sagittale, non la pelle completa deformabile; le linee arancioni lo rendono visibile. Il residuo molto piccolo certifica questo profilo, non una accuratezza anatomica micrometrica. Il cilindro della sbarra ha raggio 14,5 mm e il contatto usa il suo raggio, non solo il centro.
- **Equilibrio:** proiezione del baricentro corpo+carico entro l'intervallo anteriore/posteriore delle mesh dei piedi. Simmetria laterale, nessuna dinamica, inerzia o forza muscolare. In libero segnala; in vincolato cerca/scarta. Corpo/peso cambiano masse, non scala delle ossa o spessore dei tessuti.
- **Intervalli di ricerca:** tibia da −15° a +38°, flessione del ginocchio fino a 150°, inclinazione femore candidati fino a −115°, ramo tronco fra circa 0° e 95,73°. Il +38° viene dalla scelta storica di Lorenzo riportata in `CLAUDE.md` (con i limiti e le differenze fra mesh e letteratura già annotati). Gli altri estremi sono **dominio numerico/di ramo**, non nuovi limiti anatomici. Fuori da essi il solver non prova impossibilità anatomica.
- **Preferenza di stile:** coefficienti 24°, 44° ed esponente 0,62 definiscono soltanto un obiettivo di selezione UI, `b_desiderato = -(24 + 44*(1-stile))*(1-quota/quota_eretta)^0,62`. Non è una legge che lega ginocchio e tronco. Il candidato è accettato soltanto dopo la chiusura geometrica; se non compatibile, la preferenza cede ai vincoli. I valori sono una scelta progettuale dichiarata, non misure biologiche.
- **Tolleranze numeriche:** 0,1 mm per chiusura, contatto e pavimento; 24 bisezioni per il contatto e 18 sulla frontiera dello stile. Non sono lassità articolari o deformazioni consentite.
- **Configurazione:** stance supportata 60–700 mm, presa positiva entro la lunghezza impugnabile di 1315 mm; durata massima del copione 600 s. Sono limiti del prototipo/attrezzo. Le impostazioni ammesse non sono tutte necessariamente risolvibili.
- I dischi trasparenti rappresentano il diametro di riferimento. La massa del carico è aggregata: il disegno non conta la combinazione esatta di dischi per ogni massa.

## Test ripetibili

```sh
node test-numerico.cjs
python test-browser.py http://127.0.0.1:8765/strada-a/
```

Il primo usa Node e le librerie incluse. Il secondo richiede Playwright e Chromium locali. Nessun dato viene inviato fuori dal Mac. I test rigenerano i JSON e le schermate dentro `controlli/`. Il test dei vertici visita tutte le mesh in 30 pose; il test a 60 Hz controlla tutti i campioni tramite hull e residui. I test non costituiscono convalida clinica né controllano ogni collisione osso–osso.

File principali: `index.html`, `style.css`, `app.js`, `worker.js`, `solver.js`, `anatomia.json`, `vendor/`, test e note ricerca. Nessun originale del progetto è stato modificato; nessun push o pubblicazione.
