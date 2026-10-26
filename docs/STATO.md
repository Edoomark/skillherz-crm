# Stato — skillherz-CRM

> Snapshot del presente. Si legge in 30 secondi all'inizio di ogni sessione.
> Aggiornato dopo ogni commit (REGOLE.md #1).

**Ultimo aggiornamento:** 2026-10-26
**Ramo corrente:** `docs/governance-progetto`
**Ultimo commit:** `3d66f5d docs: playbook deploy produzione (Fase 3 passo-passo)`
**Ultimo commit tecnico:** `f4c0ab0 feat: kit integrazione (stub mail) + crm.kit_inviati`
**Fasi piano:** 1 ✅, 2 ✅, 5 ✅ locale, 6 ✅, 7 ✅ locale. **Prossima: 3 (deploy prod)** — resta D6 (ripristino DB da provare) e D8 (password crm_api da generare al deploy).

## Dev stack locale

Avvio: `pnpm db:start` (Supabase) + `pnpm dev:api` (Worker).

| Servizio | URL/porta | Note |
|---|---|---|
| Postgres | `127.0.0.1:54532` | utente `postgres` / `postgres` (admin), ruolo app `crm_api` / `crm_api_locale` |
| Supabase Studio | http://127.0.0.1:54533 | schema `crm` → 6 tabelle |
| Mailpit (SMTP test) | http://127.0.0.1:54534 | non usato nella Fase 2 |
| Worker CRM | http://localhost:8787 | wrangler dev, port 8787 (richiede `SUPABASE_JWT_SECRET` in .dev.vars) |
| Console | http://localhost:5173 | `pnpm dev:console` (proxy /v1 → 8787) |

**Chiavi test seedate in locale** (via `pnpm seed:dev`, stabili tra reset):
- `orientamento`   → `pub_test_1e18dfee262b56e1cbfd86b3e3b56489` (`v1-orient-20261026`)
- `imprese`        → `pub_test_d41d8cd98f00b204e9800998ecf8427e` (`v1-imprese-20261026`)
- `talentmatching` → `pub_test_098f6bcd4621d373cade4e832627b4f6` (`v1-talentmatching-20261026`)
- `studenti`       → `pub_test_5ebe2294ecd0e0f08eab7690d2a6ee69` (`v1-studenti-20261026`, richiede_maggiore_14)

## Cosa e' pronto

- Schema `crm` completo (**11 tabelle operative**: `clienti`, `siti`, `moduli`, `moduli_versioni`, `chiavi`, `invii`, `consensi_minori`, `membri`, `eventi`, `policy_versioni`, `kit_inviati`) + `schema_migrations` del tool + vincoli + trigger di immutabilita' su eventi/moduli_versioni/policy_versioni
- Ruolo `crm_api` con accesso solo a schema `crm`
- `apps/api`: 20+ endpoint — `POST /v1/submit`, flusso consenso `/v1/consenso/:token` (GET+POST), `GET /v1/me`, lista/scheda/edit/eventi `/v1/invii`, `GET /v1/siti`, dettaglio+builder `/v1/moduli/:id`, `POST /v1/moduli/:id/{versioni,pubblica,chiavi,invia-kit}`, `PATCH /v1/chiavi/:id`, kit storico `/v1/moduli/:id/kit`, policy `/v1/policies` + pubblico `/v1/policy/:nome`, membri `/v1/membri`. **Vitest 72/72** verde
- `apps/console`: React 18 + Vite + Tailwind + TanStack Query. 5 viste principali — **Contatti** (lista+scheda+timeline eventi), **Moduli** (dettaglio con versioni+chiavi+kit, pulsante nuovo sito+modulo, builder versione+chiavi, invia kit), **Policy** (versioni privacy+termini con editor markdown), **Membri** (CRUD con onboarding), **NuovoSito**. Build 463KB (126KB gz)
- Script: `pnpm seed:dev` (dati stabili locali), `pnpm scadenza:consensi` (cron Fase 5 stub), `pnpm migrate:{up,status,mark}` (D1)
- `packages/schemi`: `SchemaPayloadInvio`, `separaDatiSpecifici`, **Vitest 14/14** verde
- `packages/sdk`: `inviaForm(payload, opts)` fire-and-forget, zero dep runtime, Vitest 7/7 verde
- `docs/riferimento/snippet-landing.md`: snippet copia-incolla per il doppio invio nelle landing HTML pure, con mapping campi per orientamento/imprese/talentmatching
- `scripts/seed-dev.ts` + `pnpm seed:dev`: dev stack riproducibile in un comando (3 moduli, 3 chiavi test stabili)

## In corso (prossimo commit)

- Fase 6 console (continuo): endpoint `GET /v1/invii/:id` dedicato con `dati_specifici` + consensi, ruolo DB `crm_console` separato, `crm.eventi` per audit
- Fase 3 pilota: deploy del Worker CRM su `*.workers.dev`, migrazione prod via `pnpm migrate:up`, aggiornamento landing orientamento con doppia fetch (richiede azioni utente D6 ripristino DB + D8 password crm_api + collegamento repo a Cloudflare Workers)
- Residuo in DB locale: modulo scollegato `studenti_smoke` (sparisce al prossimo `pnpm db:reset`)

## Blocchi attivi

- **Fase 3 (deploy produzione):** vedi `DOMANDE-APERTE.md` → D1, D2, D5, D6, D7
- **Fase 6 (console):** vedi `DOMANDE-APERTE.md` → D3

Finche' questi non sono chiusi, lavoriamo in locale e sulla Fase 2.

## Note di sessione

- Il dev stack e' stato lasciato acceso al termine dell'ultima sessione. `pnpm db:stop` per spegnere Supabase, `Ctrl-C` nel terminale wrangler per fermare il Worker.
- Backend Apps Script "Contatti campagne" (quello che riceve i form delle landing) **non e' stato condiviso**: lavoreremo riproducendo il comportamento visibile e verificabile. L'utente lo cerchera' se dovesse servire; altrimenti vedremo durante la convivenza se qualcosa diverge.
