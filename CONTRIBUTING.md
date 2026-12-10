# Come contribuire · How to contribute

Grazie! Siamo alla versione 0: ogni aiuto conta. · Thanks! This is version 0: every bit of help counts.

## Senza programmare · Without coding
Apri una **issue** · Open an **issue**:
- un valore anatomico o biomeccanico sbagliato, **con la fonte** (articolo, PubMed, DOI) · a wrong anatomical or biomechanical value, **with a source**;
- una posa che non torna (allega una schermata e le impostazioni) · a pose that looks wrong (attach a screenshot and the settings);
- idee: nuovi esercizi, nuove regole, traduzione in inglese · ideas: new lifts, new rules, English translation.

Italiano o inglese vanno bene entrambi · Italian or English are both fine.

## Con il codice · With code
1. Modifica `pagina/laboratorio.js` o `pagina/laboratorio_modello.html` · Edit the JS or the template.
2. Ricostruisci `index.html` (vedi README) · Rebuild `index.html` (see README).
3. Controlla che la console sia pulita e fai qualche schermata (`script/screenshot_laboratorio.py`) · Check the console is clean and take screenshots.
4. Apri una pull request spiegando cosa cambia e **perché**, con le fonti per i valori nuovi · Open a pull request explaining what changes and **why**, with sources for new values.

Regole · Rules:
- l'anatomia corretta viene prima della resa grafica · anatomical correctness comes before looks;
- ogni valore nuovo ha una fonte, oppure è dichiarato come stima nella nota della pagina · every new value has a source or is declared as an estimate in the page notes;
- niente dati con licenze "share-alike" (es. Z-Anatomy, CC BY-SA) senza discuterne prima in una issue · no share-alike data (e.g. Z-Anatomy) without discussing it first.
