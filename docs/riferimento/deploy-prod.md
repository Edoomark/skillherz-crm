# Deploy produzione — playbook passo-passo

Questa guida porta il CRM da "funzionante in locale" a "deployato in produzione". Da seguire quando le domande operative aperte sono state chiuse (D6, D8) e c'e' tempo di fare la cosa per bene.

Riferimenti: `CONTESTO-CRM.md` sez. 10 Fase 3; `DECISIONI.md` 2026-10-26 (D1/D2/D7).

## Pre-check

- [ ] D6 chiusa: ripristino DB di produzione provato almeno una volta (vedi DOMANDE-APERTE.md).
- [ ] D8 chiusa (procedura concordata): hai l'accesso per impostare una password nuova sul ruolo `crm_api` di produzione.
- [ ] Hai accesso al progetto Cloudflare (per Workers Git Integration).
- [ ] Hai accesso al progetto Supabase di produzione (`gpjojdkxunfouypijfki`), sezione SQL Editor + Settings.

## 1. Password `crm_api` produzione

```sh
# Macchina locale sicura
openssl rand -base64 48
# Copia il valore nella clipboard, NON salvarlo in un file.
```

Nel Dashboard Supabase prod → SQL Editor. **Al primo deploy il ruolo non esiste ancora** (viene creato dalla prima migrazione, ma qui lo creiamo in anticipo cosi' la password e' pronta da usare):

```sql
create role crm_api with login nosuperuser nocreatedb nocreaterole password '<INCOLLA_QUI>';
```

Verifica:

```sql
select rolname, rolcanlogin from pg_roles where rolname = 'crm_api';
-- atteso: crm_api | t
```

> Deploy successivi: il ruolo esiste gia', usa `alter role crm_api with password '<...>';` per ruotare la password.

Poi componi la stringa di connessione (tenendola solo nella clipboard). Supabase ha due pooler:

- **Dedicated pooler** (`db.<ref>.supabase.co:6543`): IPv6 by default. Funziona dai Cloudflare Workers (IPv6 outbound). Dalla tua macchina serve IPv6 sulla rete, altrimenti DNS risolve `ENOTFOUND`.
- **Shared Supavisor pooler** (`aws-0-<region>.pooler.supabase.com:6543`): IPv4-friendly. Lo trovi accendendo il toggle **"Use IPv4 connection"** nel pannello "Connect to your project" del Dashboard. Richiede username nel formato `<role>.<project-ref>`.

Entrambi funzionano da Workers. **Scelta raccomandata: shared Supavisor**, cosi' la stessa stringa gira anche dalla macchina locale (`pnpm migrate:up`).

Formato finale con shared pooler:

```
postgresql://crm_api.<project-ref>:<INCOLLA_QUI>@aws-0-<region>.pooler.supabase.com:6543/postgres
```

Esempio con il nostro project ref:

```
postgresql://crm_api.gpjojdkxunfouypijfki:<INCOLLA_QUI>@aws-0-eu-central-1.pooler.supabase.com:6543/postgres
```

> **Attenzione password:** se contiene `+`, `/`, `=`, `#`, `@`, `:` devi URL-encode. Per evitare il problema usa `openssl rand -hex 32` invece di `-base64 48`: produce solo `[a-f0-9]`.

## 2. Collega repo a Cloudflare Workers

Nel dashboard Cloudflare:

1. Workers & Pages → Create → Workers → Import a repository.
2. Autorizza l'account GitHub e seleziona `skillherz-crm`.
3. **Root directory:** `apps/api`
4. **Build command:** `pnpm install` (il Worker si builda al momento del deploy, non c'e' step esplicito con wrangler).
5. **Deploy command:** lascia il default (`npx wrangler deploy`).
6. **Nome del Worker:** `skillherz-crm` (D2: usa `*.workers.dev` per ora).
7. Deploy.

L'URL risultante sara' `https://skillherz-crm.<il-tuo-account>.workers.dev`.

## 3. Imposta i secret del Worker

```sh
# Dal terminale, nella repo
cd apps/api
pnpm wrangler login
pnpm wrangler secret put DATABASE_URL
# Incolla la stringa di connessione del passo 1
pnpm wrangler secret put SUPABASE_URL
# Es.: https://gpjojdkxunfouypijfki.supabase.co (senza slash finale).
# Da qui il Worker scarica la JWKS per validare i JWT asimmetrici
# emessi da Supabase Auth (ES256 via `/auth/v1/.well-known/jwks.json`).
```

> **Nota:** la vecchia env `SUPABASE_JWT_SECRET` (HS256 condiviso) non e' piu'
> usata. Supabase ha migrato ai JWT Signing Keys asimmetrici (ECC P-256) e
> il Worker valida via JWKS. Riferimento: `apps/api/src/index.ts`
> funzione `autorizzaConsole` + modulo `jose`.

## 4. Prima applicazione delle migrazioni in produzione

Il tool `scripts/migrate.ts` applica le migrazioni al DB puntato da `DATABASE_URL`.

```sh
# Dal root del repo. ATTENZIONE: punta a produzione.
DATABASE_URL="<stringa di connessione del passo 1>" pnpm migrate:status
```

Dovresti vedere tutte le migrazioni elencate come **pending** (la tabella `crm.schema_migrations` non esiste ancora in prod).

Prima di eseguire:
- [ ] Il `migrate:status` ha mostrato le migrazioni che ti aspettavi? Nessuna "ORFANA"?
- [ ] Lo schema `crm` NON esiste gia' in prod per sbaglio? (`\dn` in SQL editor).

Se tutto ok:

```sh
DATABASE_URL="<stringa di connessione>" pnpm migrate:up
```

Il tool crea `crm.schema_migrations` + applica ogni migrazione in transazione (una fallita = rollback della sola migrazione, le precedenti restano).

Verifica dopo:

```sql
-- SQL Editor prod
select filename, applicata_il from crm.schema_migrations order by applicata_il;
\dt crm.*
```

Dovresti vedere ~12 tabelle + schema_migrations.

## 5. Seed iniziale produzione

Il `pnpm seed:dev` punta al locale: NON lanciarlo contro prod. In prod devi fare un seed minimo a mano:

```sql
-- SQL Editor prod
-- 1. Cliente Edoomark
insert into crm.clienti (nome, ruolo_privacy)
values ('Edoomark', 'titolare')
returning id;
-- Copia l'id, lo userai nei prossimi insert.

-- 2. Sito landingpage
insert into crm.siti (cliente_id, nome, scopo, stato, dominio_live, repository)
values (
  '<ID_CLIENTE_EDOOMARK>',
  'landingpage.skillherz.com',
  'Landing marketing Edoomark',
  'live',
  'landingpage.skillherz.com',
  'Edoomark/skillherz-landing'
)
returning id;

-- 3. Primo membro console (per iniziare a lavorare dalla UI)
--    Usa la tua email aziendale, user_id resta null → al tuo primo login
--    si associa automaticamente.
insert into crm.membri (email, nome, ruoli, stato)
values ('tu@edoomark.com', 'Tuo Nome', ARRAY['sviluppo','approvatore'], 'attivo');
```

Il resto (moduli, versioni, chiavi) lo crei dalla console appena ci entri.

## 6. Smoke test produzione

```sh
# Health check
curl https://skillherz-crm.<account>.workers.dev/health

# Deve rispondere: {"ok":true,"servizio":"crm-api"}
```

Login console:
1. Apri la console deployata (vedi passo 7).
2. Login con l'email seedata al passo 5.
3. Dovrebbe entrare: al primo login la riga `crm.membri` si auto-associa.

## 7. Deploy console (Cloudflare Pages o Workers Assets)

Scelta: Cloudflare Pages (semplice) oppure assets statici del Worker.

**Pages:**
1. Cloudflare Dashboard → Pages → Create → Connect Git.
2. Repo `skillherz-crm`, root `apps/console`.
3. Build command: `pnpm install && pnpm --filter @skillherz-crm/console build`
4. Output directory: `apps/console/dist`
5. Environment variables:
   - `VITE_SUPABASE_URL=<URL del progetto Supabase prod>`
   - `VITE_SUPABASE_ANON_KEY=<Anon key del progetto Supabase prod>`
   - `VITE_API_URL=https://skillherz-crm.<account>.workers.dev`
6. Deploy.

## 8. Primo modulo in produzione

Dalla console (passo 7):
1. Vai in Moduli → + nuovo sito (se non c'e' gia').
2. Crea modulo `orientamento`.
3. Crea versione v1 con i campi (nome, cognome, email, classe, citta) e il consenso.
4. Pubblica.
5. Crea chiave test → copia il valore.

Nel repo `skillherz-landing/orientamento/index.html`:
1. Incolla lo snippet (vedi `docs/riferimento/snippet-landing.md`).
2. Sostituisci URL endpoint, chiave `pub_live_...` (crea una chiave live quando sei pronto), `consenso_versione`.
3. Push su main di quel repo → deploy automatico del Cloudflare Worker della landing.

Due settimane di convivenza Apps Script + CRM, poi si spegne il vecchio.

## 9. Giro di confronto (Sheet ↔ CRM)

Da scrivere quando ci arriviamo. In sintesi: query giornaliera che conta gli invii in `crm.invii` di ieri + conta le righe del Google Sheet di ieri + segnala disallineamenti > 1%.

## Rollback (se qualcosa va storto)

- **Codice del Worker:** nel dashboard Cloudflare → Workers → `skillherz-crm` → Deployments → "Roll back to this version".
- **Migrazione sbagliata:** forward-only. Non si rollback-a; si scrive una migrazione successiva che "corregge" (es. aggiunge colonna + popola + rinomina).
- **Dati corrotti:** restore dal backup Supabase (D6 — avevi provato il ripristino, si spera).
- **Chiave compromessa:** dalla console revoca la chiave + crea una nuova. Il vecchio snippet landing deve essere aggiornato (deploy).

## Checklist finale deploy

- [ ] Password `crm_api` prod impostata e memorizzata in modo sicuro
- [ ] `DATABASE_URL` + `SUPABASE_JWT_SECRET` configurati come wrangler secret
- [ ] `pnpm migrate:up` eseguito con successo in prod
- [ ] Seed minimo (cliente + sito + tuo membro) inserito
- [ ] Worker risponde a `/health`
- [ ] Login console funzionante
- [ ] Primo modulo creato + chiave test generata
- [ ] Landing orientamento ha la doppia fetch (CRM + Apps Script)
- [ ] Primo invio di prova finito in `crm.invii`
- [ ] Primo invio di prova anche nel Sheet
