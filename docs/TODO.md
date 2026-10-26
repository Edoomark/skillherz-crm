# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — prossimo commit

(vuoto: Fasi 2 e 5-locale chiuse. Le prossime Fasi 3/6/8 sono bloccate da `DOMANDE-APERTE.md`.)

## Priorita' 2 (sbloccato ma a bassa priorita')

- [ ] Snippet per `studenti/index.html` nel repo landing (mapping campi + flusso /studenti/consenso che chiama `POST /v1/consenso/:token`)
- [ ] Logica mail al genitore (Resend) con stub locale (console.log) + segnalibro per prod
- [ ] Script di confronto Sheet↔CRM giornaliero (richiede accesso lettura al Sheet attuale — a monte lavoro Apps Script)

## Da chiarire con l'utente (per sbloccare Fase 3+)

Vedere `DOMANDE-APERTE.md`. Niente di urgente nella Fase 2 corrente.

## Fatto di recente (ultime 5 righe spuntate)

- [x] CORS su /v1/consenso + `scripts/scadenza-consensi.ts` (equivalente locale del cron Fase 5) + log decisioni emerse — commit `caeb309` (2026-10-26)
- [x] Snippet landing /studenti + guida end-to-end `flusso-minori.md` — commit `e4be9d3` (2026-10-26)
- [x] Flusso minori end-to-end locale: generazione token in `/v1/submit`, endpoint `GET`/`POST /v1/consenso/:token`, seed modulo `studenti` + 12 nuovi test (Vitest api 21/21) — commit `4b1b4ef` (2026-10-26)
- [x] Migrazione `crm.consensi_minori` + trigger di coerenza (token UUID monouso, scadenza 30gg, propagazione stato invio) — commit `60e39db` (2026-10-26)
- [x] Seed `pnpm seed:dev` idempotente (3 moduli, 3 chiavi test stabili) + mapping snippet per imprese/talentmatching — commit `4bf0a8e` (2026-10-26)
- [x] Vitest schemi 14/14 + Vitest api 9/9 (integrazione contro Supabase locale) — commit `f0b33e8` (2026-10-26)
- [x] SDK `inviaForm` fire-and-forget + Vitest 7/7 + snippet landing — commit `9a57ed2` (2026-10-26)
