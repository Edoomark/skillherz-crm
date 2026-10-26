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

## Fase 2 — SDK e integrazione landing locale 🚧

Obiettivo: pronto per collegare in locale una landing al CRM nuovo in parallelo al vecchio Apps Script.

- ⬜ `packages/sdk/src/index.ts`: funzione `inviaForm(payload, opts)` riusabile
  - Zero dipendenze runtime (fetch nativo, `keepalive: true`)
  - Opts: `{ endpoint: string, chiave: string, timeoutMs?: number }`
  - Return: `Promise<{ok: boolean, ...}>` — mai throw per errori HTTP, solo per crash catastrofici
- ⬜ `docs/riferimento/snippet-landing.md`: snippet pronto (15 righe JS) da incollare accanto al blocco esistente nelle landing. Doppia fetch.
- ⬜ Test Vitest minimali
  - `packages/schemi`: parsing si/sì/no → boolean, `separaDatiSpecifici`
  - `apps/api`: schema valido, versione sbagliata, honeypot, antispam
- ⬜ `docs/riferimento/avvio-locale.md`: procedura "da zero" per chi riapre il repo
- ⬜ Script `scripts/seed-dev.ts` per rigenerare dati di prova riproducibili

Chiude quando: una landing locale puo' inviare al CRM con l'SDK e vedere l'invio in `crm.invii`, test verdi, documentazione completa.

## Fase 3 — Pilota orientamento in produzione 🛑

Bloccata da D1, D2, D5, D6 (vedi `DOMANDE-APERTE.md`).

Quando sbloccata:
- ⬜ Decidere e implementare lo strumento di migrazione proprio (D1)
- ⬜ Deploy Worker CRM in produzione via GitHub Actions
- ⬜ Configurare dominio del Worker (D2)
- ⬜ Seed produzione: cliente Edoomark, sito `landingpage.skillherz.com`, modulo `orientamento`, versione v1, chiavi test + live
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

- ⬜ Nuova migrazione: tabella `crm.consensi_minori`
  - `id uuid, invio_id uuid FK, token uuid unique, email_genitore text`
  - `inviato_il, scade_il (+30gg), confermato_il, rifiutato_il, cancellato_il`
  - `motivo_rifiuto text`
  - trigger che sincronizza `crm.invii.stato` con `consensi_minori.*`
- ⬜ Endpoint `POST /v1/consenso/:token` con `{scelta: "conferma"|"rifiuta"}`
- ⬜ Mail al genitore via Resend (`edoolearning.com` come mittente)
- ⬜ Riuso della pagina `/studenti/consenso` del repo landing (gia' esiste, chiama lo stesso endpoint; va solo rediretta al CRM)
- ⬜ Cron settimanale (`crm.cron.gg_30_minori`): soft delete + nullify PII invii minori > 30gg senza risposta
- ⬜ `crm.promemoria` + logica di invio solleciti (CONTESTO sez. 5)
- ⬜ Modifica `studenti/index.html`

Chiude quando: un minore puo' compilare, il genitore riceve mail, conferma o rifiuta, il flusso di cancellazione automatica funziona in locale e produzione.

## Fase 6 — Console interna 🛑

Bloccata da D3 (login).

Quando sbloccata:
- ⬜ `apps/console`: React 18 + Vite + Tailwind + shadcn/ui + TanStack Table/Query + React Hook Form + Zod (schemi condivisi gia' pronti)
- ⬜ Login via Cloudflare Access per `@edoomark.com`
- ⬜ Nuovo ruolo DB `crm_console` (lettura su tutto `crm`, write su `invii.stato` + `invii.note`)
- ⬜ Vista tabella contatti (riproduce la UI del GESTIONALE CAMPAGNE attuale)
- ⬜ Scheda contatto: campi tipizzati + `dati_specifici` + consensi + provenienza + note
- ⬜ Policy "riservato" lato API: campi PII dei minori in attesa consenso nascosti alla console
- ⬜ `crm.membri` + `crm.eventi` (chi ha fatto cosa, quando)

## Fase 7 — Builder guidato e kit via mail

- ⬜ "Crea nuovo sito" (form console, scrive `crm.siti` + prima riga `crm.clienti` se nuovo)
- ⬜ "Crea nuovo modulo" (form console, genera versione v1 con campi scelti)
- ⬜ "Pubblica versione" (per moduli senza minori: self-service; per moduli con minori: approvazione di un ruolo "approvatore")
- ⬜ Generazione automatica di chiavi test + live
- ⬜ Mail allo sviluppatore col kit (snippet, chiave test, link alla doc)
- ⬜ `crm.kit_inviati` traccia chi ha ricevuto cosa quando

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
