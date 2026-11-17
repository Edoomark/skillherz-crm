# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — convivenza landing in corso

- [ ] **Confronto Sheet ↔ `crm.invii`** (solo prova=true) sugli invii orientamento del periodo di convivenza. Script da scrivere o giro manuale settimanale.
- [ ] **Swap `pub_test_` → `pub_live_`** nel landing `orientamento` quando il confronto conferma parita' dei dati per ~2 settimane.
- [ ] Portare la stessa patch alle altre landing: `/imprese`, `/talentmatching`, `/studenti` (ciascuna con la sua `consenso_versione` + chiave).
- [ ] Spegnimento Apps Script una landing alla volta a convivenza conclusa.

## Priorita' 2 (migliorie console / API)

- [ ] **Allineare grafica console al design system Skillherz**: palette gradient blue/purple/pink + font Plus Jakarta Sans + radius/spacing coerenti con le landing (`skillherz-landing/orientamento/index.html` come riferimento). Oggi la console usa lo slate neutro Tailwind: funzionale ma dissonante rispetto al resto dell'ambiente digitale Skillherz. Tocca `apps/console/tailwind.config.js` + i componenti pagina.
- [ ] **Precompilare ID versione consenso in UI creazione versione** (`DettaglioModulo.tsx`): pattern `v<numero>-<slug-modulo>-YYYYMMDD` auto, modificabile a mano.
- [ ] **Investigare Workers Builds del repo `skillherz-landing`**: il push su main del 17/11 non ha triggerato redeploy automatico. Deploy manuale via `npx wrangler deploy` ha funzionato. Verificare Settings → Build & Deployments → trigger.
- [ ] Filtro per sito/modulo nella lista contatti (dropdown)
- [ ] Vista audit globale (timeline di tutti gli eventi, filtrabile per membro/entita)
- [ ] Pagina pubblica di consenso minori nel repo `skillherz-landing` che chiama `/v1/consenso/:token`
- [ ] Nuovo ruolo DB `crm_console` separato da `crm_api`: SELECT su tutto `crm`, UPDATE su `invii.stato`+`invii.note`+`membri` (se vale la complessita' al deploy prod)

## Priorita' 3 (deprecato o deprioritizzato)

- [ ] ~~Resend reale al posto dello stub kit~~ — **superato**: il kit ora e' un PDF scaricabile client-side con prompt per AI assistant. Email potrebbe tornare se serve notificare in automatico, ma non e' piu' il flusso principale.

## Da chiarire con l'utente (per sbloccare le prossime fasi)

Vedere `DOMANDE-APERTE.md`. Niente di urgente al momento.

## Fatto di recente (ultime righe spuntate)

- [x] **Kit integrazione come PDF scaricabile con prompt Claude** (jsPDF lazy-loaded, no email stub) — commit `29b6e10`/`084864f` (2026-11-17)
- [x] **Gestione clienti da console**: GET/POST `/v1/clienti`, tab Clienti, selector + creazione inline in NuovoSito (zero SQL per onboardare un cliente terzo) — commit `85c9033` (2026-11-17)
- [x] **Convivenza landing orientamento live**: PR #1 su `skillherz-landing` merged, seconda fetch fire-and-forget verso CRM, primo invio shadow registrato — commit landing `d9d7f13` (2026-11-17)
- [x] **CORS catch-all `/v1/*`** nel Worker: fissa i preflight falliti degli endpoint della console deployati — commit `f9d005a` (2026-11-17)
- [x] **Fase 3 deploy prod end-to-end**: Worker `skillherz-crm.sviluppo-4bd.workers.dev`, Console `skillherz-crm.pages.dev`, auth JWKS ES256, pooler Supavisor shared, fix trigger publish bozza, primo invio prod verificato — commit `5ff7a1d`/`1b152e5` (2026-11-17)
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
