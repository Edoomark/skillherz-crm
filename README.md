# skillherz-CRM

Piattaforma CRM di Edoomark per raccogliere i dati inviati dai form delle landing e dei siti dei clienti. Sostituisce gli script Google Apps Script attuali.

Il contesto completo e le regole non negoziabili stanno in [`CONTESTO-CRM.md`](./CONTESTO-CRM.md): **leggerlo prima di scrivere codice**.

## Dove siamo nel piano

Siamo partiti costruendo il sostituto (fase 3 del CONTESTO: "fondamenta"). Nella **prima fase di integrazione** il nuovo CRM gira **in parallelo** agli Apps Script: le landing continuano a chiamare il vecchio endpoint come oggi, e in piu' chiamano il nuovo CRM in modalita' "fire and forget" per confrontare i dati. Quando per un periodo i dati coincidono, spegniamo il vecchio su quella landing. Niente del vecchio sistema viene toccato finche' il nuovo non e' stabile.

Scope prima integrazione: **imprese, orientamento, talentmatching**. `studenti` entra dopo perche' ha i minori sotto i 14 anni (CONTESTO sez. 2 punto 6).

## Struttura del repo

```
skillherz-CRM/
├── apps/
│   └── api/              # Worker Cloudflare (Hono) — endpoint pubblico CRM
├── packages/
│   ├── sdk/              # SDK TypeScript da attaccare alle landing
│   └── schemi/           # Validazioni Zod condivise (API, SDK, console futura)
├── supabase/
│   ├── config.toml       # Dev stack locale, porte 5453x
│   ├── migrations/       # SQL numerate (schema `crm` separato da `public`)
│   └── seed/             # Dati finti di prova (zero dati reali, mai)
├── docs/                 # Note operative
├── CONTESTO-CRM.md
├── README.md
├── .gitignore
├── package.json          # workspace root (pnpm)
└── pnpm-workspace.yaml
```

## Prerequisiti locali

- **Node 20.11+**
- **pnpm 9+** (`corepack enable` oppure `npm i -g pnpm`)
- **Docker Desktop** (serve a `supabase start`)
- **Supabase CLI** (`brew install supabase/tap/supabase` o equivalente)
- **Wrangler** (`pnpm add -g wrangler`, oppure usato tramite `pnpm --filter @skillherz-crm/api dev`)

## Avvio del dev stack

Il CRM e il gestionale **non condividono lo stesso Postgres locale**: ogni progetto ha il suo `supabase start`. Avviati insieme occupano porte diverse e non si vedono.

```
# Dalla root del repo CRM
pnpm db:start      # supabase start, porte 54530-54537
pnpm dev:api       # wrangler dev del Worker CRM

# (In un terminale separato, dentro il repo del gestionale, il suo supabase start
# occupa 54520-54527 come oggi: nessuna collisione.)
```

Studio del CRM: http://127.0.0.1:54533 — Postgres del CRM: `postgresql://postgres:postgres@127.0.0.1:54532/postgres`.

## Convivenza con il gestionale e con gli Apps Script

- Stesso progetto Supabase in produzione (quello Pro gia' attivo del gestionale), schemi diversi: `public` (gestionale) + `crm` (questo progetto). **Finche' le decisioni aperte della sezione 9 di `CONTESTO-CRM.md` non sono chiuse, non si tocca la produzione**: tutto quello che facciamo gira solo in locale.
- Gli Apps Script di oggi (`contatti-campagne`, `gestionale-contatti-landing`, `delta-navigator`) restano dove sono, su `script.google.com`. In questo repo non entrano: li affianchiamo con il CRM, non li duplichiamo.

## Workflow

1. Ramo da `main`: `git checkout -b <tipo>/<titolo-breve>` (es. `feat/endpoint-submit`, `fix/validazione-email`).
2. Modifiche locali, test locali.
3. Verifica segreti (sotto).
4. Push, PR, revisione da almeno una persona.
5. Merge su `main`. Mai push diretto.

## Verifica segreti prima del commit

```
git diff --cached | grep -E "(AKfyc|AIza|ya29\\.|-----BEGIN|api[_-]?key|secret|token|password)" -i
```

Falsi positivi possibili (es. parola "token" in commenti sui consensi minori). Leggi la riga e decidi.

Le password del ruolo `crm_api` di produzione **non entrano mai nel repo**: si impostano via Dashboard Supabase o `wrangler secret put`.

## Cosa NON fare

- Non applicare migrazioni al progetto Supabase di produzione finche' il tool di migrazione dedicato al CRM non e' deciso (CONTESTO-CRM.md sez. 9).
- Non toccare il gestionale (schema `public`, Auth, Edge Functions).
- Non prendere decisioni sui punti della sezione 9: proporre e chiedere.
