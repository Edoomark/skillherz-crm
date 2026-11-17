# Decisioni — skillherz-CRM

Log append-only. Mai modificare righe precedenti. Se una decisione cambia: nuova riga con riferimento alla precedente.

Formato:
```
## YYYY-MM-DD · Titolo breve
Testo della decisione. Perche' e' stata presa.
```

---

## 2026-10-26 · Strada (b): costruiamo il sostituto, non cloniamo gli Apps Script
Non portiamo i tre progetti Apps Script dentro il repo CRM. Costruiamo il sostituto da zero (schema `crm`, API Hono, SDK). In prima fase il vecchio Apps Script e il nuovo CRM girano in parallelo sulle landing (doppia fetch), poi si spegne il vecchio una landing alla volta.
Perche': gli Apps Script sono il passato, non il futuro. Strutturarli dentro il CRM come se dovessero crescere non ha senso. Il "sistema scalabile" di cui ha bisogno Edoomark e' il CRM stesso, non un contenitore degli Apps Script esistenti.

## 2026-10-26 · Monorepo pnpm 9 + workspaces
Scelto `pnpm 9` + `pnpm-workspace.yaml`. Alternativa `npm workspaces` scartata per praticita' e velocita'. La console futura (`apps/console`), l'SDK e gli schemi condivisi vivranno negli stessi workspace.

## 2026-10-26 · Dev stack separato dal gestionale, porte 5453x
Due `supabase start` paralleli: uno per il gestionale (porte 5452x), uno per il CRM (porte 5453x). Postgres distinti in locale. In produzione lo schema `crm` convive con `public` del gestionale nello stesso progetto Supabase Pro.
Perche': prudenza richiesta dal team ("senza rischiare di fare cazzate"). In locale impossibile toccare il gestionale per sbaglio.

## 2026-10-26 · Driver DB nel Worker: pooler Supavisor di Supabase (gratis)
Il Worker Cloudflare parla al Postgres tramite il pooler Supavisor incluso nel piano Pro Supabase gia' attivo. Driver `postgres` (Porsager) via `nodejs_compat`.
Alternativa Cloudflare Hyperdrive scartata: a pagamento ($5/mese per Workers Paid), non necessaria per i volumi delle landing. In futuro se la latenza da' fastidio si passa a Hyperdrive senza riscrivere codice.
`supabase-js` escluso: userebbe le API automatiche di Supabase, che vedono `public` ma non `crm` (CONTESTO sez. 2 regola 4).

## 2026-10-26 · Modulo = landing (non campagna)
Nel CRM un `crm.moduli` corrisponde a una landing (es. `orientamento`). La "campagna" (quello che oggi arriva come `data-campagna` dal form, es. "Anatomia del talento") e' un attributo del singolo invio: `crm.invii.campagna text`, non una tabella separata.
Perche': semplicita', e corrisponde al modello Sheet attuale (una colonna "Campagna" per riga di invio). Alternativa "una landing puo' avere N moduli" rinviata a quando servira'.

## 2026-10-26 · Chiave pubblica formato `pub_live_...` / `pub_test_...`
32 caratteri base62 random dopo il prefisso. Validato dal DB con CHECK regex `^pub_(live|test)_[A-Za-z0-9]{32}$`.
Perche': prefisso leggibile (chi vede il valore capisce l'ambiente), validazione a livello DB impedisce chiavi malformate anche se l'API fa errori.

## 2026-10-26 · D1 chiusa: strumento di migrazione = tool custom nel repo
`scripts/migrate.ts`: ~50 righe Node con driver `postgres`. Tiene storico in `crm.schema_migrations` (tabella sua, invisibile al CLI standard). Comandi: `up`, `status`, `mark <filename>`. Forward-only (nessun rollback automatico, coerente con REGOLE #6). Nessuna collisione con `supabase_migrations.schema_migrations` del gestionale: due tabelle in schemi separati.
Perche': opzioni (b) progetto separato e (c) Atlas/Sqitch scartate: la prima rompe la convivenza voluta nel CONTESTO sez. 9 (uno stesso progetto Pro per entrambi), la seconda aggiunge una dipendenza esterna per un problema banale.

## 2026-10-26 · D2 chiusa: deploy su `*.workers.dev` finche' non c'e' dominio custom
Il Worker CRM in produzione gira su `skillherz-crm-api.<account>.workers.dev` (URL automatico Cloudflare, gratis, HTTPS). Nel codice landing lo mettiamo come placeholder; cambiera' a `api.crm.edoomark.com` (o altro dominio custom) in futuro, con un singolo find&replace.
Perche': non blocca davvero il deploy. Il PIANO originale era prudente. Mini-debito accettabile.

## 2026-10-26 · D3 chiusa: Supabase Auth condiviso + `crm.membri` come filtro
La console CRM usa Supabase Auth (gia' presente per il gestionale). L'autorizzazione a entrare nella console passa per una tabella `crm.membri` con `user_id` dell'utente auth: se la riga esiste → entra, altrimenti no. Il gestionale fa lo stesso con la sua tabella operatori. `auth.users` e' condiviso, le liste di autorizzazione sono separate per app.
Perche': evita di avere due pool auth (uno gestionale, uno CRM) che sarebbero una sofferenza operativa. Non viola CONTESTO sez. 2 (niente FK cross-schema verso `public`, niente query cross-schema): l'uso di `auth.users` e' comune a tutte le app Supabase, non una contaminazione del gestionale.

## 2026-10-26 · D4 proposta: ruolo privacy = `titolare` per Edoomark, `responsabile` default per clienti
Per i siti di Edoomark stessa: `titolare` (gia' nel seed). Per i siti dei clienti (Fase 8): default `responsabile del trattamento` — il cliente e' titolare dei dati del suo sito, Edoomark eroga il servizio. Si potra' derogare caso-per-caso nel contratto, il DB accetta entrambi.
Decisione finale rinviata al primo cliente onboardato: in quel momento si consulta la parte legale e si conferma o deroga.

## 2026-10-26 · D5 opzione A: policy privacy nel CRM, cookie restano su Iubenda
Le pagine di privacy policy (testo versionato) le gestisce il CRM: nuova tabella `crm.policy_versioni` (quando serve) + endpoint pubblico per servirle. Non implementato ora, serve quando apriamo il flusso di versioning dei consensi.
I cookie banner e consenso cookie restano su Iubenda: sono un dominio separato (consenso cookie != consenso privacy del form), non vale la pena riscriverli.

## 2026-10-26 · D7 chiusa: Workers Git Integration, no GitHub Actions
Deploy automatico via Cloudflare Workers Git Integration: push su `main` → Cloudflare builda e deploya. Niente `.github/workflows` da gestire.
Caveat accettato: la build Cloudflare **non applica migrazioni DB**. Flusso: migrazione a mano con `pnpm migrate:up` prima/dopo il deploy del Worker. Per il MVP e' sufficiente; se un giorno le migrazioni diventeranno frequenti, aggiungeremo un workflow dedicato.

## 2026-10-26 · Flusso minori: `conferma` lascia l'invio in `in_attesa_consenso`
Quando il genitore clicca "Autorizzo", `crm.consensi_minori.esito` diventa `accettato` ma `crm.invii.stato` **resta** `in_attesa_consenso`. Il passaggio a `nuovo` (= operatore puo' trattarlo) e' un passo applicativo separato che de-maschera le PII riservate.
Perche': la de-mascheratura richiede logica non-DB (il consenso c'e' ma la console deve esplicitamente "sbloccare" le PII prima che l'operatore le veda — CONTESTO sez. 2 punto 6 "dati nascosti agli operatori finche' il genitore non conferma" sottintende che anche dopo la conferma c'e' uno step di rendere visibili i dati). Alternativa "il trigger imposta direttamente `nuovo`" scartata: avrebbe nascosto il passo di de-mask e introdotto race con la console.

## 2026-10-26 · Honeypot/antispam disattiva il flusso minori
Se un invio al modulo `studenti` arriva con honeypot (`sito_web` non vuoto) o `secondi < 3`, lo stato diventa `spam` **e saltiamo** la validazione minori (nessun errore 400 per `maggiore14` mancante, nessun token generato, `maggiore_14 = null` nel DB).
Perche': lo spam e' un bot, non un minore reale. Marcare `maggiore_14 = false` sullo spam rompe il trigger `coerenza_stato_minori` (incompatibile con `stato='spam'`) e genera consensi fantasma. Alternativa "rilassare il trigger per ammettere spam con maggiore_14=false" scartata: avrebbe diluito un vincolo di integrita' con un caso-eccezione.

## 2026-10-26 · Autenticazione: header `X-CRM-Key`, non body
La landing manda la chiave nell'header, non nel body JSON.
Perche': piu' pulito (non inquina il payload), piu' facile da rotare, piu' leggibile nei log. La landing cambia comunque in fase di convivenza, nessun vincolo di compatibilita' con il vecchio Apps Script (che usava body).

## 2026-10-26 · Workflow allineato al gestionale
Zero CI, zero linter, zero test obbligatori. Conventional commits in italiano. `DECISIONI.md` append-only e `STATO.md` snapshot. Due deviazioni ragionate rispetto al gestionale:
1. Vitest minimale *solo* dove un bug e' silenzioso (validazione Zod, antispam, consenso minori).
2. Script di collaudo stile `collaudo-rls.mjs` del gestionale, per verificare che `crm_api` non legga `public` e che gli invii senza consenso siano rifiutati dal DB.

## 2026-10-26 · Risposta API compatibile con Apps Script attuale
Formato `{ok, titolo, messaggio}` o `{ok:false, error}`. In fase di convivenza la landing continua a leggere il formato Apps Script. Per spam/honeypot: rispondiamo `{ok: true}` finto per non dare segnali al bot, mentre l'invio viene salvato con stato `spam`.

## 2026-10-26 · Vincoli al DB oltre che in API
`crm.invii`:
- `check (consenso_privacy = true)`
- `check ((maggiore_14 is distinct from false) or (email_genitore is not null))`
- trigger `coerenza_stato_minori`: minore puo' essere solo `in_attesa_consenso` o `consenso_rifiutato`
- trigger `set_prova_da_chiave`: `prova` derivato da `chiavi.ambiente`, non dall'applicazione

`crm.moduli_versioni`:
- trigger `vieta_modifica_versioni`: UPDATE/DELETE respinti, versione pubblicata immutabile

Perche': il DB deve tenere anche se l'API ha un bug. Chi legge il payload non puo' aggirare le regole del dominio.

## 2026-10-26 · Governance: 6 file in `docs/` + materiale di riferimento
`REGOLE.md` (operative), `PIANO.md` (fasi), `STATO.md` (snapshot), `TODO.md` (prossime azioni), `DECISIONI.md` (questo file), `DOMANDE-APERTE.md` (sez. 9 e dubbi).

## 2026-11-17 · Auth console via JWKS asimmetrica (aggiorna D3)
Supabase ha migrato il nostro progetto ai **JWT Signing Keys asimmetrici** (ECC P-256 corrente, HS256 legacy "previous"). Il Worker ora valida i JWT via `jose.jwtVerify` + `createRemoteJWKSet(<SUPABASE_URL>/auth/v1/.well-known/jwks.json)`, con issuer `https://<ref>.supabase.co/auth/v1` e audience `authenticated`. Cache JWKS per isolate (`jose` gestisce refresh automatico). Env `SUPABASE_JWT_SECRET` rimossa, sostituita da `SUPABASE_URL`.
Perche': i nuovi access token emessi da Supabase Auth sono firmati ES256, non piu' HS256 condiviso. Allineare al modello corrente di Supabase evita di dover "forzare" il progetto indietro su HS256 (deprecato) e e' robusto a rotazioni future della signing key.
Caveat: in locale Supabase CLI emette ancora HS256 → il Worker locale con `wrangler dev` non valida token presi dal Supabase locale. Non blocca lo sviluppo: il flusso console autenticato si collauda in prod. Allinato `DECISIONI.md` D3 originale (login via Supabase Auth) senza cambiarne la sostanza.

## 2026-11-17 · Kit integrazione: PDF scaricabile + prompt per AI assistant
Il kit di integrazione passa dall'essere "mail inviata allo sviluppatore del sito" (stub finora, da collegare a Resend in produzione) a **PDF generato client-side (jsPDF)** con:
1. Configurazione completa (endpoint, chiave pubblica, consenso_versione, campi del modulo).
2. Snippet HTML/JS pronto per form vanilla.
3. **Prompt auto-contenuto** che lo sviluppatore del sito puo' incollare in un AI assistant (Claude, Copilot, Cursor, ecc.): l'AI riceve tutta la config + le regole di convivenza e integra il CRM nel codebase (framework qualsiasi) senza dover leggere documentazione del CRM.
Perche': validato in sessione su un sito terzo reale (`uniacque-scuole.pages.dev`). L'AI del cliente ha integrato correttamente al primo colpo. Vantaggi vs. email: niente dipendenza da provider SMTP in produzione, niente bounce/deliverability, lo sviluppatore ha un documento firmabile/archiviabile con tutti i dati tecnici. `POST /v1/moduli/:id/invia-kit` resta come endpoint legacy (non piu' esposto dalla UI) se in futuro servira' il canale email automatico.

## 2026-11-17 · Clienti gestiti da console (niente SQL Editor)
`GET/POST /v1/clienti` + tab Clienti in console + selector con creazione inline nel form "Nuovo sito". Un nuovo cliente commissionatore (es. Uniacque) ora si aggiunge senza passaggi fuori dalla UI.
Perche': CONTESTO sez. 1 ("gli sviluppatori dei siti non hanno account né accesso al database") vale anche per chi gestisce il CRM internamente — ogni passaggio via SQL Editor e' un rischio (dati malformati, grant assenti, bypass audit). L'audit degli eventi registra `cliente/creato` con il `membro_id` chi ha fatto l'operazione.

## 2026-11-17 · DATABASE_URL su pooler shared Supavisor (non dedicated)
Il Worker + il tool di migrazione usano la stringa shared Supavisor: `postgresql://<role>.<project-ref>@aws-0-<region>.pooler.supabase.com:6543/postgres`. Alternativa dedicated pooler `db.<ref>.supabase.co:6543` scartata: risponde solo IPv6, blocca `pnpm migrate:up` da macchine senza IPv6.
Perche': una stringa sola per Worker runtime e tool di migrazione da laptop, nessun add-on IPv4 da acquistare, nessuna dipendenza dalla configurazione di rete locale. Il Worker da Cloudflare funziona ugualmente (IPv4+IPv6).
Caveat: shared Supavisor richiede username `<role>.<project-ref>` (non solo `<role>`). Documentato in `docs/riferimento/deploy-prod.md` passo 1.
Regola numero uno (esplicita del team): aggiornare `STATO.md` e `TODO.md` dopo ogni commit. Senza, io (Claude) riparto da zero ogni sessione.
