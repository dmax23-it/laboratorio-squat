# Collaudo indipendente — stacco con comando altezza

## Ambito approvato

Due implementazioni indipendenti, risolutori ricostruiti da zero. Comandi cinematici: quota del bilanciere in mm dalla posizione a terra e slider di stile più squat ↔ più hip hinge (correzione esplicita dell'utente). Gli angoli articolari sono risultati. Le configurazioni del modello, se disponibili, restano fisse durante la singola alzata. Consegna locale, nessuna pubblicazione.

## Condizioni per la consegna

1. Apertura con browser senza rete esterna; nessun errore di caricamento o console. Ossa BodyParts3D riconoscibili e credito presente.
2. Sbarra a terra al tempo zero, dischi senza penetrazione. Altezza richiesta rispettata nei campioni accettati.
3. Mani destra e sinistra sulla sbarra, presa e lunghezze dei segmenti costanti. Misurare separatamente i due lati; non accettare sole metriche autodichiarate senza confronto geometrico.
4. Coordinata sagittale della sbarra costante dopo il distacco; contatto con gamba senza compenetrazione non dichiarata. Verificare anche la resa delle mesh e i punti reali usati dal modello.
5. Salita fino alla chiusura eretta raggiungibile, discesa e ritorno alla partenza. Nessuna altezza massima ridotta arbitrariamente per nascondere la mancata chiusura.
6. Copione modificabile composto da tempo, altezza e preferenza di stile più squat ↔ più hip hinge. Slider stile presente e con effetto reale sulle pose quando i vincoli lasciano libertà; eventuale assenza di libertà esplicita. Caviglia e altri angoli non sono controlli del movimento.
7. Calcolo asincrono, progresso, annullamento e invalidazione di risultati obsoleti. UI reattiva durante la preparazione e assenza di solver pesante durante Play.
8. Ogni campione del playback verificato; pose non valide rifiutate. Richieste impossibili e errori numerici spiegati senza mostrare una posa falsa come valida.
9. Ripetibilità con scrubbing avanti, indietro e ordine casuale. Copione con fermate, velocità diversa, durata diversa e quote intermedie.
10. Configurazioni disponibili esercitate: presa stretta/larga, stance diversa, corpo/carico, equilibrio libero/vincolato. Parametri non supportati dichiarati, non simulati con controlli inerti.
11. Test su viewport desktop e telefono: scena leggibile, controlli raggiungibili, niente overflow o sovrapposizioni bloccanti.
12. Verifica visiva indipendente ogni 0,3 s sull'intero movimento e nei punti critici. Screenshot effettivamente aperti, problemi riportati con tempo, vista e coordinate immagine.
13. Ricontrollo dopo correzioni: ripetere casi falliti e regressioni pertinenti. Rapporto finale distingue PASS, limiti modellistici e difetti ancora bloccanti.

## Interpretazione dei numeri

Le tolleranze geometriche sono numeriche e vanno documentate, non presentate come limiti anatomici. Non giudicare un movimento dalla sola fluidità. Non confondere correttezza nel modello ridotto con validazione biomeccanica completa.
