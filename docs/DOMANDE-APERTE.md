# Domande aperte

> Decisioni da prendere con l'utente. Finche' una domanda e' qui, non si procede nei punti bloccati di `PIANO.md`.
> Quando una domanda viene risposta: si copia come nuova riga in `DECISIONI.md` e qui si marca "✅ chiusa il …".

Formato:
```
### Dxx. Titolo breve
**Blocca:** Fase N (motivo).
**Contesto:** cosa so, cosa ho gia' chiesto, opzioni plausibili.
**Risposta:** (vuota finche' non arriva)
```

---

## Sez. 9 CONTESTO-CRM.md

### D4. Ruolo privacy Edoomark per i siti dei clienti
**Blocca:** Fase 8 (siti clienti).
**Contesto:** per le landing di Edoomark stessa (fase 2-4) assumiamo "titolare" (gia' decisione implicita, scritta nei dati seed del dev stack locale). Per i siti dei clienti: cambia col contratto. Serve chiarimento legale prima di accendere il primo cliente.
**Proposta accettata (2026-10-26):** default `responsabile` per clienti, da confermare caso-per-caso.
**Risposta definitiva:** si decide al primo cliente onboardato (consulto legale).

## Operative

### D6. Ripristino DB di produzione: provato?
**Blocca:** Fase 3.
**Contesto:** con lead reali e dati di minori serve il piano Pro (ok, lo abbiamo) e un ripristino provato almeno una volta. Senza, se qualcosa va male non sappiamo che il backup funziona davvero.
**Azione aperta (utente):** fare il test di ripristino prima del deploy prod. Procedura: Dashboard Supabase → Database → Backups → "Restore to new project" (progetto gratis, da eliminare dopo). Tempo stimato 30 minuti.
**Risposta:**

### D8. Password `crm_api` di produzione: dove la generiamo?
**Blocca:** Fase 3.
**Contesto:** in locale e' `crm_api_locale` (banale). In produzione serve una password forte (es. 48 byte random base64), impostata da Dashboard Supabase (`alter role crm_api with password '...'`) e configurata nel Worker con `wrangler secret put DATABASE_URL`.
**Procedura concordata (2026-10-26):** la genera l'utente con `openssl rand -base64 48`, la imposta via SQL Editor sul Postgres di prod, la carica nel Worker via `wrangler secret put DATABASE_URL`. Mai in Git/Slack/email.
**Risposta:** aperta — eseguire quando si procede al deploy prod.

---

## Risposte chiuse (archivio)

### D1 ✅ chiusa il 2026-10-26 — Tool custom
Scelta opzione (a): `scripts/migrate.ts` con `crm.schema_migrations`. Vedi DECISIONI.md.

### D2 ✅ chiusa il 2026-10-26 — `*.workers.dev` temporaneo
Deploy su `skillherz-crm-api.<account>.workers.dev`, dominio custom in futuro. Vedi DECISIONI.md.

### D3 ✅ chiusa il 2026-10-26 — Supabase Auth + `crm.membri`
Auth condiviso con gestionale, autorizzazione via tabella `crm.membri`. Vedi DECISIONI.md.

### D5 ✅ chiusa il 2026-10-26 — Policy privacy nel CRM, cookie restano su Iubenda
Opzione A: `crm.policy_versioni` quando servira'; cookie banner lasciati a Iubenda. Vedi DECISIONI.md.

### D7 ✅ chiusa il 2026-10-26 — Workers Git Integration
Deploy automatico via Cloudflare, migrazioni DB a mano con `pnpm migrate:up`. Vedi DECISIONI.md.
