# Passaggio di consegne a Claude Code — progetto Squat, sezione Stacco

Data: 15 dicembre 2026. Autore del passaggio: Codex, su richiesta esplicita di Lorenzo.

## Leggere prima di intervenire

**Il lavoro NON è concluso e NON ha superato il collaudo finale.** Esistono due applicazioni locali utilizzabili, costruite da due agenti indipendenti, e materiale di collaudo di un terzo agente. Restano difetti geometrici e di continuità. Alcuni file sono stati modificati dopo gli ultimi test: i JSON con risultati positivi non certificano automaticamente il codice attuale.

Questa directory contiene uno snapshot del lavoro, non un'integrazione nel prodotto. Non sostituire il laboratorio storico e non pubblicare il sito solo perché questo ramo è su GitHub. L'utente ha richiesto la pubblicazione del brief per consentire a Claude di proseguire; il ramo e la PR servono al passaggio di consegne.

Percorso nel repository: `sviluppo/handoff-stacco-2026-12-15/`. Nel seguito i percorsi `outputs/` e `work/` sono relativi a questa directory. Il file `SNAPSHOT-SHA256.json` identifica gli artefatti copiati, inclusi codice, immagini e risultati storici. Non contiene un'approvazione dei risultati.

## Registro dettagliato del lavoro residuo

Leggere anche [DA_COMPLETARE.md](DA_COMPLETARE.md): contiene motivazioni, criteri di chiusura dei difetti, confronto con ogni area della specifica storica, checklist di collaudo, lacune funzionali, documentazione e integrazione ancora mancanti. È parte integrante di questo passaggio.

## 1. Richiesta dell'utente e correzioni di ambito

La sequenza delle richieste è stata:

1. Elencare cosa deve fare il progetto Squat nella sezione Stacco.
2. Proporre come implementarlo meglio.
3. Eliminare il comando della caviglia, inizialmente descritto come «lasciamo solo altezza PER ORA», e applicare la proposta.
4. Far lavorare due agenti separati che ricostruiscano il modello da zero, senza influenzarsi: uno riflessivo, con ricerca dello stato dell'arte e attenzione all'ottimizzazione; uno con approccio inventivo.
5. Farli arrivare a modelli finiti e testabili; affidare poi il collaudo a un terzo agente nel ruolo di utente finale, provando varie configurazioni. Proseguire fino al completamento dell'intero processo.
6. Correzione esplicita successiva: «no, devi lasciare anche la slider più hip hinge o più squat».
7. Dopo interruzioni per limiti di utilizzo: «Riparti», richieste di stato e spiegazione del consumo.
8. Richiesta attuale: brief dettagliato su GitHub affinché Claude Code possa continuare.

**Ambito effettivo: due comandi cinematici, altezza del bilanciere + stile più squat ↔ più hip hinge.** Caviglia, ginocchio, anca e tronco sono risultati, non slider indipendenti del movimento. Le configurazioni statiche supportate restano fisse durante la singola alzata. Non reinterpretare «solo altezza» ignorando la correzione sullo stile.

## 2. Origine del progetto e isolamento del lavoro

Repository: https://github.com/dmax23-it/laboratorio-squat . Checkout storico sul Mac: `/Users/lorenzo/Documents/anatomia3d`. Ramo di partenza: `motore-stacco-statico`, commit `6c8a87aeae3a335d0a810dd767bbb400068415d5`.

Sono stati letti `CLAUDE.md`, `SPEC_STACCO.md`, `sviluppo/MOTORE_STACCO_STATICO.md`, codice e dati anatomici pertinenti. Questi documenti restano contesto importante; alcune istruzioni precedenti sul comando caviglia e sull'interpolazione sono superate dalle richieste successive e dalla proposta accettata. `work/provenienza.json` conserva gli hash di quattro file sorgente chiave.

Workspace Codex originale: `/Users/lorenzo/Documents/Codex/2026-12-13/ele`. I costruttori hanno ricevuto copie separate in `work/strada-a/base` e `work/strada-b/base`. Quelle copie di base non sono duplicate in questo pacchetto: il repository conserva il riferimento originale. Gli script di estrazione possono ancora riferirsi a quei percorsi locali e richiedere adattamento su un'altra macchina.

Il progetto storico è rimasto invariato; al controllo prima del passaggio il checkout originale risultava pulito. Nessun merge, deploy o sostituzione del prodotto è stato eseguito. La consegna locale autonoma era in `outputs/`.

## 3. Proposta architetturale e motivazioni

La proposta applicata separava tre livelli:

- **Solutore statico**: riceve quota, stile e configurazione; ricava una posa con lunghezze rigide, presa chiusa e contatto. Distingue vincoli obbligatori da preferenze. Uno stile desiderato non deve compensare una violazione geometrica.
- **Preparazione della traiettoria**: interpola i comandi temporali con curve monotone, risolve ogni campione a 60 Hz in un Web Worker, verifica tutti i campioni e abilita Play soltanto quando l'intera traiettoria è accettata.
- **Rendering/playback**: applica matrici delle pose già calcolate, usando il campione temporale più vicino. Non esegue il solver durante Play e non interpola angoli di due scheletri assumendo che i vincoli restino chiusi.

Motivi: evitare dipendenza dalla storia dello scrubbing, ridurre blocchi UI e ricerche pesanti per fotogramma, rendere deterministici risultati e diagnostica, non spacciare fallback approssimativi per pose valide. La verifica a 60 Hz non costituisce una prova matematica di validità fra i campioni.

Worker, avanzamento, annullamento e identificatori/versioni delle richieste servono a impedire che un calcolo vecchio riabiliti Play dopo una modifica del copione o della configurazione. Il collaudo deve verificare anche questi casi, non soltanto il movimento nominale.

## 4. Organizzazione degli agenti e interruzioni

- `strada_a`: ricerca, scelta del metodo, costruzione indipendente A, propri test.
- `strada_b`: seconda costruzione indipendente B, propri test.
- `collaudo_utente`: verifiche numeriche, geometriche e visive indipendenti, senza scrivere i motori.
- Coordinatore Codex: recupero contesto, isolamento copie, criteri di accettazione, revisione dei risultati, segnalazione ai rispettivi autori, portale locale, avvio e documentazione.

Gli autori erano istruiti a non leggere la soluzione dell'altro. Le segnalazioni di errore venivano inoltrate al relativo autore. Questo ha prodotto due implementazioni effettivamente separate, ma entrambi hanno scelto una riduzione sagittale con vincoli geometrici analitici; non bisogna descriverle come due simulazioni fisiologiche complete.

Il lavoro è stato interrotto più volte dai limiti di utilizzo dell'account. All'ultima ripresa tutti e tre gli agenti hanno nuovamente terminato con errore di limite prima del completamento. Le richieste di correzione erano state inviate; questo non significa che le correzioni fossero concluse. L'impiego simultaneo di costruttori, tester e coordinatore, con molto contesto e immagini, ha aumentato il consumo; non è disponibile una ripartizione esatta per agente. Per continuare conviene usare riproduzioni piccole, confronti mirati e rapporti compatti, evitando riletture di tutti i grandi JSON e screenshot.

## 5. Strada A: metodo, file e stato

Directory: `outputs/strada-a/`. File principali: `solver.js`, `worker.js`, `app.js`, `index.html`, `style.css`, `anatomia.json`, `vendor/`, `README.md`, `RICERCA.md`, `CHANGELOG.md`, `LICENSE.txt`.

### Metodo prima dell'ultima correzione incompleta

- Dati reali BodyParts3D, circa 219 mesh ossee; calibrazione della presa estratta una volta dal renderer storico. Il nuovo motore non richiama il vecchio solver.
- Catena sagittale ridotta, segmenti rigidi; scelta di una coordinata del femore in funzione dello stile.
- Caviglia risolta tramite ricerca scalare con isolamento degli intervalli e bisezione sul contatto.
- Spalla ricavata analiticamente dall'intersezione dei cerchi di tronco e braccio, tenendo conto della distanza laterale dovuta alla presa.
- Coordinata sagittale della sbarra fissata in relazione alla chiusura eretta; quota massima nominale default circa **600,296 mm sollevati** sopra la posizione iniziale dei dischi.
- Preferenza numerica di stile originaria: `-(24 + 44*(1-style)) * (1-height/lock)^0.62`. È una regola di selezione UI, non una legge biomeccanica.
- Contatto inizialmente basato su sezioni del profilo cutaneo e raccordo presso la rotula. Questo si è rivelato insufficiente rispetto alle superfici triangolari delle ossa.
- Configurazioni: presa, stance, massa corporea, carico, equilibrio libero/vincolato; alcuni dati sono accessibili soltanto via API. Consultare il README per i nomi esatti.
- Worker con cache e punti di interruzione cooperativi; generazioni delle richieste per invalidazione. Sistemata anche la gestione di errori Worker e richieste pendenti.

### Ricerca tecnica

`RICERCA.md` conserva fonti e motivazioni: Cohn et al. sulla cinematica inversa analitica con vincolo bimanuale; documentazione Drake su IK e ottimizzazione di traiettorie; materiale MIT sulla pianificazione; Ceres sui minimi quadrati non lineari; provenienza e licenza BodyParts3D. Le fonti hanno informato l'architettura, non validato clinicamente questo modello. Nessun nuovo limite anatomico universale deve essere inferito dai domini numerici di ricerca.

### Risultati storici prima della patch alle superfici

`test-numerico.cjs`: sei configurazioni, 481 pose per configurazione secondo il rapporto dell'autore; residuo massimo di chiusura del polso circa 1,50e-5 mm, contatto del profilo sotto 1e-6 mm, determinanti di rotazione unitari, minimo dal pavimento nullo. Alcune verifiche sui vertici, non tutte sulle superfici.

`test-browser.py` e rapporti `controlli/`: UI desktop/mobile, invalidazione dopo modifica, doppia preparazione e doppia configurazione con prevalenza della richiesta recente, stile applicato al copione, nessun errore JS riportato. Ultimo tempo nominale riferito dall'autore: circa 163 ms per 481 pose e massimo incremento angolare circa 0,905° per campione. **Non usare queste prestazioni come misure della patch attuale alle superfici.**

Il collaudatore aveva trovato lunghezze rigide entro circa 8e-13, scale unitarie, appoggi a quota zero e chiusura eretta. Aveva esaminato la sequenza laterale a passi di 0,3 s. Ciò non ha escluso una collisione più sottile.

### Difetto bloccante A e patch salvata

Il test indipendente `work/collaudo/surface_a.py`, sulle pose archiviate, calcola la distanza dell'asse della sbarra dai triangoli proiettati nel piano sagittale, non soltanto dai vertici. Risultato: **11,248519754 mm** a **t=1,4666667 s e t=7,5333333 s**, su entrambe le gambe, contro raggio sbarra **14,5 mm**: penetrazione circa **3,25 mm**. Il minimo sui soli vertici era circa 14,46 mm e aveva nascosto il problema. Dati in `outputs/collaudo/strada-a/ciclo/triangle-clearance.json`.

**Il solver attuale nello snapshot contiene già una modifica parziale**: funzioni di inviluppo dei triangoli (`triangleEnvelope`, alberi delle superfici ossee) integrate nel contatto. È stata trovata nei file durante la preparazione di questo brief, dopo le interruzioni. Non c'è un rapporto finale che certifichi la correzione, la continuità o le prestazioni di questo codice. Conservati `work/strada-a/solver-prima-superfici.js` e `patch_surface.py` per il confronto. Non annullare o approvare la patch senza studiarla e riprodurre il caso.

## 6. Strada B: metodo, file e stato

Directory: `outputs/strada-b/`. File principali: `solver.js`, `worker.js`, `app.js`, `model.json`, `anatomia.json`, `index.html`, `style.css`, `README.md`, test e risultati.

- Solver JavaScript autonomo, utilizzabile anche in Node; Three.js è usato nel rendering.
- Costruzione della chiusura eretta per prima. Configurazione nominale corrente: presa 500 mm, massa 80 kg, carico 100 kg, diametro dischi 450 mm, equilibrio libero. Chiusura nominale circa **590,729343 mm sollevati**.
- Contatto con profilo corporeo; femore come coordinata libera; caviglia dal contatto; tronco da intersezione analitica di cerchi.
- Ricerca dei bordi di una famiglia ammissibile; stile seleziona entro la famiglia. Nell'ultimo 25% dell'altezza una preferenza smoothstep converge all'eretto.
- Nel codice corrente sono presenti equazioni analitiche per radici del contatto su segmenti e vertici, più ricerca sul raccordo del ginocchio. Esistono backup/intermedi in `work/strada-b/solver-before-continuity.js` e `analytic-ankle.txt`; confrontarli per capire le modifiche interrotte.
- Configurazioni: presa, massa, carico, diametro dischi, equilibrio. Stance fissata dal dataset: non è un modello sumo regolabile.
- Worker, controllo di ogni campione e cancellazione; riparate gare fra preparazione/configurazione e modifica. Lo slider stile ora modifica le righe del copione, dopo una correzione del comportamento iniziale.

### Risultati storici e difetto bloccante

Test autore: 363 pose su tre configurazioni con esito positivo sulle metriche del modello. Rapporto browser storico: circa 7,52 s per 481 campioni; nessun errore JS o richiesta esterna, determinismo nello scrubbing, nessun messaggio al Worker durante Play, mobile senza overflow; scarti delle geometrie renderizzate nell'ordine di 0,0002 mm. Questi numeri descrivono quella esecuzione, non una garanzia sull'ultima revisione.

Il coordinatore ha rilevato nel rapporto **un salto di circa 5,0987° in un campione**. L'autore lo ha localizzato fra **+310,13 e +315,04 mm**, a **t≈2,55–2,567 s**: il ginocchio passa da **53,08° a 47,98°**. Diagnosi dell'autore: cambia il bordo della famiglia di soluzioni usato dallo stile; non è semplice errore di precisione dei residui.

L'autore stava correggendo la selezione del ramo/bordo e verificando un intorno più fitto. **Non è arrivata una consegna verificata.** La scansione dei bordi e la scelta del primo candidato vanno analizzate; non mascherare il salto interpolando angoli, perché si perderebbe la chiusura dei vincoli. Anche B richiede il test sulle superfici triangolari, non soltanto sul suo profilo di contatto.

## 7. Limiti comuni e differenze rispetto alla biomeccanica completa

Entrambe le versioni sono modelli cinematici ridotti. Le ossa non sono scalate, ma questo non dimostra correttezza anatomica di ogni articolazione.

- Ginocchio ridotto a cerniera sagittale, senza rollback e screw-home completi del laboratorio storico. Rotula rigidamente associata al femore in A o con rotazione geometrica intermedia in B.
- Bacino, colonna e cintura scapolare trattati sostanzialmente come gruppo rigido; non è implementato l'intero controllo delle configurazioni lombare/dorsale/scapolare del progetto precedente.
- Non c'è simulazione generale di collisioni fra tutte le ossa, cartilagini o tessuti molli.
- Profili cutanei non parametrizzati dalla massa. Il peso cambia il baricentro, non la forma del corpo.
- Equilibrio vincolato significa proiezione del baricentro nella base sagittale; non è stabilità dinamica né simulazione delle forze.
- La geometria della presa deriva dalla calibrazione storica; non si risolve una nuova prono-supinazione fisiologica completa a ogni posa.
- In B il default segnalava superamento di circa 5° del riferimento passivo anca 130°. È un avviso dichiarato, non prova di accettabilità clinica.
- Le tolleranze numeriche, ad esempio 0,05 mm in B, non sono tolleranze biologiche. Un dominio di ricerca non è un limite anatomico validato.

**Dichiarare una semplificazione non autorizza a ignorare un difetto visibile o una compenetrazione.** Valutare esplicitamente se i limiti soddisfano la richiesta originale prima di proporre l'integrazione. Non presentare questi prototipi come ricostruzione completa di tutta la cinematica articolare storica.

## 8. Collaudo indipendente: cosa è disponibile e cosa manca

Criteri completi in `work/criteri-collaudo.md`; matrice iniziale in `outputs/collaudo/matrice-collaudo.md`. La nota storica «nessuna pubblicazione» descriveva la consegna locale; la successiva richiesta autorizza questo passaggio su GitHub, non un deploy.

Script del terzo agente in `work/collaudo/`:

- `inspect_ui.py`: inventario browser/UI offline desktop e telefono.
- `test_a.py`, `capture_a.py`, `geometry_a.py`, `surface_a.py`: acquisizione, verifica mesh e controllo superfici A.
- `capture_b.py`, `surface_b.py`: acquisizione e controllo B.
- `runtime_cases.py`: casi di playback, scrubbing, stili, quote non valide, copioni alternativi e concorrenza. La presenza dello script non significa che tutti i casi siano stati completati.

Evidenze: screenshot laterali e a tre quarti a intervalli di 0,3 s, JSON delle 481 pose, matrici effettivamente renderizzate, geometria indipendente e distanza dai triangoli. In A la collisione è confermata sui dati archiviati. In B il collaudo indipendente era ancora in corso. **Non esiste un rapporto finale PASS di entrambi i modelli.**

Verifiche ancora necessarie: rigenerare le pose con gli attuali solver; riaprire immagini aggiornate; provare presa stretta/larga, stili estremi/intermedi, masse/carichi, equilibrio, stance ove supportata; quota iniziale, chiusura, discesa; pause e copioni con tempi diversi; richieste impossibili; annullamento e cambi concorrenti; desktop/mobile; nessun calcolo pesante durante Play. Verificare su entrambi i lati e sulle mesh, non soltanto sulle metriche interne del solver.

## 9. Come avviare e riprodurre

Dalla radice di questo pacchetto:

```sh
python3 outputs/avvia.py --open
```

Portale: `http://127.0.0.1:8765/`; versioni `/strada-a/` e `/strada-b/`. Il server ascolta su localhost. Tutte le librerie sono incluse; non servono CDN. Non aprire gli HTML tramite `file://`, perché Worker e fetch richiedono HTTP. Se la porta è occupata: `python3 outputs/avvia.py --port 8768 --open`; adattare gli script con URL hardcoded.

Sul Mac originale: Node `/opt/homebrew/bin/node`; Python con NumPy/SciPy/Playwright e Chromium in `/Users/lorenzo/Documents/anatomia3d/.venv/bin/python`. Altrove installare le dipendenze in un ambiente dedicato; non assumere che quel percorso esista.

Test degli autori, dalle rispettive directory:

```sh
cd outputs/strada-a
node test-numerico.cjs
python test-browser.py http://127.0.0.1:8765/strada-a/
```

```sh
cd outputs/strada-b
node test-solver.cjs
python test-browser.py http://127.0.0.1:8765/strada-b/
```

Leggere l'inizio di ogni script per cwd, argomenti e percorsi prima di eseguirlo. Gli script indipendenti usano perlopiù percorsi `outputs/...` e vanno lanciati dalla radice di questo pacchetto. `surface_a.py` analizza pose già salvate: prima rigenerarle con `capture_a.py`, altrimenti si misura ancora il vecchio solver. Conservare separatamente evidenze storiche e nuove.

### API browser

Entrambe espongono `window.stacco`; attendere `stacco.stato().pronto`.

A: `configura`, `risolvi(height,style)`, `prepara([{t,h,stile},...])`, `vaiA(t)`, `stato`, `misure`, `punti`, `matrici`, `campioni`, `copione`, `vista`, `play`, `pausa`, `annulla`. Quota massima in `stato().info.lock`.

B: `configura`, `risolvi(height,style)`, `prepara([{t,h,style},...])`, `vaiA(t)`, `stato`, `misure`, `geometria`, `campioni`, `copione`, `vista`, `play`, `pausa`, `annulla`. Quota massima in `stato().max`.

Attenzione alla differenza **`stile` in A / `style` in B** nei copioni API. Le viste includono `laterale`, `frontale`, `trequarti`. La geometria renderizzata è esposta proprio per controlli indipendenti. Consultare i README per i dettagli e verificare sempre il codice attuale.

## 10. Cosa ha fatto il coordinatore oltre ai modelli

Ha definito i criteri di collaudo, mantenuto indipendenti gli autori, verificato risultati e segnalato gare UI e limiti dei controlli solo sui vertici. Ha predisposto `outputs/index.html`, `LEGGIMI.md`, `avvia.py`, `Apri laboratorio.command` e manifest del laboratorio; verificato il portale su desktop 1440×900 e telefono 390×844, senza dipendenze di rete. Ha avviato il server locale e aperto A nel browser dell'app. Questi controlli del portale non equivalgono a collaudo biomeccanico.

Per questo passaggio ha creato un clone separato del repository, copiato i due prototipi e le evidenze, conservato script intermedi e backup rilevanti e prodotto un inventario SHA-256. Non ha ripreso l'implementazione né certificato patch durante la redazione del brief.

## 11. Piano concreto per Claude Code

1. Leggere questo brief, istruzioni del repository e README delle due strade; confrontare richieste più recenti con specifiche storiche. Non reintrodurre lo slider caviglia.
2. Conservare lo snapshot e creare una propria branch di continuazione. Controllare i diff fra solver attuali e backup pre-correzione.
3. Avviare il laboratorio e ottenere una baseline aggiornata separata dai vecchi JSON. Annotare commit/hash del solver in ogni nuovo rapporto.
4. A: riprodurre i punti t=1,4667/7,5333, valutare patch inviluppo triangolare, verificare non penetrazione, presa, continuità e costo computazionale. Confermare che la proiezione sull'asse rappresenti correttamente la parte fisica della sbarra coinvolta.
5. B: riprodurre il salto intorno a quota310–315 mm; stabilizzare scelta di ramo/famiglia senza dipendenza dalla storia né interpolazioni che aprano la catena. Ripetere campionamento fitto e stili/configurazioni diversi. Eseguire anche controllo superfici.
6. Riportare gli errori trovati agli autori o risolverli in fasi separate mantenendo tracciabilità delle due strade. Non occorre riscrivere tutto da zero: è già stato fatto.
7. Eseguire il collaudo indipendente completo, inclusa visione effettiva dei fotogrammi ogni0,3s e dei punti critici. Distinguere test autore, test indipendente, limiti modellistici e bug aperti.
8. Produrre un rapporto finale con esito verificabile, aggiornare README/changelog, confrontare prestazioni solo dopo correttezza. Se non passa, indicare ciò che manca senza chiamare il lavoro finito.
9. Solo dopo decidere quale modello integrare e come recuperare eventuali capacità articolari storiche mancanti. Questo snapshot non sceglie un vincitore e non autorizza automaticamente un deploy.

## 12. Dati, licenze e avvertenze di riproducibilità

Mesh BodyParts3D, variante simmetrizzata già presente nel progetto. Attribuzione: **BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International**. Le fonti e le licenze sono nei README; vendor Three.js/OrbitControls r128 sotto MIT. Masse segmentali de Leva già incorporate nei dati storici. Non sono stati aggiunti nuovi limiti anatomici di letteratura come verità universali.

Nessun dato di account o credenziale è necessario per usare il laboratorio. I percorsi assoluti presenti negli script descrivono l'ambiente di sviluppo; adattarli, non ricostruire alla cieca le directory personali. I file grandi di pose e immagini sono intenzionalmente inclusi come prove e riproduzioni; leggerli con script riassuntivi anziché riversarli interamente nel contesto.

**Criterio di completamento rimasto aperto:** due modelli testabili, errori bloccanti corretti, verifica indipendente su più configurazioni e rapporto finale. Al passaggio questi requisiti non sono ancora tutti soddisfatti.
