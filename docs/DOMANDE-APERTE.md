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

### D1. Strumento di migrazione proprio del CRM
**Blocca:** Fase 3 (deploy produzione).
**Contesto:** il progetto Supabase di produzione (`gpjojdkxunfouypijfki`) e' lo stesso del gestionale, che ha gia' 99 migrazioni registrate in `supabase_migrations.schema_migrations`. Se usiamo il CLI standard Supabase per il CRM, al primo `db push` collidiamo con il gestionale.
**Opzioni:**
- (a) Tool custom (anche minimale: uno script Node che tiene lo storico in `crm.schema_migrations` e applica solo i file in `supabase/migrations/*_crm_*.sql`)
- (b) Progetto Supabase separato per il CRM (abbandonando la convivenza nello stesso progetto)
- (c) Atlas / Sqitch / altro strumento gia' esistente
**Risposta:**

### D2. Dominio del Worker in produzione
**Blocca:** Fase 3.
**Contesto:** il Worker ha bisogno di una rotta pubblica. Esempi: `crm.skillherz.com`, `api.crm.edoomark.com`, altro.
**Risposta:**

### D3. Login console
**Blocca:** Fase 6.
**Contesto:** la console serve agli operatori Edoomark (dominio `@edoomark.com`). Il CONTESTO propone Cloudflare Access. Alternative: Supabase Auth (ma rischia di contaminare l'Auth del gestionale), Workers OAuth con Google.
**Risposta:**

### D4. Ruolo privacy Edoomark per i siti dei clienti
**Blocca:** Fase 8 (siti clienti).
**Contesto:** per le landing di Edoomark stessa (fase 2-4) assumiamo "titolare" (gia' decisione implicita, scritta nei dati seed del dev stack locale). Per i siti dei clienti: cambia col contratto. Serve chiarimento legale prima di accendere il primo cliente.
**Risposta:**

### D5. Policy privacy
**Blocca:** Fase 3 (deploy pubblico).
**Contesto:** oggi la policy e' un file Drive. Per andare in produzione serve una pagina stabile su un dominio Edoomark/Skillherz, versionata.
**Risposta:**

## Operative

### D6. Ripristino DB di produzione: provato?
**Blocca:** Fase 3.
**Contesto:** con lead reali e dati di minori serve il piano Pro (ok, lo abbiamo) e un ripristino provato almeno una volta. Senza, se qualcosa va male non sappiamo che il backup funziona davvero.
**Risposta:**

### D7. GitHub Actions disponibili per deploy automatico?
**Blocca:** Fase 3 (deploy del Worker).
**Contesto:** il piano prevede merge su main → deploy automatico. Serve configurare secrets Cloudflare in GitHub.
**Risposta:**

### D8. Password `crm_api` di produzione: dove la generiamo?
**Blocca:** Fase 3.
**Contesto:** in locale e' `crm_api_locale` (banale). In produzione serve una password forte (es. 48 byte random base64), impostata da Dashboard Supabase (`alter role crm_api with password '...'`) e configurata nel Worker con `wrangler secret put DATABASE_URL`.
**Risposta:**

---

## Risposte chiuse (archivio)

(nessuna ancora — spostare qui le domande chiuse per cronistoria)
