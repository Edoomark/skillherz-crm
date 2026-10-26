# TODO prioritario

> Lista corta e viva. Spuntati solo quando sono dentro un commit (REGOLE.md #1).
> Prima di aggiungere un task non banale, verificare che non esista gia' in `DECISIONI.md`.

## Priorita' 1 — prossimo commit

- [ ] Vitest in `packages/schemi`
  - parse di `"si" | "sì" | "no" | ""` → boolean corretto
  - `separaDatiSpecifici` taglia correttamente i campi noti e lascia il resto
- [ ] Vitest in `apps/api` (contro Supabase locale)
  - submit valido → riga in `crm.invii` con stato `nuovo`
  - submit con honeypot → stato `spam`
  - submit con versione sbagliata → 400, nessuna riga

## Priorita' 2

- [ ] Scrivere `docs/riferimento/avvio-locale.md` (procedura "da zero") — _(gia' presente: solo verificare che sia aggiornato dopo P1)_

## Priorita' 3

- [ ] Snippet pronti per `imprese/index.html` e `talentmatching/index.html` (riuso dello snippet di base, mapping campi diverso)
- [ ] Script `scripts/seed-dev.ts` per rigenerare dati di prova riproducibili (cliente, sito, moduli, chiavi) — utile per test automatici e per il "da zero"
- [ ] Prima migrazione per Fase 5: struttura `crm.consensi_minori` (anche se la Fase 5 e' lontana, lo schema lo progettiamo con calma qui finche' non blocca)

## Da chiarire con l'utente (per sbloccare Fase 3+)

Vedere `DOMANDE-APERTE.md`. Niente di urgente nella Fase 2 corrente.

## Fatto di recente (ultime 5 righe spuntate)

- [x] SDK `inviaForm` fire-and-forget + Vitest 7/7 + snippet landing — commit `9a57ed2` (2026-10-26)
- [x] Governance progetto: REGOLE, PIANO, STATO, TODO, DECISIONI, DOMANDE-APERTE + materiale di riferimento — commit `6aed2b9` (2026-10-26)
- [x] Scaffolding monorepo + fondamenta DB + API submit end-to-end — commit `4b6dc77` (2026-10-26)
- [x] Scelta direzione (b) convivenza vecchio+nuovo + schema a 6 tabelle — vedi `DECISIONI.md` (2026-10-26)
- [x] Dev stack locale separato dal gestionale (porte 5453x) — commit `5a99f1f` (2026-10-26)
