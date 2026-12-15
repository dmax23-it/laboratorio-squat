# Collaudo indipendente dei due stacchi

Stato iniziale: **in attesa delle implementazioni consegnate**. Nessuna approvazione del modello prima dell'esecuzione delle prove.

Il controllo combina uso dell'interfaccia, screenshot effettivi e misure geometriche dei due lati. Le metriche esposte dall'applicazione sono indizi da confrontare con geometria e immagini. Il collaudatore non ha scritto i modelli.

| ID | Prova | Evidenza e criterio |
|---|---|---|
| U01 | Avvio locale senza rete esterna | Richieste esterne bloccate; nessun errore console/caricamento; ossa riconoscibili e credito BodyParts3D |
| U02 | Comandi effettivi | Altezza e stile presenti; assenza di guida caviglia/ginocchio/tronco; altri comandi dichiarati statici |
| G01 | Partenza | Dischi tangenti al terreno, piedi appoggiati; mani destra e sinistra sulla sbarra |
| G02 | Movimento completo | Salita fino a chiusura eretta raggiungibile, pausa, discesa, ritorno identico a terra |
| G03 | Presa rigida | Misura separata mano-sbarra destra/sinistra e distanza fra mani lungo tutto il moto |
| G04 | Segmenti rigidi | Lunghezze braccia, avambracci, cosce e tibie costanti; braccia tese; articolazioni e mesh coerenti |
| G05 | Percorso e contatto | Coordinata sagittale sbarra invariata dopo distacco; confronto contatto tibia/ginocchio/coscia e mesh, nessuna penetrazione taciuta |
| G06 | Equilibrio | Baricentro visibile/diagnosticato, coerente con corpo e carico; esito equilibrio dichiarato |
| S01 | Stile | A stessa altezza provare 0%, 25%, 50%, 75%, 100%; effetto oppure assenza di libertà esplicita |
| S02 | Configurazioni | Presa minima/massima, stance, corpo/carico, colonna e vincolo equilibrio dove disponibili; registrare ciò che manca |
| C01 | Copione editabile | Tempi/altezza/stile modificabili, pausa a quota intermedia, salita/discesa asimmetriche e durata diversa |
| C02 | Quote invalide | Quote negative e irraggiungibili rifiutate con spiegazione; nessuna falsa posa valida |
| C03 | Testo invalido | Tempi duplicati/invertiti, dati mancanti e non numerici gestiti senza crash |
| P01 | Precalcolo | Worker reale, 60 pose/s; progresso; UI reattiva durante copione lungo |
| P02 | Annullamento | Annullare preparazione lunga e verificare stato coerente; nuovi parametri invalidano risultati precedenti |
| P03 | Riproduzione | Play/Pausa/Reset ripetuti; nessuna ricerca pesante durante Play |
| P04 | Ripetibilità | Confrontare stessi tempi visitati avanti, indietro e casualmente; stesso risultato indipendente dalla storia |
| V01 | Campionamento visivo | Screenshot ogni 0,3 s su tutta salita/discesa, effettivamente aperti e valutati, almeno vista laterale e tre quarti |
| V02 | Telefono | Viewport 390×844, scena leggibile, comandi raggiungibili, assenza di overflow e sovrapposizioni bloccanti |
| R01 | Ricollaudo | Dopo correzione ripetere prova fallita e regressioni pertinenti; non dichiarare completo con difetti bloccanti |

## Sequenza

1. Aprire e usare il default, registrare controlli e API pubblica consegnata, senza leggere il sorgente del risolutore.
2. Acquisire ciclo completo e dettagli mani, piedi, ginocchio e chiusura. Confrontare immagini effettive e geometria.
3. Variare stile a quote costanti e configurazioni statiche; eseguire copioni alternativi e input impossibili.
4. Stressare annullamento, obsolescenza e interazioni playback; verificare ripetibilità.
5. Ripetere uso su telefono. Documentare difetti con tempo, vista e coordinate immagine.
6. Riferire separatamente i difetti di ciascuna strada al coordinatore, poi ricollaudare.

## Esiti

- **PASS:** prova eseguita e criterio soddisfatto con evidenza.
- **FAIL bloccante:** requisito essenziale non rispettato, compresa mancata chiusura completa.
- **Limite modellistico:** semplificazione dichiarata; non trasforma in PASS un requisito essenziale fallito.
- **Non verificabile:** evidenza insufficiente o prova non eseguita; non equivale a PASS.

Le tolleranze numeriche saranno riportate insieme alle unità e ai dati misurati. Non costituiscono limiti anatomici o validazione biomeccanica clinica.
