# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — prossimo commit

(vuoto: la Fase 2 e' chiusa. Le prossime Fasi 3 e 6 sono bloccate da `DOMANDE-APERTE.md`.)

## Priorita' 2

- [ ] Seed del modulo `studenti` quando sara' prevista la landing: usa `richiede_maggiore_14 = true` + chiave dedicata
- [ ] Endpoint `POST /v1/consenso/:token` + `GET /v1/consenso/:token` nell'API (Fase 5)
- [ ] Job periodico (Cron Worker?) per segnare `scaduto` i consensi oltre scadenza_il + nullify PII invii collegati

## Da chiarire con l'utente (per sbloccare Fase 3+)

Vedere `DOMANDE-APERTE.md`. Niente di urgente nella Fase 2 corrente.

## Fatto di recente (ultime 5 righe spuntate)

- [x] Migrazione `crm.consensi_minori` + trigger di coerenza (token UUID monouso, scadenza 30gg, propagazione stato invio) — commit `60e39db` (2026-10-26)
- [x] Seed `pnpm seed:dev` idempotente (3 moduli, 3 chiavi test stabili) + mapping snippet per imprese/talentmatching — commit `4bf0a8e` (2026-10-26)
- [x] Vitest schemi 14/14 + Vitest api 9/9 (integrazione contro Supabase locale) — commit `f0b33e8` (2026-10-26)
- [x] SDK `inviaForm` fire-and-forget + Vitest 7/7 + snippet landing — commit `9a57ed2` (2026-10-26)
- [x] Governance progetto: REGOLE, PIANO, STATO, TODO, DECISIONI, DOMANDE-APERTE + materiale di riferimento — commit `6aed2b9` (2026-10-26)
