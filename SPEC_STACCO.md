# Specifica del nuovo motore dello stacco

Data approvazione: 12 dicembre 2026

## Scopo

Il motore deve calcolare, per ogni istante, una posa completa dello scheletro durante uno stacco. Il copione descrive gli obiettivi del movimento; il motore risolve la geometria rispettando i vincoli rigidi.

Il modello è cinematico e didattico: non calcola ancora forze muscolari o dinamica completa.

## Comandi dell'utente

Il copione può controllare:

- altezza del bilanciere;
- parametro più squat / più hip hinge;
- posizione della tibia o dorsiflessione;
- forma lombare;
- forma dorsale;
- adduzione o abduzione delle scapole;
- evoluzione nel tempo di questi parametri;
- posizione desiderata del baricentro.

In modalità normale ginocchio, anca e tronco sono variabili derivate. Una modalità avanzata potrà renderli comandi espliciti, ma il motore deve comunque verificare tutti i vincoli.

## Vincoli rigidi

1. Le lunghezze delle ossa e delle braccia sono costanti.
2. La larghezza della presa resta costante per tutta l'alzata.
3. Le mani restano sempre collegate al bilanciere.
4. Il sistema spalla–braccio–mano–bilanciere è rigido una volta scelta la presa.
5. All'istante 0 il bilanciere è appoggiato al terreno.
6. Dopo il distacco la traiettoria del bilanciere è verticale.
7. La sbarra resta a contatto con tibia, ginocchio e coscia; può scorrere in avanti solo per lasciare passare la gamba nella fase iniziale.
8. Il bilanciere non attraversa il pavimento e non viene spostato per correggere un errore delle mani.
9. Il motore non allarga la presa, non allunga le braccia e non stacca le mani per ottenere una posa.

## Forma del tronco

La flessione/estensione lombare, la flessione/estensione dorsale e l'adduzione/abduzione delle scapole definiscono la forma del sistema prima della chiusura della catena. Ogni parametro può restare fisso oppure seguire una curva nel tempo, per esempio una progressiva estensione lombare o dorsale. La modifica della forma non cambia le lunghezze ossee e non rompe il sistema mani–bilanciere.

## Risoluzione per fotogramma

Per ogni fotogramma il motore deve:

1. applicare la forma della colonna e delle scapole;
2. stabilire quota e traiettoria del bilanciere;
3. determinare la coordinata sagittale iniziale e il contatto con la gamba;
4. chiudere spalla–braccio–mano–bilanciere;
5. risolvere ginocchio, anca e tronco dalle variabili principali;
6. applicare, se richiesto, il vincolo del baricentro;
7. controllare lunghezze, presa, contatto, pavimento e limiti dichiarati;
8. mostrare un avviso chiaro quando i vincoli sono incompatibili.

La stessa configurazione e lo stesso tempo devono dare la stessa posa, indipendentemente dal percorso temporale usato per arrivarci.

## Traiettoria

Si interpolano solo i comandi del copione, non gli angoli derivati uno per uno. Il motore risolve poi la posa a 60 fotogrammi al secondo. La curva dell'altezza deve essere continua e senza inversioni non richieste. Gli eventi di riferimento sono partenza, distacco, passaggio del ginocchio e chiusura.

## Metodo numerico

La soluzione prevista è un risolutore cinematico ridotto: vincoli rigidi incorporati direttamente, soluzione geometrica dove possibile e Gauss–Newton smorzato/Jacobiano per le poche variabili residue. Il fotogramma precedente può essere usato solo come stima iniziale; la scelta finale deve essere deterministica.

Non si usa una griglia estesa di angoli a ogni fotogramma e non si usa la dinamica muscolare completa nel browser.

## Ricerca tecnica di riferimento

- OpenSim documenta l'inverse kinematics come minimizzazione ai minimi quadrati pesata dei marker: https://opensimconfluence.atlassian.net/wiki/spaces/OpenSim/pages/53089741/Tutorial%2B3%2B-%2BScaling%2BInverse%2BKinematics%2Band%2BInverse%2BDynamics
- OpenSim documenta PointConstraint, WeldConstraint e CoordinateCouplerConstraint: https://opensimconfluence.atlassian.net/wiki/spaces/OpenSim33/pages/53674044/OpenSim+Models
- Il lavoro MIT sulla manipolazione bimanuale mostra il vantaggio di incorporare il vincolo rigido tra due mani nella parametrizzazione: https://groups.csail.mit.edu/robotics-center/public_papers/Cohn23a.pdf
- Drake descrive la differenza tra IK puntuale e ottimizzazione di traiettoria con vincoli di continuità: https://manipulation.csail.mit.edu/trajectories.html
- Le analisi biomeccaniche dello stacco distinguono distacco, passaggio del ginocchio e completamento: https://pubmed.ncbi.nlm.nih.gov/10912892/ e https://pmc.ncbi.nlm.nih.gov/articles/PMC12148905/

## Verifica obbligatoria prima della consegna

- controllo visivo indipendente a 0,3 s tra un campione e il successivo;
- controllo della sbarra: quota, verticalità, contatto con la gamba;
- controllo delle mani e della larghezza della presa;
- controllo di eventuali salti di ginocchio, anca, tronco o sbarra;
- controllo di avvisi, NaN, errori JavaScript e crash;
- ripetizione con i preset principali e con almeno una configurazione di baricentro vincolato e una libera;
- ricostruzione di `index.html` e `pagina/laboratorio.html`;
- nessun push senza conferma di Lorenzo.
