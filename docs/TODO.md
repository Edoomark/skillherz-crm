# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — prossimo commit

- [ ] Endpoint `GET /v1/invii/:id` dedicato: ritorna `dati_specifici` + consenso minori (se presente) + storia audit
- [ ] Scheda contatto: refactor per usare `GET /v1/invii/:id` e mostrare `dati_specifici` (campi azienda/ruolo/classe/eta/ecc.)
- [ ] Migrazione `crm.eventi` + log automatici per gli UPDATE da PATCH /v1/invii/:id

## Priorita' 2

- [ ] Nuovo ruolo DB `crm_console` + migrazione: SELECT su tutto `crm`, UPDATE su `invii.stato`+`invii.note`+`membri`
- [ ] Logica mail al genitore (Resend) con stub locale (console.log) + segnalibro per prod
- [ ] Filtro per sito/modulo nella lista contatti (dropdown dei siti disponibili)

## Da chiarire con l'utente (per sbloccare Fase 3+)

Vedere `DOMANDE-APERTE.md`. Niente di urgente nella Fase 2 corrente.

## Fatto di recente (ultime 5 righe spuntate)

- [x] `GET /v1/invii` + `PATCH /v1/invii/:id` con policy PII minori + vista Contatti e SchedaContatto nella console (Vitest 39/39) — commit `4abf91d` (2026-10-26)
- [x] Scaffolding `apps/console` (React+Vite+Tailwind+TanStack Query, Login/AccessoNegato/Dashboard) + endpoint `GET /v1/me` con validazione JWT Supabase — commit `dcaa3bb` (2026-10-26)
- [x] Chiuse D1 (tool migrazioni `scripts/migrate.ts`), D2 (`.workers.dev`), D3 (`crm.membri` + Supabase Auth), D5 (opzione A), D7 (Workers Git Integration). Migrazione `crm.membri` applicata — commit `02029ce` (2026-10-26)
- [x] CORS su /v1/consenso + `scripts/scadenza-consensi.ts` (equivalente locale del cron Fase 5) + log decisioni emerse — commit `caeb309` (2026-10-26)
- [x] Snippet landing /studenti + guida end-to-end `flusso-minori.md` — commit `e4be9d3` (2026-10-26)
- [x] Flusso minori end-to-end locale: generazione token in `/v1/submit`, endpoint `GET`/`POST /v1/consenso/:token`, seed modulo `studenti` + 12 nuovi test (Vitest api 21/21) — commit `4b1b4ef` (2026-10-26)
- [x] Migrazione `crm.consensi_minori` + trigger di coerenza (token UUID monouso, scadenza 30gg, propagazione stato invio) — commit `60e39db` (2026-10-26)
- [x] Seed `pnpm seed:dev` idempotente (3 moduli, 3 chiavi test stabili) + mapping snippet per imprese/talentmatching — commit `4bf0a8e` (2026-10-26)
- [x] Vitest schemi 14/14 + Vitest api 9/9 (integrazione contro Supabase locale) — commit `f0b33e8` (2026-10-26)
- [x] SDK `inviaForm` fire-and-forget + Vitest 7/7 + snippet landing — commit `9a57ed2` (2026-10-26)
