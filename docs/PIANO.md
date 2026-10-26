# Piano skillherz-CRM

Riferimento maestro: `CONTESTO-CRM.md` sez. 10 (le fasi 1-8). Qui le spezzo in task concreti con stato.

Convenzione: ✅ fatto · 🚧 in corso · ⬜ da fare · 🛑 bloccato

Dove c'e' 🛑, il motivo e' sempre una domanda in `DOMANDE-APERTE.md`.

Snapshot "dove siamo adesso": vedi `STATO.md`. Prossime 3-5 azioni: `TODO.md`.

---

## Fase 0 — Prerequisiti

- ✅ Piano Supabase Pro attivo (chiude parte della sez. 9 — scelta: stesso progetto del gestionale, schemi separati)
- ⬜ Ripristino DB di produzione provato a mano (utente, lato Dashboard) — vedi D6
- ⬜ Cancellare worker legacy `skillherz-studenti` dopo il 27/10 (utente)
- ⬜ Accesso di Paolo al repo `Edoomark/skillherz-landing` (utente)

## Fase 1 — Fondamenta ✅

Chiusa il 2026-10-26.

- ✅ Monorepo pnpm 9 (`apps/api`, `packages/sdk`, `packages/schemi`)
- ✅ Dev stack Supabase locale (porte 5453x, isolato dal gestionale)
- ✅ Migrazione `20261026153000_fondamenta_crm.sql`: schema `crm`, ruolo `crm_api`, funzione audit
- ✅ Migrazione `20261026160000_tabelle_dominio.sql`: 6 tabelle + 9 trigger + vincoli
- ✅ API Hono `POST /v1/submit` + `GET /health` end-to-end in locale
- ✅ Smoke test SQL (7 vincoli) + smoke test HTTP (8 scenari) tutti verdi

## Fase 2 — SDK e integrazione landing locale ✅

Chiusa il 2026-10-26.

- ✅ `packages/sdk/src/index.ts`: funzione `inviaForm(payload, opts)` riusabile (fetch nativo, keepalive, timeout, mai-throw) — commit `9a57ed2`
- ✅ `docs/riferimento/snippet-landing.md`: snippet pronto + mapping per orientamento/imprese/talentmatching — commit `4bf0a8e`
- ✅ Test Vitest: schemi 14/14, sdk 7/7, api 9/9 — commit `f0b33e8`
- ✅ `docs/riferimento/avvio-locale.md`: procedura "da zero" + sezione comandi di sviluppo
- ✅ `scripts/seed-dev.ts` + `pnpm seed:dev`: 3 moduli con chiavi test stabili — commit `4bf0a8e`
- ✅ Anticipata: migrazione `crm.consensi_minori` + trigger di coerenza (schema Fase 5 pronto) — commit `60e39db`

## Fase 3 — Pilota orientamento in produzione 🚧

D1, D2, D5, D7 chiuse (vedi DECISIONI). Residui operativi: D6 (ripristino provato — azione utente), D8 (password `crm_api` prod — azione utente al momento del deploy).

- ✅ Strumento di migrazione proprio (D1): `scripts/migrate.ts` — commit `02029ce`
- ⬜ Test ripristino DB di produzione (D6) — azione utente (vedi DOMANDE-APERTE.md)
- ⬜ Generazione password `crm_api` prod (D8) — azione utente al deploy (vedi DOMANDE-APERTE.md)
- ⬜ Collegare repo a Cloudflare Workers (Git Integration) + impostare secret `DATABASE_URL`
- ⬜ Deploy Worker su `skillherz-crm-api.<account>.workers.dev` (D2)
- ⬜ `pnpm migrate:up` contro Postgres prod (prima volta: applica tutte le migrazioni)
- ⬜ Seed produzione: cliente Edoomark, sito, moduli, chiavi test + live
- ⬜ Modifica `Edoomark/skillherz-landing/orientamento/index.html`: aggiungere seconda fetch verso CRM
- ⬜ Script di confronto Sheet↔CRM giornaliero
- ⬜ Due settimane di convivenza → se coincidenza > 99%, procedere alla fase 4

## Fase 4 — Estensione imprese + talentmatching

- ⬜ Moduli + versioni + chiavi per `imprese` e `talentmatching`
- ⬜ Modifica `imprese/index.html` e `talentmatching/index.html`
- ⬜ Monitoraggio coincidenza

Chiude quando: 3 landing (senza minori) girano stabili con la convivenza.

## Fase 5 — Flusso minori (studenti)

Il pezzo piu' delicato dell'intero progetto.

- ✅ Migrazione `crm.consensi_minori` (anticipata): `id, invio_id FK, token UUID unique monouso, email_genitore, esito, scadenza_il (+30gg), risposto_il, ip_risposta`, + trigger di coerenza e propagazione stato invio — commit `60e39db`
- ✅ `/v1/submit` genera il token UUID nella transazione dell'invio minore; honeypot/antispam skippa il flusso minori — commit `4b1b4ef`
- ✅ `GET /v1/consenso/:token` (metadati) + `POST /v1/consenso/:token` con `{scelta: "conferma"|"rifiuta"}`, 404/409/410 su token non trovato/gia' usato/scaduto — commit `4b1b4ef`
- ✅ Seed del modulo `studenti` con `richiede_maggiore_14=true` e chiave stabile — commit `4b1b4ef`
- ⬜ 🛑 Mail al genitore via Resend (`edoolearning.com` come mittente) — richiede chiave Resend prod (D8-adjacent) e dominio verificato
- ⬜ Riuso della pagina `/studenti/consenso` del repo landing (chiama lo stesso endpoint; va solo rediretta al CRM — richiede deploy, D2)
- ⬜ 🛑 Cron settimanale (`crm.cron.gg_30_minori`): soft delete + nullify PII invii minori > 30gg senza risposta (richiede deploy, D1/D7)
- ⬜ `crm.promemoria` + logica di invio solleciti (CONTESTO sez. 5)
- ⬜ Modifica `studenti/index.html`

Chiude quando: un minore puo' compilare, il genitore riceve mail, conferma o rifiuta, il flusso di cancellazione automatica funziona in locale e produzione.

## Fase 6 — Console interna ✅

D3 chiusa: Supabase Auth condiviso + filtro `crm.membri` + onboarding automatico via email.

- ✅ Tabella `crm.membri` (user_id nullable, email unique, ruoli[], stato) — commit `02029ce` + `20261026220000`
- ✅ `apps/console`: React 18 + Vite + Tailwind + TanStack Query. Login Supabase Auth + guard `/v1/me`
- ✅ Vista Contatti con filtri + paginazione + badge + mascheratura PII
- ✅ Scheda contatto completa (dati, dati_specifici, consensi, tracking, timeline eventi)
- ✅ Vista Moduli con dettaglio versioni + chiavi + statistiche
- ✅ Vista Policy privacy (D5 opzione A)
- ✅ Vista Membri con gestione ruoli + sospensione + onboarding pending
- ✅ Policy "riservato" lato API su `/v1/invii*` (PII minori nascoste)
- ✅ `crm.eventi` append-only + timeline nella scheda + log automatico su PATCH e azioni builder
- ⬜ Nuovo ruolo DB `crm_console` (lettura su tutto `crm`, write su `invii.stato`+`invii.note`+`crm.membri`) — rimandato: `crm_api` basta per MVP; separazione va fatta al deploy prod se giustifica la complessita'

## Fase 7 — Builder guidato e kit via mail ✅ (locale)

- ✅ "Crea nuovo sito" (form console → POST /v1/siti)
- ✅ "Crea nuovo modulo" inline per sito (POST /v1/siti/:id/moduli, 409 duplicati)
- ✅ "Crea nuova versione" con editor campi + consenso (POST /v1/moduli/:id/versioni, numero progressivo)
- ✅ "Pubblica versione": policy 403 se richiede_maggiore_14 senza ruolo approvatore (POST /v1/moduli/:id/pubblica)
- ✅ Generazione chiavi test/live (POST /v1/moduli/:id/chiavi) + revoca con motivo (PATCH /v1/chiavi/:id)
- ✅ Mail allo sviluppatore col kit (POST /v1/moduli/:id/invia-kit — stub locale; Resend in Fase 5 prod)
- ✅ `crm.kit_inviati` traccia tutti gli invii (esito simulato/inviato/errore)
- ⬜ Collegamento Resend reale (richiede chiave + dominio verificato — azione prod)

## Fase 8 — Siti clienti e satelliti

- ⬜ Onboarding del primo sito cliente (nuovo cliente in `crm.clienti`, decisione ruolo privacy → D4)
- ⬜ Delta Navigator: valutare se migrare il satellite o lasciarlo in Apps Script
- ⬜ Export dati per cliente (CSV + conferma cancellazione per richiesta GDPR)

## Fase 9 — Collegamento al gestionale

Capitolo separato. Principio: nessun invio pubblico diventa anagrafica del gestionale senza approvazione umana.

Da pianificare dopo che le fasi 1-8 sono stabili. Non ne parliamo oggi.

---

## Decisioni aperte sez. 9 e dove impattano

| Decisione | Prima e' richiesta in… | Dove sta la domanda |
|---|---|---|
| Strumento di migrazione proprio | Fase 3 | D1 |
| Dominio del Worker | Fase 3 | D2 |
| Login console | Fase 6 | D3 |
| Ruolo privacy Edoomark per siti clienti | Fase 8 | D4 |
| Policy privacy (pagina stabile) | Fase 3 | D5 |
| Ripristino DB provato | Fase 3 | D6 |
| GitHub Actions disponibili | Fase 3 | D7 |
