# Registro esaustivo delle attività residue e delle differenze dalla specifica

Aggiornamento del passaggio a Claude Code, 15 dicembre 2026. Leggere insieme a `BRIEF_CLAUDE.md`.

Questo documento distingue **difetti osservati**, **correzioni non ricollaudate**, **requisiti non implementati**, **verifiche incomplete** e **decisioni ancora da prendere**. La mancanza di un rapporto conclusivo non dimostra che un comportamento sia errato: significa che non è certificato. Le attività elencate sotto non sono nuove funzionalità già autorizzate indiscriminatamente; alcune appartengono alla specifica storica e richiedono una decisione esplicita di ambito alla luce della successiva semplificazione a quota e stile.

## A. Perché il processo non era terminato

La richiesta comprendeva costruzione indipendente di due modelli, collaudo di un terzo agente, correzioni e ricollaudo. Si è arrivati ai prototipi, a test degli autori e a parte delle prove indipendenti. Il collaudo ha scoperto difetti che invalidano una consegna come «finita». I limiti di utilizzo hanno interrotto gli agenti durante la correzione; non c'è stata una decisione tecnica di accettare i difetti. Il coordinatore ha ammesso lo stato incompleto. Successivamente l'utente ha chiesto il trasferimento a Claude, che sostituisce la prosecuzione dell'implementazione in questa sessione.

Non manca soltanto una firma sul rapporto: mancano risoluzione/verifica di problemi concreti, copertura indipendente completa e confronto finale con il prodotto originale.

## B. Difetti prioritari: riproduzione, motivo, criterio di chiusura

### B1 — A: sbarra dentro la tibia

**Osservato:** sui campioni archiviati, distanza minima asse–triangolo 11,248519754 mm contro raggio14,5 mm, entrambe le gambe, t1,4666667 e7,5333333. Diverse pose vicine risultavano anch'esse sotto il raggio. Non è un errore cosmetico: contraddice il vincolo di contatto senza attraversamento.

**Perché è sfuggito:** il solver chiudeva il contatto rispetto a un profilo cutaneo approssimato; i test sui soli vertici non controllavano l'interno dei triangoli. Un residuo di contatto quasi nullo poteva coesistere con una collisione reale delle mesh.

**Già tentato:** aggiunta dell'inviluppo dei triangoli ossei al contatto nel solver corrente. Backup prima della modifica e script di patch inclusi. Nessun risultato finale prova che la modifica sia corretta o sufficientemente veloce.

**Da fare:** confrontare backup e codice corrente; rigenerare pose; ricalcolare distanze dalle superfici, in particolare intorno ai tempi critici; verificare anche cosce e rotule; controllare presa, pavimento, chiusura, stile e continuità dopo la variazione del contatto. Verificare che asse infinito/proiezione sagittale siano appropriati alle superfici e alla lunghezza fisica della sbarra considerate. Non correggere semplicemente spostando la sbarra fuori dalla sua verticale o riducendo il raggio per far passare il test.

**Chiusura:** nessuna penetrazione oltre tolleranza numerica esplicitata e giustificata, per tutti i campioni e configurazioni della matrice; immagini aggiornate nei punti critici; regressioni passate; costo del nuovo controllo documentato. Non basta rieseguire `surface_a.py` sulle vecchie pose.

### B2 — B: salto del ginocchio e selezione discontinua

**Osservato:** incremento circa5,0987° in1/60s; tra quote310,13–315,04mm, t≈2,55–2,567s, ginocchio53,08→47,98°. L'autore lo attribuisce a un cambio del bordo della famiglia ammissibile usata dallo stile.

**Perché conta:** piccoli residui istantanei non assicurano una traiettoria continua; una successione di pose ciascuna chiusa può comunque saltare fra rami.

**Da fare:** riprodurre con quote fitte attorno al passaggio; ispezionare radici di caviglia, candidati del tronco, componenti disconnesse e raffinamento dei bordi del femore. Confrontare `solver-before-continuity.js`, codice corrente e intermedi. Stabilire una scelta deterministica del ramo coerente con altezza e stile; controllare che il risultato non dipenda dall'ordine delle chiamate o dalla cache. Non appianare gli angoli dopo il solver perdendo contatto o presa.

**Chiusura:** assenza del salto specifico e di nuovi cambi discontinui su salita/discesa, stili e configurazioni; derivare la soglia del test dal copione e dalla regolarità attesa, non scegliere arbitrariamente un limite anatomico. Valutare andamento di tutti gli angoli e punti, non solo il massimo globale.

### B3 — B: controllo superfici ancora da concludere

Non è dimostrato che B abbia la medesima penetrazione di A. È però insufficiente la validazione del solo profilo. Eseguire `surface_b.py` su dati attuali e controllare la geometria renderizzata; ogni eventuale collisione va registrata con segmento, tempo, configurazione e distanza. Non classificare questa voce come PASS perché l'altro modello usa un algoritmo diverso.

## C. Confronto puntuale con la specifica originale

Riferimenti: `SPEC_STACCO.md` approvata12dicembre e `sviluppo/MOTORE_STACCO_STATICO.md`. La richiesta più recente dell'utente prevale.

| Requisito | Stato effettivo / lavoro residuo | Perché va esplicitato |
|---|---|---|
| Altezza + stile | Implementati; effetto dello stile provato in parte, da ricollaudare con patch | È il nucleo richiesto; non eliminare stile e non reintrodurre caviglia come comando |
| Tibia/dorsiflessione comandabile | Rimossa intenzionalmente | È una modifica richiesta, non una dimenticanza |
| Forma lombare, dorsale, scapolare | Nei prototipi gruppi sostanzialmente rigidi; mancano le curve/configurazioni articolate storiche | La richiesta «per ora» può limitare i controlli, ma non prova che una geometria sempre rigida sia equivalente. Registrare esplicitamente cosa resta differito; non dichiarare parità funzionale |
| Posizione desiderata del baricentro | Implementato principalmente libero/vincolato alla base, non un target continuo arbitrario | Appartenenza a un intervallo e inseguimento di un punto sono problemi diversi |
| Presa e lunghezze rigide | Incorporate e testate storicamente, ricontrollo dopo patch | Verificare entrambe le mani reali e le matrici applicate, non solo equazioni simmetriche |
| Sbarra inizialmente a terra e verticale | Implementazione nominale presente | Specifiche storiche contemplavano anche scorrimento iniziale per liberare la gamba. I prototipi scelgono una verticale dalla chiusura; documentare compatibilità e configurazioni rifiutate, senza introdurre spostamenti di compensazione |
| Contatto tibia–ginocchio–coscia | Profilo approssimato, difetto A osservato | Serve controllo della superficie effettiva oltre al residuo di profilo |
| Dinamica del ginocchio/rotula del laboratorio storico | Non ricostruita integralmente | Cerniera e rotula semplificata possono mostrare spazi/disallineamenti. Non chiamarli anatomia completa senza verificarli |
| Determinismo a stesso tempo/configurazione | Test storici favorevoli | Deve sopravvivere alla correzione del ramo di B, senza warm-start determinante |
| Interpolazione dei soli comandi,60Hz | Architettura presente | Distinguere verifiche campionate da garanzia continua fra campioni |
| Ricerca ridotta senza griglia estesa | Parametrizzazione ridotta presente, ma scansioni scalari di candidati ancora utilizzate | Confrontare costo e robustezza con obiettivo originale. Non dichiarare implementato Gauss–Newton/Jacobiano: non è il metodo effettivo di questi prototipi |
| Preset principali | Nessun rapporto finale che provi copertura di tutti i preset storici | Casi scelti dagli autori non equivalgono automaticamente ai preset del prodotto |
| Ricostruzione `index.html` e `pagina/laboratorio.html` del prodotto | Non effettuata; esiste un portale autonomo | La consegna locale non integra il prodotto originale. Va affrontata dopo scelta e validazione del modello |
| Nessun push senza conferma | Push del passaggio autorizzato esplicitamente dall'utente | Questa autorizzazione non equivale a merge/deploy del nuovo motore |

Le funzioni muscolari, forze e dinamica completa erano fuori scopo già nella specifica: non aggiungerle come prerequisito inventato. Allo stesso modo, il collaudo software non richiede una nuova validazione clinica per poter essere descritto onestamente come modello didattico, ma deve rispettare i suoi vincoli dichiarati.

## D. Collaudo da completare: checklist operativa con motivazione

Ogni voce va eseguita su **entrambi** i modelli dopo le correzioni pertinenti e registrata come PASS/FAIL/non verificata/non supportata, con hash del codice e configurazione. Il file storico `matrice-collaudo.md` è una pianificazione, non il rapporto finale.

1. **Avvio reale e offline:** bloccare richieste esterne, verificare mesh, librerie, Worker, console e caricamento. Serve ad accertare che il pacchetto sia autonomo su un ambiente pulito.
2. **Pose evento:** partenza, distacco, passaggio ginocchio, chiusura eretta, ritorno. Raggiungere la quota geometrica completa senza abbassare artificialmente il massimo.
3. **Ogni campione:** entrambe le mani, distanza presa, segmenti rigidi, braccia, pavimento, verticale, contatto, finitezza dei numeri. Conservare il peggior caso con tempo/segmento, non soltanto una media.
4. **Superfici e articolazioni:** triangoli per sbarra/ossa; controllo visivo di ginocchia, rotule, polsi, spalle e piedi. Hull/vertici sono sufficienti per il minimo contro un piano, non per ogni collisione curva.
5. **Stile:** 0/0,25/0,5/0,75/1 a quote basse, medie, passaggio ginocchio e chiusura. Verificare significato coerente squat/hinge, assenza di inversioni inspiegate e messaggio quando la libertà è nulla. Variare stile anche a quota costante nel copione.
6. **Configurazioni:** presa stretta/larga/default; stance dove disponibile; corpo/carico, incluso carico nullo; equilibrio libero/vincolato; diametro dischi in B; coefficienti di massa in A. Non confondere coefficienti femminili con una geometria femminile: le mesh sono le stesse.
7. **Equilibrio:** ricalcolo indipendente dei contributi segmentali e del bilanciere dove possibile; controllare appoggi e segnalazione fuori base. Un default libero accettato non dimostra funzionamento della ricerca vincolata.
8. **Copioni:** salita/discesa asimmetriche, soste, durate diverse, quote intermedie e variazioni stile. Verificare estremi temporali non multipli di1/60 e ultimo campione; assenza di inversioni non richieste.
9. **Input invalidi:** quote negative/sopra chiusura, tempi duplicati/invertiti, righe mancanti, testo non numerico, stile fuori intervallo, configurazioni non raggiungibili. L'ultima posa valida può restare visibile solo con rifiuto esplicito; Play non deve usare dati rifiutati.
10. **Distinzione errori:** «nessuna soluzione trovata nel dominio» non è «impossibilità anatomica». Controllare messaggi UI e API, non solo booleani.
11. **Concorrenza:** modifica copione durante prepare; doppio prepare/configure; annullamento seguito da nuova richiesta; progresso tardivo; errore Worker e caricamento fallito. Le guardie erano state corrette, ma servono regressioni sull'ultima versione.
12. **Playback:** Play/Pausa/Reset ripetuti, scrubbing avanti/indietro/casuale; nessuna ricerca pesante o richiesta Worker per risolvere pose durante Play; identità delle pose a pari tempo/configurazione.
13. **Prestazioni:** caricamento, preparazione fredda/calda, memoria di copioni lunghi, latenza annullamento e reattività UI. La patch superfici di A può cambiare molto i tempi storici; non confrontarli con B come se fossero aggiornati.
14. **Visuale indipendente:** acquisire e aprire davvero immagini ogni0,3s per tutto il ciclo, almeno laterale/tre quarti, con dettagli frontali quando necessari; annotare tempi e difetti. La presenza dei PNG non prova che siano stati tutti esaminati.
15. **Telefono:**390×844, controlli raggiungibili, scena utilizzabile, nessun overflow/sovrapposizione; desktop come riferimento. Non basta testare il portale iniziale.
16. **Regressioni mirate:** dopo una modifica ripetere caso fallito e vincoli che può influenzare; evitare ripetizioni indiscriminate senza nuove ragioni.

## E. Scelte di modello che richiedono ancora giudizio

- **Indipendenza vs diversità:** due implementazioni separate non garantiscono due famiglie teoriche radicalmente diverse. Entrambe hanno adottato riduzione sagittale e chiusura analitica. Spiegare questo limite; non fingere che una sia dinamica muscolare o 3D completa.
- **Scelta finale:** non è stato scelto A o B. La priorità è correttezza e stabilità, poi leggibilità, copertura configurazioni e prestazioni misurate. A più veloce nei vecchi test non è automaticamente preferibile dopo la nuova collisione.
- **Geometria ridotta:** valutare se le semplificazioni di colonna, scapole e ginocchio sono sufficienti per il risultato che Lorenzo intende testare. Se no, pianificare recupero della cinematica originale separatamente, con dati e test; non cambiare assetti per semplice plausibilità visiva.
- **Dati e limiti:** non aggiungere ROM universali, spessori o deformazioni arbitrari per far convergere. Separare scelta numerica, dato storico e riferimento scientifico. Se viene ampliato il modello, aggiornare provenienza e motivazione.
- **Continuità e determinismo:** ottimizzare una traiettoria completa è possibile come nuova scelta progettuale, ma documentare la differenza dall'IK statico e preservare la ripetibilità. Non far dipendere la posa dalla direzione con cui l'utente trascina il cursore.

## F. Documentazione, confezionamento e integrazione ancora da fare

1. Aggiornare README A/B dopo le correzioni: attualmente i risultati e alcune descrizioni del contatto si riferiscono alla versione precedente. Il brief avverte del problema, ma la documentazione del modello stesso va riallineata.
2. Aggiornare changelog con modifica, motivo, prove ed esito. Conservare i backup finché utili, poi distinguere chiaramente codice eseguito da esperimenti.
3. Produrre rapporto indipendente finale per ciascun modello e confronto complessivo. Mancano conclusione, elenco residui e accettazione motivata.
4. Associare risultati nuovi a commit/hash, data, versione browser/runtime, copione, configurazione e tolleranze. I JSON storici senza vincolo al codice corrente sono prove storiche, non certificati trasferibili.
5. Rendere portabili i test: molti script assumono cwd del pacchetto, localhost8765 e percorsi assoluti del Mac. Fornire argomenti o istruzioni precise; verificare una copia pulita. Non occorre riscrivere ogni script esplorativo se viene etichettato come storico.
6. Verificare attribuzioni/licenze degli asset riusati e vendor nella consegna finale. Lo snapshot conserva quelle esistenti; non ha costituito una revisione legale o una nuova decisione di licenza del progetto.
7. Documentare consumo di memoria e limiti supportati. Copioni lunghi memorizzano pose complete; non presumere scalabilità soltanto perché8s funzionano.
8. Aggiornare portale/LEGGIMI con stato finale reale e rapporto. Oggi il portale apre i prototipi, non indica una selezione approvata.
9. Preparare l'integrazione nel laboratorio storico solo dopo la scelta: punti di ingresso, compatibilità dei comandi, asset, builder e regressioni delle altre modalità. La ricostruzione del vero `index.html`/`pagina/laboratorio.html` non va confusa con `outputs/index.html`.
10. Conservare possibilità di confronto/rollback del motore storico. Eventuali merge o deploy sono un passo distinto dal passaggio su GitHub e vanno gestiti secondo le istruzioni dell'utente e del repository.

## G. Ordine consigliato per riprendere senza ripetere il lavoro

1. Checkout del ramo handoff e lettura dei due documenti; verifica hash e diff dei backup.
2. Riproduzione minima A e B su codice attuale; salvataggio baseline nuova, separata dalla storica.
3. Correzione difetti bloccanti, test stretti intorno ai casi falliti e regressioni vincoli.
4. Collaudo indipendente completo con matrice e immagini effettivamente osservate.
5. Decisione esplicita sulle lacune rispetto alla specifica e sulla versione da integrare.
6. Documentazione finale e, se rientra nel lavoro concordato, integrazione verificata nel prodotto.

Per ridurre consumo e confusione: non incollare interi JSON di migliaia di pose, estrarre minimi/massimi e controesempi; non far rileggere a ogni agente tutto il repository; usare compiti delimitati; mantenere rapporti compatti e aggiornati. Non sacrificare la verifica dei difetti per risparmiare: eliminare lavoro duplicato, non le prove necessarie.

## H. Cosa non sappiamo e non va inventato

Non conosciamo un conteggio esatto del consumo per agente. Non abbiamo una conclusione positiva della patch superfici A, né una correzione approvata della continuità B. Non abbiamo prova che tutti i preset storici siano supportati o che tutti gli screenshot salvati siano stati esaminati. Non abbiamo una validazione biomeccanica sperimentale, né un confronto prestazionale aggiornato delle ultime patch. Non è stato deciso un vincitore e non è stata completata l'integrazione nel sito.

Queste sono incertezze da risolvere o dichiarare, non autorizzazioni a scrivere risultati presunti. Il passaggio conserva quanto è materialmente disponibile; non può ricostruire decisioni o esecuzioni che non sono state registrate.
