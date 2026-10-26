# Convivenza landing — Apps Script e CRM in parallelo

Nota operativa. Spiega come la landing invia lo stesso form a due endpoint diversi durante la prima fase di integrazione del CRM, senza mai rompere l'esperienza utente.

## Principio

L'utente clicca "Invia". La landing fa due POST:

1. Al **vecchio endpoint Apps Script** (`AKfyc…/exec`), come oggi. La risposta di questo endpoint e' quella che decide il messaggio mostrato all'utente ("Grazie!" o errore).
2. Al **nuovo endpoint CRM** (`/v1/submit`), in modalita' *fire and forget*. Se risponde errore, se e' lento, se e' giu': l'utente non se ne accorge. Loghiamo in `console.warn` per il controllo di coincidenza dati.

Il vecchio endpoint resta il "sistema che funziona". Il nuovo gira in ombra, lo osserviamo.

## Vincoli

- Il codice di invio della landing cambia il minimo indispensabile: aggiunge una seconda `fetch`. Nessun refactor dell'esistente in questa fase.
- La chiave pubblica del CRM e' sola scrittura, mai leggibile. Vive nel codice della landing: non e' un segreto (CONTESTO-CRM.md sez. 2 punto 5).
- La `fetch` verso il CRM usa `keepalive: true` perche' spesso parte poco prima che la pagina venga navigata via dal "Grazie!" del vecchio endpoint.

## Confronto dei dati

Vedi `docs/confronto-dati.md` (da scrivere): procedura settimanale per confrontare quello che scrive il vecchio Sheet e quello che scrive `crm.invii`, segnalare disallineamenti, decidere quando spegnere il vecchio.
