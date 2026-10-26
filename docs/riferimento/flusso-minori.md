# Flusso minori — invio, token, conferma genitore

Riferimento operativo end-to-end per la gestione dei minori di 14 anni. Copre dal clic "Invia" sulla landing al clic del genitore sul link di conferma. Policy maestra: `CONTESTO-CRM.md` sez. 2 punto 6, `REGOLE.md` #12.

## Riassunto in 5 righe

1. Lo studente compila il form su `/studenti` dichiarando l'eta'.
2. Se `< 14`: l'API crea un invio in `crm.invii` con `stato='in_attesa_consenso'` e genera una riga in `crm.consensi_minori` con un token UUID monouso.
3. Un servizio mail invia al genitore un link `.../studenti/consenso?token=<uuid>` (Fase 5 produzione, in locale non si invia nulla).
4. Il genitore apre il link (GET) e vede la pagina di conferma. Nessun consenso viene registrato all'apertura.
5. Il genitore clicca "Autorizzo" o "Rifiuto" (POST): la riga passa a `accettato` o `rifiutato`, e lo stato dell'invio viene aggiornato dai trigger DB.

## 1. Submit del minore

**Richiesta** — `POST /v1/submit` con `X-CRM-Key: pub_test_...` del modulo `studenti`:

```json
{
  "consenso_privacy": "si",
  "consenso_versione": "v1-studenti-20261026",
  "nome": "Minore",
  "cognome": "DiEsempio",
  "email": "minore@example.com",
  "eta": "12",
  "maggiore14": "no",
  "emailGenitore": "genitore@example.com",
  "sito_web": "",
  "secondi": 15
}
```

**Risposta** — sempre `{ok: true, titolo, messaggio}` per non dare segnali al bot (anche se honeypot/antispam). Il token NON e' nella risposta: vive solo nel DB e nell'email al genitore.

**Vincoli applicati:**
- `maggiore14` obbligatorio per il modulo studenti (il DB ha `richiede_maggiore_14=true`).
- Se `maggiore14='no'` → `emailGenitore` obbligatorio. Senza → `400 "email del genitore obbligatoria per minori"`.
- Se honeypot o `secondi < 3` → stato `'spam'`, flusso minori skippato: nessun token generato (il bot non e' un minore reale).

**Risultato DB:**

```sql
-- Riga in crm.invii
stato = 'in_attesa_consenso'
maggiore_14 = false
email_genitore = 'genitore@example.com'

-- Riga in crm.consensi_minori (nella stessa transazione)
token = '<uuid v4>'      -- 36 char lowercase
email_genitore = 'genitore@example.com'
esito = 'in_attesa'
scadenza_il = now() + 30 giorni
```

Transazione atomica: se l'INSERT in `consensi_minori` fallisce, anche l'invio viene rollbackato. Nessun invio di minore puo' esistere senza il suo token.

## 2. Invio email al genitore (Fase 5 produzione, bloccata)

Da fare quando le decisioni D1/D2/D8 saranno chiuse. In locale: nessun invio reale, basta leggere il token da `crm.consensi_minori` per i test:

```sql
select token from crm.consensi_minori where email_genitore = 'genitore@example.com' order by creato_il desc limit 1;
```

In produzione il mittente sara' `@edoolearning.com` via Resend (CONTESTO sez. 10 Fase 5).

## 3. Apertura della pagina di consenso

Il genitore clicca il link nel mail: la pagina `/studenti/consenso?token=<uuid>` fa una **GET** verso l'API per ricavare i metadati e popolarsi.

**Richiesta** — `GET /v1/consenso/<token>`:

```
GET /v1/consenso/11111111-1111-4111-8111-111111111111
```

**Risposte possibili:**

| Status | Corpo | Quando |
|---|---|---|
| 200 | `{ok: true, email_genitore, scadenza_il, esito, scaduto}` | token valido, in attesa |
| 200 | `{ok: true, ..., esito: "accettato"|"rifiutato"}` | gia' risposto |
| 200 | `{ok: true, ..., scaduto: true}` | passata la scadenza (anche se esito=in_attesa) |
| 400 | `{ok: false, error: "token non valido"}` | formato UUID sbagliato |
| 404 | `{ok: false, error: "token non trovato"}` | token inesistente o eliminato |
| 500 | `{ok: false, error: "errore interno"}` | errore DB |

**Importante:** la GET non modifica nulla. Nessuno stato in DB cambia all'apertura. I client di posta pre-caricano i link per anteprime (CONTESTO sez. 2 punto 6) e se la GET registrasse il consenso avremmo falsi positivi.

## 4. Clic del genitore ("Autorizzo" o "Rifiuto")

Solo questo registra il consenso.

**Richiesta** — `POST /v1/consenso/<token>` con corpo:

```json
{"scelta": "conferma"}
```

o `{"scelta": "rifiuta"}`.

**Risposte possibili:**

| Status | Corpo | Significato |
|---|---|---|
| 200 | `{ok: true, titolo, messaggio}` | consenso registrato |
| 400 | `{ok: false, error: "token non valido"}` | formato sbagliato |
| 400 | `{ok: false, error: "scelta deve essere 'conferma' o 'rifiuta'"}` | body invalido |
| 404 | `{ok: false, error: "token non trovato"}` | token inesistente |
| 409 | `{ok: false, error: "scelta gia' registrata"}` | secondo clic (idempotenza "al contrario") |
| 410 | `{ok: false, error: "link scaduto"}` | passata la scadenza |

**Effetti DB** (via trigger `consenso_minori_propaga_stato`):

| Scelta | `crm.consensi_minori.esito` | `crm.invii.stato` |
|---|---|---|
| `conferma` | `accettato` | **resta** `in_attesa_consenso` (passo applicativo separato de-maschera le PII) |
| `rifiuta` | `rifiutato` | `consenso_rifiutato` |

La transizione a `nuovo` lato invio NON e' automatica: dopo `accettato` serve ancora un passo (console / cron) che de-mascheri le PII e porti lo stato operativo a `nuovo`. Finche' quel passo non c'e', l'invio resta "in attesa" dal punto di vista dell'operatore.

## 5. Scadenza (Fase 5 produzione, bloccata)

Cron settimanale previsto (CONTESTO sez. 10 Fase 5):
- per ogni riga in `crm.consensi_minori` con `esito='in_attesa'` e `scadenza_il <= now()`:
  - set `esito='scaduto'` → il trigger propaga `crm.invii.stato='consenso_rifiutato'`
- per ogni invio di minore con `stato='consenso_rifiutato'` o `consenso_minori.esito='rifiutato'/'scaduto'` da piu' di 30 giorni:
  - soft-delete + nullify PII (`email`, `nome`, `cognome`, `email_genitore`, `dati_specifici`)

Oggi non c'e' nessun cron: la riga resta `in_attesa` indefinitamente (anche se `scadenza_il` e' passata, l'`esito` non cambia da solo). L'API tratta correttamente il caso: GET risponde con `scaduto: true`, POST risponde `410`.

## 6. Testare in locale

```
pnpm db:start
pnpm seed:dev
pnpm dev:api
```

Un flusso completo:

```sh
# 1. Submit minore
curl -X POST http://localhost:8787/v1/submit \
  -H "X-CRM-Key: pub_test_5ebe2294ecd0e0f08eab7690d2a6ee69" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -d '{
    "consenso_privacy": "si",
    "consenso_versione": "v1-studenti-20261026",
    "nome": "Mario",
    "email": "mario@example.com",
    "maggiore14": "no",
    "emailGenitore": "genitore@example.com",
    "secondi": 15
  }'

# 2. Prendi il token dal DB
TOKEN=$(docker exec supabase_db_skillherz-crm psql -U postgres -d postgres -t -A \
  -c "select token from crm.consensi_minori where email_genitore='genitore@example.com' order by creato_il desc limit 1;")

# 3. Metadati
curl http://localhost:8787/v1/consenso/$TOKEN

# 4. Conferma
curl -X POST http://localhost:8787/v1/consenso/$TOKEN \
  -H "Content-Type: application/json" \
  -d '{"scelta":"conferma"}'

# 5. Secondo clic → 409
curl -X POST http://localhost:8787/v1/consenso/$TOKEN \
  -H "Content-Type: application/json" \
  -d '{"scelta":"rifiuta"}'
```

Vedi anche `apps/api/src/index.test.ts` → `describe("POST /v1/submit (minori)")` e `describe("POST /v1/consenso/:token")`.
