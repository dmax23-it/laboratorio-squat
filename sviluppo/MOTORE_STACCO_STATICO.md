# Motore statico/dinamico dello stacco

Ramo di sviluppo: `motore-stacco-statico`.

## Scopo

Ogni riga del copione rappresenta una posa completa e verificata. Il movimento
tra due righe non risolve di nuovo la biomeccanica: interpola le pose già
risolte e mantiene una traiettoria verticale della sbarra.

## Risolutore statico

Per una riga sono comandi o dati:

- tempo;
- quota della sbarra, compresa tra terra e la quota massima del modello;
- larghezza della presa, fissa per tutta l'alzata;
- inclinazione iniziale della caviglia/tibia;
- stile della posa, da più squat a più hip hinge;
- configurazione lombare, dorsale e scapolare.

Il risolutore ricava gli altri angoli compatibili con la catena rigida spalla –
braccio – mano – bilanciere. La lunghezza delle ossa e delle braccia non viene
mai modificata. Le mani devono restare sulla sbarra in ogni posa valida.

Vincoli obbligatori:

1. alla partenza la sbarra è a terra;
2. dopo la partenza la sbarra segue una traiettoria verticale;
3. quando la tibia entra nella sagoma della sbarra, la sbarra può scorrere in
   avanti solo per liberare il contatto tibia–ginocchio–coscia;
4. la presa resta fissa e le braccia restano tese;
5. il baricentro viene calcolato e mostrato; se esce dal piede la posa è
   segnalata, non corretta con un allungamento delle braccia;
6. una posa non chiusa dalla catena viene marcata non valida e non viene usata
   dal playback.

## Risolutore dinamico

Il playback cerca le due pose statiche che delimitano il tempo corrente e
interpola i parametri della posa e la quota verticale della sbarra con una
curva monotona. Non richiama il risolutore statico durante il playback. Questo
evita dipendenza dalla storia, rallentamenti e salti dovuti a ricerche diverse
su fotogrammi vicini.

## Controlli prima della consegna

- ogni riga del copione viene aperta e modificata da almeno un cursore;
- si provano caviglia più avanti, caviglia quasi verticale, presa stretta e
  presa larga;
- si controllano tempo 0, ogni riga e il percorso a passi di 0,3 s;
- si verificano presa, lunghezza delle braccia, sbarra a terra all'inizio,
  traiettoria verticale, contatto con la gamba, baricentro e console;
- un controllo visivo separato esamina il movimento prima della consegna.
