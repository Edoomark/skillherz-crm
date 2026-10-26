# Avvio locale — procedura da zero

Serve a chi riapre il repo e vuole far girare il CRM in locale senza altre domande. Testato su macOS 14 + 15, Node 20.11+, Docker Desktop.

## Prerequisiti (una volta)

- Node ≥ 20.11 (`node --version`)
- Docker Desktop installato e **avviato** (`docker version`)
- Supabase CLI (`brew install supabase/tap/supabase`)
- pnpm (`npm i -g pnpm@9`)

## Primo setup del repo

```
cd /path/al/repo/skillherz-CRM
pnpm install              # installa dipendenze del monorepo
pnpm db:start             # avvia Supabase locale (prima volta: ~5 minuti per scaricare le immagini Docker)
```

Al termine `pnpm db:start` stampa l'elenco di URL, tra cui:
- DB: `postgresql://postgres:postgres@127.0.0.1:54532/postgres`
- Studio: http://127.0.0.1:54533
- Mailpit: http://127.0.0.1:54534

Le migrazioni (fondamenta + tabelle dominio) sono applicate automaticamente al primo avvio. Verifica:

```
docker exec supabase_db_skillherz-crm \
  psql -U postgres -d postgres -c "\dt crm.*"
```

Devi vedere 6 tabelle: `chiavi`, `clienti`, `invii`, `moduli`, `moduli_versioni`, `siti`.

## Impostare la password del ruolo `crm_api` (prima volta)

Il ruolo `crm_api` e' creato dalla migrazione senza password. Impostala in locale (banale, non e' un segreto):

```
docker exec supabase_db_skillherz-crm \
  psql -U postgres -d postgres \
  -c "alter role crm_api with password 'crm_api_locale';"
```

Poi crea `apps/api/.dev.vars` (gia' in `.gitignore`):

```
DATABASE_URL="postgresql://crm_api:crm_api_locale@127.0.0.1:54532/postgres"
SUPABASE_JWT_SECRET="super-secret-jwt-token-with-at-least-32-characters-long"
```

Il `SUPABASE_JWT_SECRET` serve all'endpoint `GET /v1/me` per validare il JWT emesso da Supabase Auth. Il valore sopra e' il default del CLI Supabase in dev (lo stesso per tutti i progetti locali). In produzione: `wrangler secret put SUPABASE_JWT_SECRET` con il valore della Dashboard Supabase → Settings → API → JWT Secret.

## Seed di dati di prova

Un comando — idempotente, non duplica niente, puo' essere rilanciato dopo ogni `db:reset`:

```
pnpm seed:dev
```

Seeda il cliente `Edoomark`, il sito `landingpage.skillherz.com`, tre moduli (`orientamento`, `imprese`, `talentmatching`) con relative versioni di consenso e chiavi di test. A fine run stampa le chiavi, es.:

```
orientamento    pub_test_1e18dfee262b56e1cbfd86b3e3b56489  (v1-orient-20261026)
imprese         pub_test_d41d8cd98f00b204e9800998ecf8427e  (v1-imprese-20261026)
talentmatching  pub_test_098f6bcd4621d373cade4e832627b4f6  (v1-talentmatching-20261026)
```

Le chiavi sono fisse (hardcoded nello script): non cambiano tra `db:reset` e il successivo `pnpm seed:dev`, cosi' i test di `apps/api` restano stabili. Per cambiarle: `scripts/seed-dev.ts`.

## Avvio del Worker

```
pnpm dev:api              # wrangler dev su http://localhost:8787
```

Al primo giro scarica `workerd` e `esbuild`. Dopo partono in ~2 secondi.

## Verifica end-to-end

```
# Health check
curl http://localhost:8787/health

# Submit valido (chiave stabile seedata da `pnpm seed:dev`)
curl -X POST http://localhost:8787/v1/submit \
  -H "X-CRM-Key: pub_test_1e18dfee262b56e1cbfd86b3e3b56489" \
  -H "Content-Type: text/plain;charset=utf-8" \
  -H "Origin: https://landingpage.skillherz.com" \
  --data '{
    "consenso_privacy": "si",
    "consenso_versione": "v1-orient-20261026",
    "nome": "Mario",
    "cognome": "Rossi",
    "email": "mario@example.com",
    "classe": "3 superiore",
    "citta": "Milano",
    "secondi": 42
  }'

# Dovrebbe rispondere {"ok":true,"titolo":"Grazie!","messaggio":"..."}

# Verifica nel DB
docker exec supabase_db_skillherz-crm \
  psql -U postgres -d postgres \
  -c "select stato, email, nome, prova, dati_specifici from crm.invii;"
```

## Avvio della console (Fase 6)

```
cd apps/console
cp .env.example .env.local
cd ../..
pnpm dev:console              # Vite su http://localhost:5173
```

La console richiede login Supabase Auth. Per creare un utente di test in locale:

```
# 1. Studio locale → http://127.0.0.1:54533/project/default/auth/users
#    "Add user" → email + password
#
# 2. Prendi il user_id dalla stessa pagina (colonna UID)
#
# 3. Aggiungilo a crm.membri:
docker exec supabase_db_skillherz-crm psql -U postgres -d postgres -c "
insert into crm.membri (user_id, email, nome, ruoli)
values ('<UID>', 'tu@example.com', 'Nome Test', ARRAY['sviluppo'])
on conflict (user_id) do nothing;
"
```

Senza riga in `crm.membri`, il login va a buon fine ma la console mostra "accesso negato" (comportamento voluto, D3). Logout e nuovo tentativo dopo aver aggiunto il membro.

## Spegnere tutto

```
# Nel terminale del Worker: Ctrl-C

pnpm db:stop              # ferma Supabase (preserva i dati)
```

Per **svuotare** il dev stack e ricominciare da zero:

```
pnpm db:reset             # riapplica le migrazioni, cancella i dati
pnpm seed:dev             # rimette su cliente/sito/moduli/chiavi di test
```

## Comandi di sviluppo utili

| Comando | Cosa fa |
|---|---|
| `pnpm test` | Tutti i test (schemi + sdk + api). Richiede Supabase attivo per i test api. |
| `pnpm typecheck` | `tsc --noEmit` su tutti i workspace. |
| `pnpm --filter @skillherz-crm/schemi test` | Solo test schemi (unit, no DB). |
| `pnpm --filter @skillherz-crm/sdk test` | Solo test SDK (fetch mockato). |
| `pnpm --filter @skillherz-crm/api test` | Solo test API (richiede DB e seed). |
| `pnpm migrate:status` | Stato migrazioni CRM (vedi scripts/migrate.ts). |
| `pnpm migrate:up` | Applica le migrazioni pending al DB locale (prod via `DATABASE_URL=...`). |
| `pnpm scadenza:consensi` | Equivalente locale del cron Fase 5 (segna scaduto + nullify PII). |
| `pnpm dev:console` | Avvia la console su http://localhost:5173 (proxy a 8787 per /v1). |

## Problemi comuni

**"Docker not running"**: aprire Docker Desktop, aspettare che il daemon sia up (icona grigia → verde), riprovare.

**"port 5453x already in use"**: hai gia' un `supabase start` di questo progetto in esecuzione. `docker ps | grep skillherz-crm` per verificare, oppure `pnpm db:stop`.

**"collisione con il gestionale"**: se avvi anche `supabase start` del gestionale, usa porte 5452x. Non devono mai collidere. Se collidono: verifica che `supabase/config.toml` del CRM dica 5453x e del gestionale 5452x.

**"wrangler non trova DATABASE_URL"**: controlla che `apps/api/.dev.vars` esista e contenga la stringa di connessione. `wrangler dev` lo legge all'avvio.

**"permission denied for schema crm"** dal Worker: hai dimenticato `alter role crm_api with password '...'`? Oppure la password nel `.dev.vars` non combacia?

**"column 'xxx' does not exist"**: la migrazione non e' aggiornata. `pnpm db:reset` per riapplicare da zero.
