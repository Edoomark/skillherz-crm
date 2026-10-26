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
```

## Seed di dati di prova

Un cliente, un sito, un modulo (`orientamento`), una versione, una chiave di test:

```
docker exec supabase_db_skillherz-crm psql -U postgres -d postgres -c "
insert into crm.clienti (nome, ruolo_privacy) values ('Edoomark', 'titolare');
insert into crm.siti (cliente_id, nome, dominio_live, stato)
  select id, 'landingpage.skillherz.com', 'landingpage.skillherz.com', 'live'
  from crm.clienti where nome='Edoomark';
insert into crm.moduli (sito_id, nome, stato)
  select id, 'orientamento', 'pubblicato'
  from crm.siti where nome='landingpage.skillherz.com';
insert into crm.moduli_versioni (modulo_id, numero, campi, consenso_privacy_testo, consenso_privacy_versione, pubblicata_il)
  select id, 1, '[]'::jsonb, 'Autorizzo il trattamento...', 'v1-orient-20261026', now()
  from crm.moduli where nome='orientamento';
update crm.moduli set versione_attiva_id = (select id from crm.moduli_versioni limit 1) where nome='orientamento';
insert into crm.chiavi (modulo_id, ambiente, valore, domini_ammessi)
  select id, 'test',
         'pub_test_' || substring(md5(random()::text) || md5(random()::text) from 1 for 32),
         ARRAY[]::text[]
  from crm.moduli where nome='orientamento';
"
```

Prendi la chiave generata:

```
docker exec supabase_db_skillherz-crm \
  psql -U postgres -d postgres -t -A \
  -c "select valore from crm.chiavi where ambiente='test' limit 1;"
```

(La chiave cambia a ogni seed. Tieni a mano l'ultimo valore.)

## Avvio del Worker

```
pnpm dev:api              # wrangler dev su http://localhost:8787
```

Al primo giro scarica `workerd` e `esbuild`. Dopo partono in ~2 secondi.

## Verifica end-to-end

```
# Health check
curl http://localhost:8787/health

# Submit valido (sostituisci la chiave con quella seedata)
curl -X POST http://localhost:8787/v1/submit \
  -H "X-CRM-Key: pub_test_<quello_che_ti_ha_dato_il_seed>" \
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

## Spegnere tutto

```
# Nel terminale del Worker: Ctrl-C

pnpm db:stop              # ferma Supabase (preserva i dati)
```

Per **svuotare** il dev stack e ricominciare da zero:

```
pnpm db:reset             # riapplica le migrazioni, cancella i dati
```

## Problemi comuni

**"Docker not running"**: aprire Docker Desktop, aspettare che il daemon sia up (icona grigia → verde), riprovare.

**"port 5453x already in use"**: hai gia' un `supabase start` di questo progetto in esecuzione. `docker ps | grep skillherz-crm` per verificare, oppure `pnpm db:stop`.

**"collisione con il gestionale"**: se avvi anche `supabase start` del gestionale, usa porte 5452x. Non devono mai collidere. Se collidono: verifica che `supabase/config.toml` del CRM dica 5453x e del gestionale 5452x.

**"wrangler non trova DATABASE_URL"**: controlla che `apps/api/.dev.vars` esista e contenga la stringa di connessione. `wrangler dev` lo legge all'avvio.

**"permission denied for schema crm"** dal Worker: hai dimenticato `alter role crm_api with password '...'`? Oppure la password nel `.dev.vars` non combacia?

**"column 'xxx' does not exist"**: la migrazione non e' aggiornata. `pnpm db:reset` per riapplicare da zero.
