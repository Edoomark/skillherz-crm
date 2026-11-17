# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — prossimo commit

(vuoto: Fase 3 deploy produzione chiusa. Smoke test end-to-end OK il 2026-11-17.)

## Priorita' 1-bis — dopo deploy prod (convivenza landing)

- [ ] Creare chiave `pub_live_...` quando si collegherà la prima landing reale
- [ ] Integrare snippet (`docs/riferimento/snippet-landing.md`) in `Edoomark/skillherz-landing/orientamento/index.html`
- [ ] Monitorare 2 settimane di convivenza Apps Script + CRM, poi spegnere Apps Script una landing alla volta

## Priorita' 2 (migliorie, non bloccanti)

- [ ] Nuovo ruolo DB `crm_console` separato da `crm_api`: SELECT su tutto `crm`, UPDATE su `invii.stato`+`invii.note`+`membri` (se vale la complessita' al deploy prod)
- [ ] Filtro per sito/modulo nella lista contatti (dropdown)
- [ ] Vista audit globale (timeline di tutti gli eventi, filtrabile per membro/entita)
- [ ] Resend reale al posto dello stub kit (prod)
- [ ] Pagina pubblica di consenso minori nel repo `skillherz-landing` che chiama `/v1/consenso/:token`
- [ ] Script di confronto Sheet↔CRM giornaliero (post deploy)

## Da chiarire con l'utente (per sbloccare Fase 3+)

Vedere `DOMANDE-APERTE.md`. Niente di urgente nella Fase 2 corrente.

## Fatto di recente (ultime 5 righe spuntate)

- [x] **Fase 3 deploy prod end-to-end**: Worker `skillherz-crm.sviluppo-4bd.workers.dev`, Console `skillherz-crm.pages.dev`, auth JWKS ES256, pooler Supavisor shared, CORS catch-all /v1/*, fix trigger publish bozza, primo invio prod verificato — commit `5ff7a1d`/`f9d005a`/`1b152e5` (2026-11-17)
- [x] Playbook deploy-prod.md + schema-crm aggiornato con 5 tabelle nuove — commit `3d66f5d`/`83714d2` (2026-10-26)
- [x] Fase 7 completa (locale): builder sito+modulo+versione+pubblica+chiavi+kit stub + crm.kit_inviati, UI DettaglioModulo con tutte le mutazioni — commit `02d9752`/`79f5a18`/`fa476be`/`f4c0ab0` (2026-10-26)
- [x] Fase 6 completa: policy privacy D5 + gestione membri con onboarding automatico via email + vista Moduli + eventi audit timeline — commit `02029ce`/`f4704b5`/`02d9752`/`caeb309` (2026-10-26)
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
