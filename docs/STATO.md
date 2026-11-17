# Stato — skillherz-CRM

> Snapshot del presente. Si legge in 30 secondi all'inizio di ogni sessione.
> Aggiornato dopo ogni commit (REGOLE.md #1).

**Ultimo aggiornamento:** 2026-11-17
**Ramo corrente:** `docs/governance-progetto`
**Ultimo commit:** `084864f fix(console): kit PDF — testo troncato nei blocchi codice`
**Ultimo commit tecnico:** `084864f fix(console): kit PDF — testo troncato nei blocchi codice`
**Fasi piano:** 1 ✅, 2 ✅, 3 ✅ (deploy prod end-to-end, convivenza landing orientamento live, prima integrazione cliente terzo Uniacque validata), 5 ✅ locale, 6 ✅, 7 ✅ locale.

## URL produzione

- API Worker: `https://skillherz-crm.sviluppo-4bd.workers.dev`
- Console (Pages): `https://skillherz-crm.pages.dev`

## Dev stack locale

Avvio: `pnpm db:start` (Supabase) + `pnpm dev:api` (Worker).

| Servizio | URL/porta | Note |
|---|---|---|
| Postgres | `127.0.0.1:54532` | utente `postgres` / `postgres` (admin), ruolo app `crm_api` / `crm_api_locale` |
| Supabase Studio | http://127.0.0.1:54533 | schema `crm` → 6 tabelle |
| Mailpit (SMTP test) | http://127.0.0.1:54534 | non usato nella Fase 2 |
| Worker CRM | http://localhost:8787 | wrangler dev, port 8787 (richiede `SUPABASE_URL` in .dev.vars) |
| Console | http://localhost:5173 | `pnpm dev:console` (proxy /v1 → 8787) |

**Chiavi test seedate in locale** (via `pnpm seed:dev`, stabili tra reset):
- `orientamento`   → `pub_test_1e18dfee262b56e1cbfd86b3e3b56489` (`v1-orient-20261026`)
- `imprese`        → `pub_test_d41d8cd98f00b204e9800998ecf8427e` (`v1-imprese-20261026`)
- `talentmatching` → `pub_test_098f6bcd4621d373cade4e832627b4f6` (`v1-talentmatching-20261026`)
- `studenti`       → `pub_test_5ebe2294ecd0e0f08eab7690d2a6ee69` (`v1-studenti-20261026`, richiede_maggiore_14)

## Cosa e' pronto

- Schema `crm` completo (**11 tabelle operative**: `clienti`, `siti`, `moduli`, `moduli_versioni`, `chiavi`, `invii`, `consensi_minori`, `membri`, `eventi`, `policy_versioni`, `kit_inviati`) + `schema_migrations` del tool + vincoli + trigger di immutabilita' su eventi/moduli_versioni/policy_versioni
- Ruolo `crm_api` con accesso solo a schema `crm`
- `apps/api`: 20+ endpoint — `POST /v1/submit`, flusso consenso `/v1/consenso/:token` (GET+POST), `GET /v1/me`, lista/scheda/edit/eventi `/v1/invii`, `GET/POST /v1/clienti`, `GET /v1/siti`, dettaglio+builder `/v1/moduli/:id`, `POST /v1/moduli/:id/{versioni,pubblica,chiavi,invia-kit}`, `PATCH /v1/chiavi/:id`, kit storico `/v1/moduli/:id/kit`, policy `/v1/policies` + pubblico `/v1/policy/:nome`, membri `/v1/membri`. Auth JWKS ES256 + CORS catch-all `/v1/*`. **Vitest 76/76** verde
- `apps/console`: React 18 + Vite + Tailwind + TanStack Query. 6 viste — **Contatti** (lista+scheda+timeline eventi), **Moduli** (dettaglio con versioni+chiavi+kit, pulsante nuovo sito+modulo, builder versione+chiavi), **Clienti** (lista con conteggio siti + CRUD), **Policy** (versioni privacy+termini con editor markdown), **Membri** (CRUD con onboarding), **NuovoSito** (con selector cliente + creazione inline). Kit integrazione come **PDF scaricabile** con **prompt auto-contenuto per Claude** (jsPDF lazy-loaded). Build principale 471 KB (128 KB gz)
- Script: `pnpm seed:dev` (dati stabili locali), `pnpm scadenza:consensi` (cron Fase 5 stub), `pnpm migrate:{up,status,mark}` (D1)
- `packages/schemi`: `SchemaPayloadInvio`, `separaDatiSpecifici`, **Vitest 14/14** verde
- `packages/sdk`: `inviaForm(payload, opts)` fire-and-forget, zero dep runtime, Vitest 7/7 verde
- `docs/riferimento/snippet-landing.md`: snippet copia-incolla per il doppio invio nelle landing HTML pure, con mapping campi per orientamento/imprese/talentmatching
- `scripts/seed-dev.ts` + `pnpm seed:dev`: dev stack riproducibile in un comando (3 moduli, 3 chiavi test stabili)

## Fase 3 — deploy produzione: CHIUSA (2026-11-17)

End-to-end verificato in sessione:
- Worker `skillherz-crm.sviluppo-4bd.workers.dev` — `/health` 200, CORS /v1/* ok.
- Console Pages `skillherz-crm.pages.dev` — login OK con account Supabase Auth condiviso.
- Secrets Worker: `DATABASE_URL` (shared Supavisor `crm_api.gpjojdkxunfouypijfki`) + `SUPABASE_URL`.
- Migrazioni prod: 10 applicate (9 iniziali + fix publish-bozza), 12 tabelle `crm.*`.
- Seed prod: cliente Edoomark + sito `landingpage.skillherz.com` + membri `sviluppo@edoomark.com` e `marcoferrari.wk@gmail.com` (`sviluppo`+`approvatore`).
- Primo modulo creato da UI, pubblicato, chiave `pub_test_*` generata.
- **Primo `POST /v1/submit` reale ok** (Mario Rossi, `stato=nuovo`, `prova=true`).

## Convivenza landing — avviata (2026-11-17)

- **orientamento** di `landingpage.skillherz.com`: patch `d9d7f13` nel repo `skillherz-landing` (PR #1 merged). Seconda fetch fire-and-forget verso il CRM accanto all'Apps Script. Primo invio reale shadow registrato in `crm.invii` con `prova=true`.
- **Uniacque** (cliente terzo, sito `uniacque-scuole.pages.dev`): kit PDF generato dalla console, prompt incollato in un AI assistant → integrazione riuscita al primo colpo (confermato da utente). Validato il flusso "zero accessi DB per sviluppatore terzo".

## Blocchi attivi

- Localmente Supabase CLI emette ancora HS256: il flusso login console con `wrangler dev` + Supabase locale non si valida. Non blocca: test coperti, auth collaudata in prod.
- **Workers Builds Git Integration del repo `skillherz-landing` non si innesca al push su main**: ultimo deploy automatico 2026-09-27, il 17 ho dovuto lanciare `npx wrangler deploy` manualmente. Da investigare al prossimo deploy di una landing.
- Residuo in DB locale: modulo scollegato `studenti_smoke` + righe test varie (non interferiscono; spariscono al prossimo `pnpm db:reset`).

## Note di sessione

- Il dev stack e' stato lasciato acceso al termine dell'ultima sessione. `pnpm db:stop` per spegnere Supabase, `Ctrl-C` nel terminale wrangler per fermare il Worker.
- Backend Apps Script "Contatti campagne" (quello che riceve i form delle landing) **non e' stato condiviso**: lavoreremo riproducendo il comportamento visibile e verificabile. L'utente lo cerchera' se dovesse servire; altrimenti vedremo durante la convivenza se qualcosa diverge.
