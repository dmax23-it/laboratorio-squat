# Formato dei copioni e dei preset

File di testo JSON che il laboratorio esporta e importa ("Archivio: esporta e importa"). Serve anche a uno strumento esterno, per esempio uno che analizza un video e scrive il copione da far eseguire allo scheletro.

## Copione

```json
{
 "formato": "laboratorio-movimento/1",
 "tipo": "copione",
 "nome": "Squat di prova",
 "esercizio": "squat",
 "passaggio": "continua",
 "canali": ["caviglia", "ginocchio", "tronco", "braccia"],
 "righe": [
  [0, null, null, null, null],
  [1.5, 30, 100, 40, 85],
  [3, null, null, null, null]
 ]
}
```

| Campo | Valori |
|---|---|
| `formato` | sempre `laboratorio-movimento/1` |
| `esercizio` | `squat` o `stacco` |
| `passaggio` | `fermate` = rallenta e si ferma a ogni riga, per copioni scritti a mano. `continua` = passa dalle righe senza fermarsi, da usare per angoli misurati da un video. Se manca: squat `fermate`, stacco `continua` |
| `canali` | ordine delle colonne dopo il tempo. Se manca vale l'ordine della tabella qui sotto |
| `righe` | da 2 a 5000. Primo numero = secondi dall'inizio, poi un valore per canale |

I valori sono in gradi. `null` = valore della stazione eretta.

| Canale | Significato | Limiti squat | Limiti stacco |
|---|---|---|---|
| `caviglia` | inclinazione della tibia in avanti | da -10 a 50 | calcolata |
| `ginocchio` | flessione, 0 = esteso | da 0 a 150 | da 0 a 150 |
| `tronco` | inclinazione in avanti rispetto alla verticale | da -10 a 80 | da -10 a 95 |
| `braccia` | sollevate in avanti (facoltativo, ignorato con il bilanciere) | da -20 a 180 | calcolate |

I valori oltre i limiti vengono portati al limite. Nello stacco il tronco è la linea anche–T1, e al posto del numero si può scrivere `"terra"` in `ginocchio` e `tronco`: è la partenza con la sbarra a terra, calcolata dal modello.

Il copione comanda la posa, ma equilibrio e limiti articolari scelti nelle regole possono correggerla: gli angoli ottenuti sono nella tabella "Misure". Destra e sinistra si muovono uguali.

## Preset

`"tipo": "preset"`, con `nome`, `esercizio` e `regole` (nome della regola → valore). Il modo più semplice per avere l'elenco delle regole è esportare un preset dalla pagina. Le regole sconosciute vengono ignorate, quelle mancanti prendono il valore del primo preset di base.

## Archivio

`"tipo": "archivio"`, con le liste `copioni` e `preset`. Se una voce è sbagliata non viene importato nulla.
