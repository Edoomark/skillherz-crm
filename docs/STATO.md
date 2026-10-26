# Stato — skillherz-CRM

> Snapshot del presente. Si legge in 30 secondi all'inizio di ogni sessione.
> Aggiornato dopo ogni commit (REGOLE.md #1).

**Ultimo aggiornamento:** 2026-10-26
**Ramo corrente:** `docs/governance-progetto`
**Ultimo commit:** `f0b33e8 test: vitest in packages/schemi (14/14) e apps/api (9/9)`
**Ultimo commit tecnico:** `f0b33e8 test: vitest in packages/schemi (14/14) e apps/api (9/9)`
**Fase piano:** 2 — SDK + integrazione landing locale (🚧 in corso)

## Dev stack locale

Avvio: `pnpm db:start` (Supabase) + `pnpm dev:api` (Worker).

| Servizio | URL/porta | Note |
|---|---|---|
| Postgres | `127.0.0.1:54532` | utente `postgres` / `postgres` (admin), ruolo app `crm_api` / `crm_api_locale` |
| Supabase Studio | http://127.0.0.1:54533 | schema `crm` → 6 tabelle |
| Mailpit (SMTP test) | http://127.0.0.1:54534 | non usato nella Fase 2 |
| Worker CRM | http://localhost:8787 | wrangler dev, port 8787 |

**Chiave test seedata in locale:** `pub_test_1e18dfee262b56e1cbfd86b3e3b56489`
**Modulo associato:** `orientamento` (versione 1, `consenso_privacy_versione = v1-orient-20261026`)

## Cosa e' pronto

- Schema `crm` completo (6 tabelle: `clienti`, `siti`, `moduli`, `moduli_versioni`, `chiavi`, `invii`) + vincoli + 9 trigger
- Ruolo `crm_api` con accesso solo a schema `crm`
- `apps/api`: endpoint `POST /v1/submit` + `GET /health`, validazione completa (chiave, origin, consenso, versione, honeypot, antispam, minori), **Vitest 9/9** verde (integrazione contro Supabase locale)
- `packages/schemi`: `SchemaPayloadInvio`, `separaDatiSpecifici`, **Vitest 14/14** verde
- `packages/sdk`: `inviaForm(payload, opts)` fire-and-forget, zero dep runtime, Vitest 7/7 verde
- `docs/riferimento/snippet-landing.md`: snippet copia-incolla per il doppio invio nelle landing HTML pure

## In corso (prossimo commit)

- Priorita' 2 e 3 del TODO: snippet pronti per `imprese/index.html` e `talentmatching/index.html`, `scripts/seed-dev.ts`, prima migrazione `crm.consensi_minori`.

## Blocchi attivi

- **Fase 3 (deploy produzione):** vedi `DOMANDE-APERTE.md` → D1, D2, D5, D6, D7
- **Fase 6 (console):** vedi `DOMANDE-APERTE.md` → D3

Finche' questi non sono chiusi, lavoriamo in locale e sulla Fase 2.

## Note di sessione

- Il dev stack e' stato lasciato acceso al termine dell'ultima sessione. `pnpm db:stop` per spegnere Supabase, `Ctrl-C` nel terminale wrangler per fermare il Worker.
- Backend Apps Script "Contatti campagne" (quello che riceve i form delle landing) **non e' stato condiviso**: lavoreremo riproducendo il comportamento visibile e verificabile. L'utente lo cerchera' se dovesse servire; altrimenti vedremo durante la convivenza se qualcosa diverge.
