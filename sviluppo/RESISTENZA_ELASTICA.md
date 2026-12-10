# Resistenza elastica dei tessuti molli: piano di lavoro

Ramo `resistenza-elastica`, creato il 10/12/2026 da `main` (commit 8908941). Da fare in seguito.

## Dove siamo (main)

I tessuti molli sono **solo ingombro**:
- coscia, gamba e addome sono tubi rigidi ricavati dalla pelle BodyParts3D e scalati con ANSUR II;
- oltre la compressione scelta (`compMolli`, 50%) c'è uno stop secco: il ginocchio non si flette oltre, il tronco smette di inclinarsi;
- non ci sono forze, momenti, deformazione o rimbalzo.

Codice in `pagina/laboratorio.js`:
- `contattiTessuti`: compenetrazione e compressione, angoli di inizio contatto e di blocco;
- `contattoPunti`: misura punto per punto;
- `posaT`: blocco di ginocchio e tronco;
- `aggiornaVolumi`: volumi visibili.

I dati dei tubi sono in `dati/ossa_sim/tessuti.json` (script `script/tessuti_molli.py`).

## Obiettivo

Sostituire il finecorsa con una **molla di contatto**: la forza cresce con la compenetrazione, il blocco diventa progressivo e la forza scarica il ginocchio.

## Passi

1. **Forza di contatto coscia–polpaccio.** Si stima con F = k · pen^n sui punti in contatto, oppure in funzione dello spessore compresso; il risultato è la forza totale e il suo punto di applicazione (centro di forza).
   - Taratura sulla curva forza–flessione:
     - McGillivary 2015: massimo 1,1 N/kg (DS 0,6) nello squat alla flessione massima;
     - Zelle 2007: ~34% del peso per gamba;
     - Kingston e Acker 2018: inizio ~121°, massimo ~147° nei maschi, centro di forza a 67–82 mm dal ginocchio.
   - Uscita: forza (N), distanza del centro di forza dal ginocchio, momento attorno all'asse dei condili.
2. **Momenti articolari statici** a ginocchio, anca e caviglia, a ogni posa: peso dei segmenti (de Leva 1996), carico del bilanciere e reazione a terra nel punto di pressione (oggi coincide con la proiezione del baricentro).
   - Senza e con la forza di contatto, così si vede di quanto scarica il ginocchio (McGillivary: ~13 Nm a flessione massima).
3. **Blocco progressivo.** Il ginocchio si ferma dove il momento dei tessuti eguaglia quello disponibile, oppure resta il limite di compressione come sicurezza. Da decidere con Lorenzo: momento muscolare massimo (dato da cercare) o solo soglia di forza.
4. **Addome–coscia.** Stesso modello di forza; i dati sullo squat mancano (Singh 2013 non ritrovata nella verifica), quindi è una stima dichiarata.
5. **Interfaccia.**
   - Interruttore che diventa a tre posizioni: spento / ingombro / elastico.
   - Misure: forza di contatto (N e % del peso), momento al ginocchio con e senza contatto.
   - Avvisi e note con limiti e fonti; aggiornare la bibliografia (`FONTI`).
6. **Facoltativo: deformazione visibile.** I punti dei tubi in contatto vengono spinti sulla superficie dell'altro tubo, così non si vedono compenetrazioni.
7. **Controlli.**
   - Numeri: forza e momento a 80 e 120 kg confrontati con la letteratura.
   - Tempi per fotogramma: oggi fino a ~32 ms con il bilanciere.
   - Revisione visiva da un agente separato.
   - Poi pubblicazione su Mac, artifact e GitHub.

## Fuori scopo per ora

- **Rimbalzo vero** (energia restituita in risalita): servono velocità e inerzia, cioè una simulazione dinamica.
- **Muscolo e grasso separati:** ANSUR non li distingue.

## Decisioni aperte per Lorenzo

- Blocco progressivo per momento (serve un dato sul momento estensore massimo) oppure per soglia di forza.
- Caso 120 kg + low bar 200 kg (baricentro dietro il tallone): aggiungere "perdi profondità"?
- Valori predefiniti: elastico acceso o spento.
