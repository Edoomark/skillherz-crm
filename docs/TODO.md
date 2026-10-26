# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — prossimo commit

- [ ] Snippet pronti per `imprese/index.html` e `talentmatching/index.html` (riuso dello snippet di base, mapping campi diverso)
- [ ] Script `scripts/seed-dev.ts` per rigenerare dati di prova riproducibili (cliente, sito, moduli, chiavi) — utile per test automatici e per il "da zero"

## Priorita' 2

- [ ] Prima migrazione per Fase 5: struttura `crm.consensi_minori` (anche se la Fase 5 e' lontana, lo schema lo progettiamo con calma qui finche' non blocca)
- [ ] Verificare che `docs/riferimento/avvio-locale.md` sia allineato con i nuovi script `test` dei package

## Da chiarire con l'utente (per sbloccare Fase 3+)

Vedere `DOMANDE-APERTE.md`. Niente di urgente nella Fase 2 corrente.

## Fatto di recente (ultime 5 righe spuntate)

- [x] Vitest schemi 14/14 + Vitest api 9/9 (integrazione contro Supabase locale) — commit `f0b33e8` (2026-10-26)
- [x] SDK `inviaForm` fire-and-forget + Vitest 7/7 + snippet landing — commit `9a57ed2` (2026-10-26)
- [x] Governance progetto: REGOLE, PIANO, STATO, TODO, DECISIONI, DOMANDE-APERTE + materiale di riferimento — commit `6aed2b9` (2026-10-26)
- [x] Scaffolding monorepo + fondamenta DB + API submit end-to-end — commit `4b6dc77` (2026-10-26)
- [x] Scelta direzione (b) convivenza vecchio+nuovo + schema a 6 tabelle — vedi `DECISIONI.md` (2026-10-26)
