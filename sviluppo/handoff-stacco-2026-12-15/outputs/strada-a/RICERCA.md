# Ricerca tecnica e scelte · 13 dicembre 2026

Ricerca su fonti primarie svolta prima dell'implementazione. Le fonti informano l'architettura; non certificano la biomeccanica di questo prototipo.

1. [Cohn, Shaw, Simchowitz e Tedrake — Constrained Bimanual Planning with Analytic Inverse Kinematics](https://groups.csail.mit.edu/robotics-center/public_papers/Cohn23a.pdf). Il vincolo fra due mani e un oggetto rigido restringe molto lo spazio delle configurazioni. Il lavoro usa IK analitica per parametrizzare una rappresentazione ridotta. Applicazione qui: larghezza di presa e lunghezze incorporate; soluzione analitica della spalla. È una scelta ispirata al principio, non una implementazione del loro pianificatore robotico.

2. [Drake — InverseKinematics](https://drake.mit.edu/doxygen_cxx/classdrake_1_1multibody_1_1_inverse_kinematics.html). Distinzione esplicita fra vincoli di posizione e costi di preferenza. Applicazione: contatto e presa verificati separatamente dalla preferenza squat/hinge; un obiettivo non può compensare una violazione rigida.

3. [Drake/MIT — Motion Planning](https://manipulation.mit.edu/trajectories.html) e [KinematicTrajectoryOptimization](https://drake.mit.edu/doxygen_cxx/classdrake_1_1planning_1_1trajectory__optimization_1_1_kinematic_trajectory_optimization.html). La traiettoria è distinta dall'IK puntuale e richiede verifiche dei vincoli lungo il percorso. Qui viene campionata a 60 Hz e risolta per intero prima del Play; non si afferma una garanzia continua fra campioni. Non è implementato un ottimizzatore di accelerazione/jerk.

4. [Ceres Solver — Solving Non-linear Least Squares](https://ceres-solver.org/nnls_solving.html). I minimi quadrati vincolati generali possono convergere a minimi locali; il fallimento di una ricerca non dimostra inesistenza. Valutato come possibile approccio, poi non incluso: la parametrizzazione ridotta permette intersezioni analitiche e ricerche scalari con intervalli. Le risposte distinguono `non_trovata` da incompatibilità provata.

5. [BodyParts3D — download ufficiale](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/download.html) e [licenza ufficiale aggiornata il 27 febbraio 2025](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html). Dati riusati dalla copia locale del progetto, versione 4.0, già simmetrizzati per scelta dell'utente. Licenza CC BY 4.0. Attribuzione: **BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International**.

## Provenienza dei dati biomeccanici

`centri.json`, `tessuti.json` e le mesh `ossa_sim` della copia di lavoro sono la fonte concreta delle dimensioni. I coefficienti segmentali di de Leva 1996 sono quelli già implementati nel progetto. Le mani usano la calibrazione geometrica e gli spessori di tessuto storici; non sono stati inventati nuovi ROM per il movimento.

Il valore storico +38° di caviglia era una scelta dell'utente, con riferimenti annotati a Smith et al. 2019 (JOSPT, PMID 31337266) e alle differenze rispetto alla cerniera/mesh. Questo prototipo non lo ripresenta come un limite universale misurato su queste ossa. Il README separa quel dato storico dal dominio numerico e dai parametri dello slider.

## Differenza rispetto al motore storico

Nessun `risolviStatico`, `equilibraStacco`, fallback di posa o interpolazione di angoli storici è eseguito. La calibrazione anatomica è stata esportata una volta in JSON; il motore nuovo dipende solo da quel JSON e dalla libreria matematica/render Three.js. Il Worker verifica ogni campione e il renderer applica le stesse matrici controllate. Una traiettoria con anche un campione rifiutato non viene promossa a Play.
