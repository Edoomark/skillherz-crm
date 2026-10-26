# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — prossimo commit

- [ ] Prima migrazione per Fase 5: struttura `crm.consensi_minori` (anche se la Fase 5 e' lontana, lo schema lo progettiamo con calma qui finche' non blocca)
  - token monouso uuid, scadenza 30 giorni
  - vincolo FK a `crm.invii` con cascade su delete? no: audit
  - trigger di coerenza con `crm.invii.maggiore_14 = false`

## Priorita' 2

- [ ] Seed del modulo `studenti` quando `crm.consensi_minori` sara' pronta (per ora rimandato: nessun modulo con minori in dev)

## Da chiarire con l'utente (per sbloccare Fase 3+)

Vedere `DOMANDE-APERTE.md`. Niente di urgente nella Fase 2 corrente.

## Fatto di recente (ultime 5 righe spuntate)

- [x] Seed `pnpm seed:dev` idempotente (3 moduli, 3 chiavi test stabili) + mapping snippet per imprese/talentmatching — commit `4bf0a8e` (2026-10-26)
- [x] Vitest schemi 14/14 + Vitest api 9/9 (integrazione contro Supabase locale) — commit `f0b33e8` (2026-10-26)
- [x] SDK `inviaForm` fire-and-forget + Vitest 7/7 + snippet landing — commit `9a57ed2` (2026-10-26)
- [x] Governance progetto: REGOLE, PIANO, STATO, TODO, DECISIONI, DOMANDE-APERTE + materiale di riferimento — commit `6aed2b9` (2026-10-26)
- [x] Scaffolding monorepo + fondamenta DB + API submit end-to-end — commit `4b6dc77` (2026-10-26)
