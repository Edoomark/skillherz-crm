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
Regola numero uno (esplicita del team): aggiornare `STATO.md` e `TODO.md` dopo ogni commit. Senza, io (Claude) riparto da zero ogni sessione.
