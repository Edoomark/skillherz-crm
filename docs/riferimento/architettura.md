# Architettura — skillherz-CRM

Overview tecnica, una pagina. Per dettagli: vedi `schema-crm.md` (DB), `convivenza-landing.md` (strategia di migrazione), `CONTESTO-CRM.md` sez. 3-4 (per quadro generale e stack).

## Diagramma di flusso

```
landing (imprese/orientamento/talentmatching/studenti)
    │
    │  POST /v1/submit  (text/plain + body JSON, header X-CRM-Key)
    │  + POST al vecchio Apps Script in parallelo (fase convivenza)
    ▼
Worker Cloudflare (Hono)                     ← apps/api
    │
    │  pg driver (postgres.js) via nodejs_compat
    │  user: crm_api  password: wrangler secret
    ▼
Supavisor pooler (incluso in Supabase Pro)   ← connessione gratuita
    │
    ▼
Postgres 17 — schema `crm`                   ← supabase/migrations
    │  (schema `public` vicino = gestionale, non si tocca)
    │
    ▼  (fase 6)
Console React @edoomark.com                  ← apps/console (futuro)
    autenticazione via Cloudflare Access (D3)
```

## Componenti del repo

| Cartella | Cosa fa | Stato |
|---|---|---|
| `apps/api/` | Worker Cloudflare (Hono) con `/v1/submit` e `/health` | Fase 1 ✅ |
| `apps/console/` | Console React (Vite + Tailwind + shadcn/ui) | Fase 6 ⬜ |
| `packages/sdk/` | SDK TypeScript da attaccare alle landing | Fase 2 🚧 |
| `packages/schemi/` | Validazioni Zod condivise (API, SDK, console) | Fase 1 ✅ |
| `supabase/` | Dev stack locale, migrazioni, seed | Fase 1 ✅ |
| `docs/` | Governance (regole, piano, stato) + riferimento tecnico | Fase 1 ✅ |

## Flussi applicativi (per fase)

### Fase 2-4 — Invio form dalla landing
1. Utente compila form sulla landing.
2. Al click "Invia", il JS della landing fa **due fetch** in parallelo:
   - al vecchio Apps Script (`AKfyc.../exec`) — il risultato va all'utente
   - al CRM nuovo (`/v1/submit`) con `keepalive: true` — fire and forget
3. Il CRM valida (chiave, origin, consenso, versione, honeypot, antispam), classifica (nuovo / spam / in_attesa_consenso) e scrive in `crm.invii`.
4. Risposta `{ok: true, titolo, messaggio}` compatibile Apps Script.
5. Confronto offline (fase 3): script che paragona Google Sheet e `crm.invii` per detectare divergenze.

### Fase 5 — Flusso minori
1. Studente < 14 compila form `studenti`.
2. CRM crea invio con `stato = in_attesa_consenso`, salva `email_genitore`, genera token UUID in `crm.consensi_minori`.
3. CRM invia mail al genitore (Resend, mittente `edoolearning.com`).
4. Genitore apre link `landingpage.skillherz.com/studenti/consenso?t=<token>`.
5. Al clic (mai all'apertura): la pagina chiama `POST /v1/consenso/:token` con `{scelta}`.
6. CRM aggiorna lo stato: `nuovo` o `consenso_rifiutato` (nel secondo caso: PII nullificate).
7. Cron settimanale: cancellazione soft dei contatti senza risposta dopo 30 giorni.

### Fase 6 — Console operatori
1. Operatore (@edoomark.com) va sulla console.
2. Cloudflare Access gestisce il login.
3. La console chiama l'API con il JWT di Access.
4. Tabella contatti con filtri, scheda dettagliata, stato/note editabili.
5. Per i minori in attesa: campi riservati nascosti dall'API, non solo dalla UI.

## Scelte di sicurezza chiave

| Scelta | Dove | Perche' |
|---|---|---|
| Mai `service_role` nel CRM | Codice `apps/api` | Isolamento rispetto al gestionale (CONTESTO regola 3) |
| Schema `crm` non esposto alle API Supabase | `supabase/config.toml` | Il worker parla direttamente al DB col ruolo `crm_api` |
| Chiave pubblica sola scrittura | `crm.chiavi` + GRANT | Il kit landing non e' un segreto |
| Vincoli di dominio al DB | `supabase/migrations/*` | Il DB tiene se l'API fa un errore |
| Honeypot + antispam → stato `spam` | `apps/api` | Non diamo segnali al bot (risposta ok falsa) |
| Minori: dati nascosti all'API | Fase 6 | Non basta mascherare in UI |

## Convenzioni

Per il dettaglio: `convenzioni.md` (quando creato). Riassunto:

- Naming DB: snake_case italiano, `uuid` + `gen_random_uuid()`, audit via trigger
- Naming cartelle/file: kebab-case
- Naming TypeScript: `PascalCase` tipi, `camelCase` variabili e funzioni, `UPPER_SNAKE` costanti
- Validazione: fonte unica in `packages/schemi` (Zod)
- Commit: conventional in italiano
- Niente linter configurato (per allineamento col gestionale)
