# Laboratorio stacco — due implementazioni indipendenti

## Apertura

Su questo Mac fai doppio clic su **Apri laboratorio.command**, oppure esegui nella cartella della consegna:

```sh
python3 avvia.py --open
```

Il laboratorio si apre su `http://127.0.0.1:8765/`. Il server ascolta soltanto sul computer locale. Per chiuderlo, premi Ctrl+C nel terminale che lo esegue. Se la porta è occupata da un altro programma, usa `python3 avvia.py --port 8768 --open`.

Apri il portale attraverso il server: i Worker e il caricamento dei dati richiedono HTTP locale. Le librerie grafiche e i dati anatomici sono inclusi nella consegna.

## Comandi richiesti

- Altezza del bilanciere, misurata dalla posizione dei dischi a terra.
- Preferenza di stile: più squat ↔ più hip hinge.
- Caviglia, ginocchio e tronco sono calcolati dal modello.

Le configurazioni statiche disponibili in ciascuna versione rimangono fisse durante l'alzata. Il controllo dello stile sceglie tra pose compatibili con i vincoli; la libertà può ridursi alle quote vicine alla chiusura.

## Contenuto

- `strada-a/`: prima implementazione, ricerca tecnica e risolutore indipendente.
- `strada-b/`: seconda implementazione, costruzione geometrica indipendente.
- `collaudo/`: prove svolte da un terzo agente, che non ha scritto i due motori.
- `index.html`: accesso alle due versioni.

Le istruzioni specifiche, le API di verifica e le semplificazioni di ciascuna versione sono documentate nelle rispettive cartelle. L'esito del collaudo va letto insieme a questi limiti: la verifica del software non equivale a una validazione biomeccanica sperimentale.

## Provenienza e reversibilità

I costruttori hanno lavorato in copie separate dello stesso progetto di partenza, senza scambiarsi le soluzioni durante lo sviluppo. Il progetto originale in `Documents/anatomia3d` e il sito pubblicato non sono stati sostituiti. Questa consegna è autonoma e può essere rimossa senza cambiare l'originale.

Dati anatomici: **BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International**. Le ossa provengono dal dataset simmetrizzato già utilizzato nel progetto di Lorenzo.
