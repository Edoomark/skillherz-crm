# Schema `crm` — tabelle, trigger, policy

Documentazione del DB tecnico. Per il *perche'* delle scelte: `../DECISIONI.md`.

Migrazioni che compongono lo schema attuale:
- `20261026153000_fondamenta_crm.sql` — schema, ruolo, audit
- `20261026160000_tabelle_dominio.sql` — 6 tabelle, vincoli, trigger
- `20261026170000_consensi_minori.sql` — tabella + 3 trigger per minori < 14
- `20261026180000_membri.sql` — gating console (user_id ↔ email ↔ ruoli)
- `20261026190000_eventi.sql` — audit append-only (trigger immutabilita')
- `20261026200000_policy_versioni.sql` — policy privacy versionate (D5)
- `20261026210000_eventi_policy.sql` — estende crm.eventi.entita_tipo per 'policy'
- `20261026220000_membri_user_id_nullable.sql` — onboarding membri via email
- `20261026230000_kit_inviati.sql` — audit invii kit integrazione (stub mail)

Applicazione: `pnpm migrate:up` (vedi `scripts/migrate.ts`, D1).

## Panoramica

```
crm (schema)
├── clienti            chi commissiona
├── siti               il progetto landing
├── moduli             un modulo di raccolta per sito
├── moduli_versioni    definizione immutabile dei campi
├── chiavi             chiave pubblica sola scrittura
├── invii              il dato ricevuto
├── consensi_minori    richieste di consenso ai genitori (token UUID monouso)
├── membri             operatori autorizzati alla console
├── eventi             audit append-only (chi ha fatto cosa quando)
├── policy_versioni    testi di informativa versionati (D5)
├── kit_inviati        tracciamento invii del kit integrazione
└── schema_migrations  storico migrazioni gestite da scripts/migrate.ts (D1)
```

Isolato da `public` (gestionale). Nessuna FK verso altri schemi.

## Tabelle (campi essenziali)

### `crm.clienti`
Chi commissiona i siti. Prima fase: solo Edoomark.

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `nome` | text not null | es. "Edoomark" |
| `ruolo_privacy` | text CHECK | `titolare` o `responsabile` |
| `riferimento_accordo` | text | URL contratto |
| `note` | text | |
| audit standard + `eliminato_il` | | |

### `crm.siti`
Un sito = un dominio che ospita form.

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `cliente_id` | uuid FK → `crm.clienti` | |
| `nome` | text not null | |
| `stato` | text CHECK | `bozza` \| `in_sviluppo` \| `test_ricevuto` \| `live` \| `archiviato` |
| `dominio_test`, `dominio_live` | text | |
| `hosting`, `repository`, `gtm_id`, `link_policy` | text | |
| `conservazione_giorni`, `sla_risposta_ore` | int | |
| audit standard + `eliminato_il` | | |

### `crm.moduli`
Un modulo = una landing.

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `sito_id` | uuid FK → `crm.siti` | |
| `nome` | text not null | es. `orientamento` — unique con `sito_id` |
| `stato` | text CHECK | `bozza` \| `pubblicato` \| `archiviato` |
| `versione_attiva_id` | uuid FK → `crm.moduli_versioni` | aggiunta via ALTER TABLE (FK circolare) |
| audit standard + `eliminato_il` | | |

### `crm.moduli_versioni`
Definizione immutabile (CONTESTO sez. 2 punto 8).

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `modulo_id` | uuid FK → `crm.moduli` | |
| `numero` | int | unique con `modulo_id` |
| `campi` | jsonb | `[{nome, tipo, obbligatorio}]` |
| `consenso_privacy_testo` | text | |
| `consenso_privacy_versione` | text | identificatore versione del testo |
| `consenso_marketing_testo`, `consenso_marketing_versione` | text | |
| `richiede_maggiore_14` | bool default false | true solo per `studenti` |
| `pubblicata_il` | timestamptz | |
| `creato_il`, `creato_da` | | NIENTE `aggiornato_*` (immutabile) |

Trigger `vieta_modifica_versioni`: UPDATE/DELETE respinti.

### `crm.chiavi`
Chiave pubblica sola scrittura per modulo + ambiente.

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `modulo_id` | uuid FK → `crm.moduli` | |
| `ambiente` | text CHECK | `test` \| `live` |
| `valore` | text unique | regex `^pub_(live\|test)_[A-Za-z0-9]{32}$` |
| `domini_ammessi` | text[] | lista Origin ammessi (vuoto = tutti) |
| `stato` | text CHECK | `attiva` \| `revocata` |
| `revocata_il`, `motivo_revoca` | | |
| audit standard | | |

Vincolo: prefisso valore coerente con `ambiente`.

### `crm.invii`
Il dato ricevuto. Una sola tabella per tutti i moduli.

Colonne tipizzate:
- `id, cliente_id, sito_id, modulo_id, versione_id, chiave_id` (FK)
- `prova bool` (derivato da `chiavi.ambiente='test'` via trigger)
- `email, nome, cognome, telefono` (filtri console)
- `consenso_privacy bool not null`, `consenso_marketing bool`, `consenso_versione text not null`
- `maggiore_14 bool`, `email_genitore text` (solo studenti)
- `campagna, pagina, utm_source, utm_medium, utm_campaign` (tracking)
- `secondi_compilazione int, origin text, ip inet` (antispam/forense)
- `dati_specifici jsonb` (tutto il resto)
- `stato text CHECK` → `nuovo` \| `contattato` \| `archiviato` \| `spam` \| `in_attesa_consenso` \| `consenso_rifiutato`
- `note text` (operatori)
- audit standard

Vincoli:
- `chk_invii_consenso_privacy`: `consenso_privacy = true`
- `chk_invii_minore_ha_email_genitore`: minore (`maggiore_14=false`) richiede email genitore
- Trigger `coerenza_stato_minori`: minore puo' essere solo `in_attesa_consenso` o `consenso_rifiutato`
- Trigger `set_prova_da_chiave`: `prova` derivato dalla chiave

Indici:
- `(sito_id, creato_il desc)` — listing per sito
- `(modulo_id, creato_il desc)` — filtro per modulo
- `(stato)`, `(chiave_id)` — filtri console
- `(email)` where email is not null
- `(ip, creato_il desc)` — antispam
- GIN su `dati_specifici` — ricerca dentro il JSON

### `crm.consensi_minori`
Richiesta di consenso al genitore per invii di minori < 14. Vive solo per i moduli con `richiede_maggiore_14=true` (oggi: `studenti`, non ancora attivo).

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `invio_id` | uuid FK → `crm.invii` | ON DELETE RESTRICT (audit) |
| `token` | text unique | regex CHECK `^[0-9a-f]{8}-...{12}$` (UUID 36 char) |
| `email_genitore` | text not null | deve combaciare con `crm.invii.email_genitore` |
| `esito` | text CHECK | `in_attesa` \| `accettato` \| `rifiutato` \| `scaduto` |
| `scadenza_il` | timestamptz | default `now() + 30 giorni` |
| `risposto_il` | timestamptz | NOT NULL se esito ∈ {accettato, rifiutato} |
| `ip_risposta` | inet | prova di consenso GDPR |
| audit standard + `eliminato_il` | | |

Vincoli:
- `chk_consensi_minori_token_formato`: formato UUID canonico
- `chk_consensi_minori_risposta_coerente`: se accettato/rifiutato → `risposto_il` NOT NULL
- `chk_consensi_minori_scadenza_futura`: `scadenza_il > creato_il`
- `uniq_consensi_minori_in_attesa` (partial): un solo `in_attesa` per invio

Indici: `(invio_id)`, `(scadenza_il) where in_attesa`, `(email_genitore)`.

### `crm.membri`
Operatori autorizzati alla console (D3, Supabase Auth condiviso).

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | id interno |
| `user_id` | uuid unique nullable | id Supabase Auth. NULL fino al primo login (onboarding via email) |
| `email` | text unique | lowercase |
| `nome` | text | opzionale |
| `ruoli` | text[] CHECK | sottoinsieme di `{sviluppo,marketing,approvatore}` |
| `stato` | text CHECK | `attivo` \| `sospeso` \| `rimosso` |
| audit standard + `eliminato_il` | | |

Nessuna FK verso `auth.users` (scelta: integrita' lato app, allineato con CONTESTO sez. 2 regola 1 che evita cross-schema).

### `crm.eventi`
Audit append-only. Immutabile (trigger blocca UPDATE/DELETE).

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `membro_id` | uuid | nessuna FK: sopravvive al delete del membro |
| `entita_tipo` | text CHECK | `invio`\|`modulo`\|`versione`\|`chiave`\|`membro`\|`cliente`\|`sito`\|`policy`\|`kit` |
| `entita_id` | uuid | non FK: entita cancellate conservano l'audit |
| `azione` | text | es. `cambio_stato`, `pubblicato`, `revocata` |
| `dati` | jsonb | metadata non-sensibili (es. stato vecchio/nuovo) |
| `creato_il` | timestamptz | |

### `crm.policy_versioni`
Policy privacy versionate (D5, cookie restano su Iubenda).

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `nome` | text CHECK | `privacy` \| `termini` |
| `numero` | int | unique con nome |
| `testo` | text | markdown |
| `note_modifiche` | text | opzionale |
| `pubblicata_il` | timestamptz | NULL = bozza; una volta pubblicata, immutabile |

Endpoint pubblico `GET /v1/policy/:nome` ritorna la piu' recente pubblicata.

### `crm.kit_inviati`
Audit degli invii del kit integrazione (snippet + chiave test).

| campo | tipo | note |
|---|---|---|
| `id` | uuid PK | |
| `modulo_id` | uuid FK → `crm.moduli` | restrict |
| `versione_id` | uuid FK → `crm.moduli_versioni` | set null (se la versione cambia storicamente) |
| `chiave_id` | uuid FK → `crm.chiavi` | set null |
| `email_destinatario`, `nome_destinatario` | text | |
| `oggetto`, `corpo` | text | corpo del mail completo (il kit non e' un segreto) |
| `esito` | text CHECK | `simulato` \| `inviato` \| `errore` |
| `provider_message_id` | text | per Resend quando sara' collegato (Fase 5 prod) |
| `errore` | text | se esito='errore' |

### `crm.schema_migrations`
Storico migrazioni gestite da `scripts/migrate.ts` (D1). Separata da `supabase_migrations.schema_migrations` del gestionale per evitare collisioni.

## Trigger (12)

| Trigger | Tabella | Cosa fa |
|---|---|---|
| `trg_clienti_audit` | clienti | set audit on insert/update |
| `trg_siti_audit` | siti | id. |
| `trg_moduli_audit` | moduli | id. |
| `trg_moduli_versioni_audit` | moduli_versioni | insert-only (immutabile) |
| `trg_moduli_versioni_immutabile` | moduli_versioni | blocca UPDATE/DELETE |
| `trg_chiavi_audit` | chiavi | set audit on insert/update |
| `trg_invii_audit` | invii | id. |
| `trg_invii_coerenza_minori` | invii | minore puo' essere solo in_attesa_consenso o consenso_rifiutato |
| `trg_invii_prova_da_chiave` | invii | `prova` = (chiave.ambiente = 'test') |
| `trg_consensi_minori_audit` | consensi_minori | set audit on insert/update |
| `trg_consensi_minori_valida_invio` | consensi_minori | invio deve essere minore + email combaciante |
| `trg_consensi_minori_propaga_stato` | consensi_minori | esito → aggiorna `crm.invii.stato` |
| `trg_consensi_minori_token_immutabile` | consensi_minori | blocca UPDATE sul token |

Funzioni helper:
- `crm.set_audit_fields()` — audit insert+update
- `crm.set_audit_creato()` — audit insert-only
- `crm.vieta_modifica_versioni()` — raise exception
- `crm.coerenza_stato_minori()` — raise se minore con stato sbagliato
- `crm.set_prova_da_chiave()` — lookup chiave, imposta prova
- `crm.consenso_minori_valida_invio()` — valida invio target + email combaciante
- `crm.consenso_minori_propaga_stato()` — aggiorna `crm.invii.stato`
- `crm.consenso_minori_token_immutabile()` — blocca UPDATE sul token

## Ruoli e GRANT

Ruolo `crm_api`:
- `LOGIN`, `NOSUPERUSER`, `NOCREATEDB`, `NOCREATEROLE`
- `USAGE` su schema `crm`
- `SELECT, INSERT, UPDATE, DELETE` sulle tabelle future (via `ALTER DEFAULT PRIVILEGES`)
- `GRANT` esplicito: `INSERT, SELECT, UPDATE` su `crm.invii` e `crm.consensi_minori`; `SELECT` sulle altre
- `REVOKE ALL` su `public` e `auth` (bretelle difensive)

In locale: password `crm_api_locale`.
In produzione: impostata da Dashboard Supabase, iniettata nel Worker via `wrangler secret put DATABASE_URL`.

## Query utili

```sql
-- Elenco invii recenti di un sito
select stato, email, campagna, creato_il
from crm.invii
where sito_id = $1 and eliminato_il is null
order by creato_il desc
limit 100;

-- Statistiche per campagna in un intervallo
select campagna, stato, count(*)
from crm.invii
where creato_il >= $1 and creato_il < $2
group by 1, 2;

-- Verifica integrita' schema
select tgname, tgrelid::regclass
from pg_trigger
where not tgisinternal
  and tgrelid::regclass::text like 'crm.%';
```

## Policy di modifica dello schema

- Mai `ALTER TABLE crm.*` manualmente dal pannello Supabase.
- Solo nuove migrazioni in `supabase/migrations/<timestamp>_<descrizione>.sql`.
- Naming migrazione: timestamp `YYYYMMDDHHmmss_descrizione.sql`.
- Intestazione standard (vedi migrazioni esistenti): blocco commenti con contesto, elenco tabelle/funzioni create, nota se idempotente.
- Prima di applicare in produzione: smoke test in locale con `supabase db reset`.
