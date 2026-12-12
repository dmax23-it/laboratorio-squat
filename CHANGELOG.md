# Registro delle modifiche

Registro condiviso per Lorenzo, Codex e Claude Code. A ogni modifica aggiungere: richiesta, comportamento cambiato, file, verifiche e limiti rimasti. Salvare un commit separato per ogni intervento coerente. Non pubblicare senza conferma di Lorenzo.

## 11 dicembre 2026 — Transizione continua della sbarra nello stacco

- Richiesta: eliminare il distacco improvviso della sbarra e i crash quando si modifica caviglia/punto del piede.
- `pagina/laboratorio.js`: la partenza resta vincolata al terreno all'istante 0; il sollevamento e l'allineamento sbarra–spalle entrano progressivamente; il cambio da caviglia automatica a numerica viene interpolato; il copione predefinito usa `Dal copione, il tronco compensa`.
- Verifiche: ricostruzione, `node --check`, controlli indipendenti su copione automatico e numerico e controllo visivo Chromium. Nessun crash o errore JavaScript; terreno e traiettoria continui. Gli avvisi di presa/baricentro restano quando la configurazione scelta è geometricamente incompatibile.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## 11 dicembre 2026 — Sbarra aderente alla gamba e presa fissa

- Richiesta: evitare che la sbarra si separi dalla tibia e rimuovere l'avviso di presa troppo stretta senza allargare la presa durante il movimento.
- `pagina/laboratorio.js`: la sbarra resta su `profiloGambe` per tutta la traiettoria; rimossa la correzione diretta verso la verticale delle spalle e rimossa la presa adattiva dinamica.
- Verifiche: tre controlli indipendenti su copione automatico e caviglia numerica; presa entro pochi millimetri, profilo aderente, nessun avviso di presa, nessun crash o errore JavaScript. Gli avvisi di baricentro fuori dal piede restano quando richiesti dalla configurazione.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## 11 dicembre 2026 — Guide degli angoli nello stacco

- Richiesta: modificare la caviglia facendo adattare automaticamente gli altri angoli, senza salti o configurazioni paradossali.
- `pagina/laboratorio.js`: aggiunta la regola `Angoli` con quattro guide (automatici, caviglia, ginocchio, tronco). La sbarra segue `profiloGambe`, la presa resta fissa e la transizione di sollevamento è anticipata in modo continuo.
- Verifiche: quattro guide × equilibrio libero/vincolato, caviglia 15° e ginocchio 70°; nessun crash/NaN, presa chiusa, profilo aderente e variazioni monotone. Controllo visivo precedente confermato su default e copione numerico.
- Per annullare: revert del commit dedicato e ricostruzione con il comando abituale.

## 10 dicembre 2026 — Sbarra vincolata al terreno quando la caviglia è imposta

- Richiesta: cambiando il punto del piede, evitare che la sbarra dello stacco si sollevi dalla quota del pavimento o faccia crashare la pagina.
- `pagina/laboratorio.js`: quando la caviglia viene dal copione e la soluzione iniziale porta la sbarra fuori dal pavimento, il risolutore la riporta alla quota del terreno e cerca la posizione sagittale compatibile con le braccia tese. Il controllo vale sia se la sbarra si solleva sia se entra sotto il terreno; non cambia la caviglia automatica.
- Verifiche: copione `terra | terra`, punto del piede 80%, caviglia 10°, a 0 e 0,8 s: `barra_y` resta 225, `sottoTerra=false`, nessun errore JavaScript o crash. La posa può ancora mostrare avvisi quando la presa o il baricentro non sono compatibili.
- Per annullare: revert del commit dedicato e ricostruzione delle pagine.

## 10 dicembre 2026 — Partenza dello stacco vincolata alla sbarra a terra

- Richiesta: all'istante 0 la sbarra deve restare vincolata al pavimento e il resto della posa deve adattarsi, anche con caviglia numerica.
- `pagina/laboratorio.js`: `partenza()` conserva l'assetto naturale della partenza automatica quando la caviglia viene dal copione; l'eventuale adattamento sagittale viene lasciato alla sbarra a terra. Non ricade più sul ginocchio minimo quando la vecchia condizione dell'inclinazione del braccio non ha soluzione.
- Verifiche: con caviglia 10°, 20° e 30° e righe `terra`, la sbarra resta a quota pavimento; a 30° scivola in avanti e l'avviso resta visibile. Nessun errore JavaScript; ricostruiti `index.html` e `pagina/laboratorio.html`.

## 10 dicembre 2026 — Pannello e barra di riproduzione regolabili

- Richiesta: rendere regolabili le dimensioni del pannello, nascondibili le etichette a schermo e la barra di riproduzione, con posizione scelta dall'utente.
- `pagina/laboratorio_modello.html` e `pagina/laboratorio.js`: aggiunta la sezione `Schermo e controlli`. Su computer si regola la larghezza del pannello; su telefono la quota verticale della scena. Etichette, misure/HUD e barra di riproduzione hanno interruttori; la barra può stare in alto, in basso, a sinistra o a destra (su telefono i lati ricadono in basso per mantenere i controlli usabili). Le preferenze sono salvate in `localStorage`.
- Verifiche: ricostruiti `index.html` e `pagina/laboratorio.html`; `node --check pagina/laboratorio.js`; Chromium a 1280×800 e 390×844, nessun errore JavaScript né overflow orizzontale.

## 10 dicembre 2026 — Sbarra che scivola in avanti nello stacco

- Richiesta: quando la caviglia impostata nel copione porta la tibia contro la sbarra a terra, consentire alla sbarra di scorrere in avanti e avvisare l'utente.
- `pagina/laboratorio.js`: nella posa con caviglia numerica il risolutore mantiene l'asse della sbarra alla quota del pavimento e cerca la posizione sagittale a partire dal primo contatto del profilo geometrico della gamba. La misura `barra_scivola` e l'avviso mostrano lo spostamento calcolato; con caviglia automatica il comportamento resta invariato.
- Verifiche: ricostruiti `index.html` e `pagina/laboratorio.html`; `node --check pagina/laboratorio.js`; test Chromium con copione `terra | terra`, caviglia 10–50° e nessun errore JavaScript.
- Limite: il modello può segnalare anche che braccia o baricentro non rendono realizzabile la posa; il limite numerico interno della ricerca sagittale è solo di convergenza, non un valore anatomico.

## 10 dicembre 2026 — Più spazio alla scena sul telefono

- Richiesta: rendere più grande la scena mobile e ridurre il riquadro di riproduzione.
- `pagina/laboratorio_modello.html`: sotto 760 px la scena passa dal 58% al 70% dell’altezza disponibile e il pannello resta al 30%. I pulsanti della riproduzione e della velocità passano a circa 30 px; slider e manopole sono ridotti proporzionalmente.
- Verifiche: schermate Chromium a 320 e 390 px, nessun overflow orizzontale; scena e controlli restano leggibili e utilizzabili.
- Ricostruiti `index.html` e `pagina/laboratorio.html`.

## 10 dicembre 2026 — Stabilizzato il ginocchio nello squat

- Richiesta: correggere i salti del ginocchio osservati da 0,57 s e da 4,85 s.
- `pagina/laboratorio.js`: il risolutore della catena chiusa usa anche il ginocchio del copione come criterio numerico quando deve scegliere tra soluzioni geometriche vicine. Il criterio è deterministico e non usa il fotogramma precedente.
- Verifiche: scansione ogni 0,01 s nei due intervalli; i salti di circa 4° sono scomparsi, nessuna inversione; stessa posa a 0,61 s raggiunta da percorsi temporali diversi identica; regressione dello stacco senza inversioni; nessun errore JavaScript.
- Ricostruiti `index.html` e `pagina/laboratorio.html`. Nessun nuovo limite o valore anatomico.

## 10 dicembre 2026 — Stabilizzato il ginocchio nello stacco

- Richiesta: eliminare il tremolio osservato intorno a 3,2–3,5 s nella discesa dello stacco.
- Causa individuata: il risolutore numerico della catena chiusa poteva convergere a soluzioni diverse vicino all’estensione del ginocchio, pur partendo dallo stesso istante.
- `pagina/laboratorio.js`: `catenaChiusa()` prova semi numerici deterministici aggiuntivi e, nello stacco, anche il valore del ginocchio del copione. Sceglie la soluzione con chiusura geometrica migliore, senza usare il fotogramma precedente.
- Ricostruiti `index.html` e `pagina/laboratorio.html`.
- Verifiche: `node --check`; scansione ogni 0,01 s tra 2,8 e 3,6 s; salto massimo del ginocchio 0,268°; stessa posa a 3,4 s raggiunta direttamente o dopo 0/3,6 s identica; nessun errore JavaScript.
- Limite: il risolutore resta un modello geometrico iterativo; non sono stati aggiunti limiti o valori anatomici.

## 10 dicembre 2026 — Caviglia regolabile nello stacco

- Richiesta: aggiungere la caviglia al copione dello stacco, mantenendo `auto`/vuoto come comportamento precedente basato sull’equilibrio.
- `pagina/laboratorio.js`: il copione dello stacco ora ha i canali `caviglia | ginocchio | tronco`; il testo `auto`, vuoto o `=` lascia la caviglia a `equilibraStacco`.
- Aggiunta la regola `Caviglia: dall’equilibrio / dal copione / dal copione, il tronco compensa`. Nel primo caso la posa resta quella precedente. Nel secondo la tibia segue il numero del copione, la sbarra continua a seguire `profiloGambe` e le braccia restano tese; il baricentro viene mostrato e viene segnalato se esce dal piede. Nel terzo il tronco cerca di compensare il baricentro; se la geometria non basta, viene mostrato l’errore residuo.
- `partenza()` e `contributi()` tengono conto di una caviglia numerica anche quando ginocchio e tronco sono `terra`.
- Ricostruiti `index.html` e `pagina/laboratorio.html`.
- Verifiche: `node --check pagina/laboratorio.js`; Chromium su copione con caviglia 20–30°, modalità dal copione, modalità con compenso del tronco e modalità automatica; nessun errore JavaScript. La modalità dal copione ha mostrato il baricentro fuori dal piede come previsto dal test.
- Limite: il compenso del tronco è geometrico; quando non esiste una soluzione nel campo del tronco, sceglie la posa con errore minore e lo segnala.

## 10 dicembre 2026 — Controlli nella scena e spiegazioni

- Richiesta: avere velocità accanto alla barra del tempo, avanti/indietro per fotogramma e spiegazioni delle etichette poco chiare.
- Velocità spostata dal pannello Movimento alla scena. Restano intervallo 0,10–2× e memoria nel browser; aggiunti −/+ di 0,05×. Il pulsante con la velocità corrente ripristina 1×.
- Fotogrammi: ogni clic mette in pausa e cambia il tempo di 1/30 s, coerente con `script/video_squat.py`. Il passo non dipende dalla velocità; si ferma agli estremi del copione. La barra del tempo accetta tempi frazionari senza arrotondarli a centesimi.
- Barra adattiva: una riga sul computer, due righe sugli schermi stretti. Sul telefono lo switch Avvisi è spostato sopra i controlli per evitare sovrapposizioni.
- Pulsanti “i” accanto ai preset, alle scelte delle regole e ai cursori. Aprono una descrizione senza applicare la regola. Finestra chiudibile dal pulsante, con Escape o dal fondo esterno; accesso alla bibliografia.
- Testi basati sul codice e sulle note esistenti. “Agonisti (70%)”: 70% dell’1RM stimato nello studio, distinto dai 33° impostati dal preset e dai kg regolabili. Verificato sull’articolo originale Bengtsson et al. 2022, https://ijspt.scholasticahq.com/article/37859. “Versione 4”: configurazione storica del modello. “Astragalo fermo”: semplificazione che mantiene l’astragalo solidale al piede.
- File sorgente: `pagina/laboratorio.js`, `pagina/laboratorio_modello.html`. Ricostruiti `index.html` e la copia locale `pagina/laboratorio.html`.
- Verifiche: browser Chromium, passo avanti/indietro esatto e arresto agli estremi, pulsanti e limiti della velocità, chiusura con Escape, descrizione del 70%, layout 1320/820/390/320 px, nessun errore JavaScript. Controllo visivo indipendente superato. Nessuna modifica alla cinematica o ai valori anatomici.
- Punto di ritorno precedente all’interfaccia: commit `6419444`. Per annullare solo questo intervento usare `git revert` sul commit «Sposta riproduzione nella scena e spiega preset e regole», quindi ricostruire anche la copia locale esclusa da Git. Evitare reset distruttivi: preservare le eventuali modifiche successive.

## 10 dicembre 2026 — Pose indipendenti dalla storia (`6419444`)

- Invalidazione dello stato dopo copia/preset/regole. Pose deterministiche, sensibilità dell’equilibrio ricalcolate e retroversione riferita alla flessione prima dei compensi.
- Stacco: mantenute solo le cache indicizzate dagli ingressi completi, con calcoli deterministici.
- Test ripetibile: `.venv/bin/python -I script/verifica_determinismo.py index.html controlli/determinismo`.
- Otto casi: matrici identiche dopo copie e salti temporali; nessun errore JavaScript. Il criterio assoluto di 1° ogni 0,02 s non è soddisfatto dal copione veloce predefinito; risultati e distinzione dalla continuità documentati nel `CLAUDE.md` locale.
## 11 dicembre 2026 — Vincolo sbarra–spalle nello stacco

- Regola predefinita impostata su `Dal copione, il tronco compensa`.
- All'istante 0 la sbarra resta a terra quando la caviglia è numerica; nella fase successiva, con caviglia impostata, presa e verticale delle spalle vengono risolte insieme.
- Celle vuote, `=` e `auto` della caviglia restano automatiche.
- Ricostruiti i file HTML e verificati Chromium, presa/allineamento e assenza di errori JavaScript.

## 11 dicembre 2026 — Caviglia guida e scorrimento stabile alla partenza

- Corretto il caso dello slider caviglia a t=0: in `Guida: caviglia` il ginocchio viene cercato su tutto l'intervallo già esposto dal cursore (0–150°) e il tronco compensa, senza allargare la presa durante l'alzata.
- La sbarra resta a terra con `terra | terra`; se necessario scorre solo in avanti lungo il profilo tibia–ginocchio–coscia e l'interfaccia mostra l'avviso di scorrimento.
- La ricerca sceglie la posizione che minimizza direttamente la distanza delle mani dalla sbarra, oltre agli errori di altezza e simmetria. Non sono stati aggiunti limiti anatomici.
- Verifiche: tre controlli indipendenti su caviglia 0°, 10°, 20°, 30° a t=0 e a 0,4/0,8 s; nessun crash, NaN o penetrazione del pavimento. La presa resta chiusa nei controlli visivi; il baricentro resta dentro il piede nei controlli numerici.
- File ricostruiti: `index.html` e `pagina/laboratorio.html`. Per annullare, revert del commit che contiene questa sezione e ricostruzione con il comando abituale.

## 11 dicembre 2026 — Tre copioni di prova dello stacco

- Aggiunti i copioni selezionabili `Squat`, `Hip hinge · tibie verticali` e `Partenza seduta → sculata`.
- Restano compatibili con il formato esistente tempo–caviglia–ginocchio–tronco.
- La traiettoria verticale bloccata dopo la partenza usa il calcolo iniziale deterministico; la sbarra non viene riposizionata in base alla storia dei fotogrammi.

## 11 dicembre 2026 — Quota del bilanciere e posa iniziale

- Aggiunto il canale opzionale `altezza` al copione dello stacco.
- Ridotta la ricerca della posa a una ricerca locale; la quota è applicata prima della risoluzione delle braccia e la presa resta fissa.
- All’istante 0 il bilanciere resta a terra e una ricerca locale del ginocchio richiude la catena rigida senza cambiare la larghezza della presa.
- Ricostruiti `index.html` e `pagina/laboratorio.html`; verificati `node --check`, `git diff --check` e controlli Chromium senza errori console o crash.

## 2026-12-11 — Stabilizzazione dello stacco
- Corretta la fase iniziale a sbarra a terra: ginocchio e tronco non vengono più interpolati prima del distacco, evitando che le mani si allontanino dalla sbarra.
- Riutilizzata la soluzione deterministica della presa a terra per ridurre il lavoro ripetuto durante la riproduzione.
- Resi visibili vicino alle schede i tre preset dello stacco: più squat, più hip hinge e partenza seduta → sculata.
- Il canale opzionale `altezza` resta disponibile nel copione; le quote automatiche predefinite non vengono forzate finché il nuovo risolutore per fotogramma non sarà completato.

## 2026-12-11 — Ritorno della sbarra a terra
- Quando l'ultima riga del copione è `terra | terra`, la posa finale richiude la catena sulla sbarra a terra invece di mantenere la quota dell'ultima fase sollevata.
- Verificati automaticamente gli istanti 0, 0,2, 2, 4, 6, 7,4 e 8 s: presa chiusa, nessun errore JavaScript e quota finale circa 226 mm (225 mm iniziali).
## 12 dicembre 2026 — Specifica approvata per il nuovo motore dello stacco

- Salvato il briefing completo in `SPEC_STACCO.md`: scopo, comandi, vincoli rigidi, forma lombare/dorsale/scapolare, risoluzione per fotogramma, traiettoria, metodo numerico e verifiche obbligatorie.
- La specifica approva un motore cinematico ridotto con vincoli incorporati, risoluzione geometrica dove possibile e ottimizzazione numerica solo delle variabili residue.
- La specifica richiede un controllo visivo ogni 0,3 s prima di ogni consegna e nessun push senza conferma.

## 12 dicembre 2026 — Stabilizzazione della posa iniziale e della traiettoria verticale

- La sbarra resta a terra fino al primo punto numerico del copione: non anticipa più il distacco mentre il corpo sta ancora cambiando assetto.
- La coordinata sagittale della posa iniziale risolta viene memorizzata per configurazione e mantenuta durante la traiettoria verticale, evitando uno spostamento avanti/indietro dovuto alla storia dei fotogrammi.
- I preset predefiniti non forzano ancora il canale `altezza`: il campo resta disponibile, ma non viene usato come quota automatica finché il nuovo risolutore non chiude sempre la catena rigida e la presa.
- Verificati 28 istanti a passo 0,3 s: nessun crash o errore JavaScript, presa entro 0,001 mm, quota iniziale stabile e traiettoria automatica monotona fino alla chiusura.

## 12 dicembre 2026 — Rientro della sbarra dopo il ginocchio

- La coordinata sagittale iniziale resta vincolata durante il passaggio della tibia.
- Quando la sbarra supera l'altezza del ginocchio, rientra progressivamente verso il profilo anteriore calcolato della coscia fino all'altezza dell'anca; il rientro usa le posizioni articolari del modello, senza introdurre limiti anatomici nuovi.
- La presa resta rigida e la larghezza non cambia. La ricerca della modalità `guida caviglia` è stata ridotta a passi di 5° nello stesso intervallo del cursore (0–150°) per evitare blocchi del browser.
- Verificati il copione predefinito ogni 0,3 s e i tre copioni di prova; nessun errore JavaScript o crash. Le configurazioni che portano il baricentro fuori dal piede continuano a mostrarlo come avviso.
## 12 dicembre 2026 — Primo motore stacco per fotogramma

- Attivato il motore `risolutore`: quando il copione contiene una quota, la sbarra è il comando geometrico e ginocchio/tronco vengono cercati a ogni fotogramma.
- La ricerca mantiene fisse lunghezza delle ossa, larghezza della presa e collegamento mani–sbarra; lo stile squat/hip hinge resta una preferenza, mentre quota, presa e baricentro hanno priorità.
- Le righe a quota zero usano sempre la posa a terra; i preset predefiniti ora hanno quote esplicite e usano al massimo 360 mm, quota verificata compatibile con la catena rigida del modello.
- Verificati sintassi, ricostruzione HTML, controllo diagnostico a quota intermedia e controllo visivo a 0, 1,8, 2,4 e 3,6 s dopo la ricostruzione finale.
## 12 dicembre 2026 — Ripristino del percorso predefinito veloce

- Il risolutore per fotogramma resta disponibile nella regola `Motore: risolutore`, ma non è più attivo di default: la ricerca completa a ogni frame rallentava la riproduzione e poteva scegliere pose incompatibili alle quote alte.
- Il preset predefinito torna al percorso di compatibilità con quote automatiche; la presa resta chiusa e il baricentro centrato nel controllo a 1,90 s.
- Controllo visivo eseguito sullo stesso istante: posa continua, mani sulla sbarra, nessun avviso o errore console.
