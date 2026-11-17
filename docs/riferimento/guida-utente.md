# Guida utente — skillherz-CRM

Questa è la guida operativa per chi usa il CRM Skillherz da dentro Edoomark. Spiega **cos'è**, **chi fa cosa**, e **come fare** le operazioni più frequenti. Non serve conoscere il codice.

Per i dettagli tecnici: `CONTESTO-CRM.md` (architettura), `docs/riferimento/schema-crm.md` (dati), `docs/riferimento/deploy-prod.md` (deploy).

---

## 1. Cos'è il CRM

Una piattaforma interna di Edoomark per **raccogliere i contatti che arrivano dai form sui siti** (landing Skillherz e siti di clienti terzi) e **gestirli** dalla console.

Sostituisce gli Apps Script storici che scrivono su Google Sheet.

**Cosa fa:**
- Riceve invii dei form via API pubblica (chiavi `pub_live_...` / `pub_test_...`).
- Li salva in un database Postgres condiviso con il gestionale (schema `crm`, separato dal gestionale).
- Mostra una console a Edoomark per leggerli, filtrarli, cambiare stato, scaricare dati.
- Gestisce il flusso minori (consenso del genitore con token UUID monouso, cancellazione a 30 giorni).

**Cosa NON fa (per scelta, oggi):**
- Non manda email agli utenti (lo fa già l'Apps Script durante la convivenza).
- Non gestisce cookie banner (restano su Iubenda).
- Non gestisce segmentazioni marketing avanzate (RLS/filtri live).

**Gli URL di produzione:**
| | URL |
|---|---|
| API Worker (invii + console API) | https://skillherz-crm.sviluppo-4bd.workers.dev |
| Console UI | https://skillherz-crm.pages.dev |
| Database | Supabase, progetto `gpjojdkxunfouypijfki`, schema `crm` |

---

## 2. Chi fa cosa

Tre categorie di persone interagiscono con il CRM:

| Chi | Dove | Cosa fa |
|---|---|---|
| **Team Edoomark** (sviluppo, marketing, approvatore) | Console web | Configura clienti, siti, moduli; monitora e qualifica i contatti; genera i kit di integrazione |
| **Sviluppatori dei siti** (Edoomark o clienti terzi, umani o AI) | Codice del sito | Ricevono un kit PDF, lo incollano nel codebase, aggiungono una `fetch` al CRM |
| **Utenti finali** (chi compila i form) | Landing / siti clienti | Compilano il form come sempre; dietro le quinte il loro invio arriva anche al CRM |

Gli **sviluppatori dei siti NON hanno account** e non toccano il database. Ricevono solo un PDF con endpoint + chiave pubblica + prompt pronto per Claude.

---

## 3. Architettura in 30 secondi

```
┌──────────────────────┐         ┌─────────────────────────────┐
│ Siti / landing       │         │ Console Edoomark            │
│ (orientamento,       │         │ skillherz-crm.pages.dev     │
│  imprese, Uniacque…) │         │ (React SPA)                 │
└──────────┬───────────┘         └──────────────┬──────────────┘
           │ POST /v1/submit                    │ GET/PATCH /v1/*
           │ X-CRM-Key: pub_live_…              │ Bearer <jwt Supabase>
           ▼                                    ▼
      ┌──────────────────────────────────────────┐
      │ API Worker (Cloudflare, Hono)            │
      │ skillherz-crm.sviluppo-4bd.workers.dev   │
      └──────────────┬───────────────────────────┘
                     │ ruolo Postgres `crm_api`
                     ▼
      ┌──────────────────────────────────────────┐
      │ Supabase Postgres (schema `crm`)         │
      └──────────────────────────────────────────┘
```

- **Chiave pubblica** = codice che vive nell'HTML/JS del sito. Solo scrittura. Non è un segreto.
- **Autenticazione console** = Supabase Auth (stesso account del gestionale) + whitelist in `crm.membri`.

---

## 4. Cose che si possono fare

Ordinato per flusso tipico: parti dal cliente, scendi fino all'invio del form.

### 4.1 Aggiungere un cliente nuovo

Un "cliente" è chi commissiona un sito (Edoomark stessa per le landing Skillherz, Uniacque per `uniacque-scuole.pages.dev`, ecc).

1. Console → tab **Clienti**.
2. Click **"+ nuovo cliente"**.
3. Compila:
   - **Nome:** es. `Uniacque`.
   - **Ruolo privacy:** `titolare` se Edoomark possiede i dati raccolti, `responsabile` se li raccoglie per conto del cliente (default per clienti terzi).
   - **Riferimento accordo** (opzionale): numero DPA/contratto.
   - **Note** (opzionale).
4. Click **"Crea cliente"**.

Il cliente ora appare in lista con contatore siti collegati (0 all'inizio).

### 4.2 Aggiungere un sito nuovo

Un "sito" = un dominio che ospita form. Un cliente può avere N siti.

1. Console → tab **Moduli** → **"+ nuovo sito"**.
2. **Cliente:** scegli dal dropdown. Se non c'è: click **"+ crea un nuovo cliente"** inline, compila nome + ruolo privacy, salva, e il nuovo cliente viene auto-selezionato.
3. **Nome sito:** es. `landingpage.skillherz.com` o `uniacque-scuole.pages.dev`.
4. **Scopo** (opzionale): una riga sul perché esiste.
5. **Dominio test** (opzionale): es. `localhost` o il preview deploy.
6. **Dominio live:** quello di produzione.
7. Click **"Crea sito"**.

### 4.3 Creare un modulo (form)

Un "modulo" = un form specifico dentro un sito. Esempi: `orientamento`, `contatti-uniacque`.

1. Console → tab **Moduli** → entra nel sito → **"+ nuovo modulo"**.
2. Nome: slug breve, minuscolo, no spazi (es. `contatti`).
3. Descrizione (opzionale): a cosa serve quel form.

Il modulo nasce in stato `bozza`, senza versioni.

### 4.4 Creare una versione del modulo

La versione definisce **quali campi** il form accetta e **quale testo di consenso** mostra all'utente. Una volta pubblicata è **immutabile**: cambi dei campi o del consenso richiedono una nuova versione (numero successivo).

1. Entra nel modulo → sezione **Versioni** → **"+ nuova versione"**.
2. **Campi:** aggiungi riga per riga (nome tecnico del campo, tipo `text`/`email`/`number`, flag obbligatorio).
   - Campi standard riconosciuti automaticamente dall'API: `nome`, `cognome`, `email`, `telefono`, consensi, UTM, campagna, pagina.
   - Campi custom (es. `classe`, `istituto`, `messaggio`) finiscono in `dati_specifici` (colonna JSON).
3. **Testo consenso privacy:** quello che l'utente vedrà vicino alla checkbox.
4. **ID versione consenso:** stringa univoca immutabile (es. `v1-contatti-20261117`). Ogni invio cita questo valore, così sappiamo *quale* testo ha accettato l'utente in quel momento. Pattern suggerito: `v<numero>-<slug-modulo>-YYYYMMDD`.
5. **Attiva flusso minori** (checkbox): solo se il form chiede l'età e deve gestire il consenso del genitore per minori di 14 anni. Richiede un `approvatore` per pubblicare.
6. Click **"Crea versione"**. Nasce in `bozza`.

### 4.5 Pubblicare una versione

Finché è bozza, nessun invio può usarla. Pubblicarla la rende **attiva** per quel modulo.

1. Nella sezione Versioni, click **"pubblica"** sulla riga della versione.
2. La versione diventa attiva, il modulo passa in stato `pubblicato`.
3. Se la versione aveva `flusso minori` attivo e **non hai il ruolo `approvatore`**, la pubblicazione fallisce con 403: chiama qualcuno che ce l'ha.

Nota: **una sola versione per modulo è attiva** in un dato momento. Pubblicando una v2 la v1 smette di esserlo (ma resta immutabile e tracciata per gli invii storici).

### 4.6 Generare chiavi (test / live)

Senza chiave il modulo non riceve nulla. Due ambienti:

- **`pub_test_...`**: invii hanno `prova = true`. Non visibili ai filtri di default della lista contatti. Perfetto per convivenza iniziale o test.
- **`pub_live_...`**: invii hanno `prova = false`. Finiscono nella lista "normale", operatori li lavorano.

1. Nella sezione **Chiavi** del modulo, click **"+ chiave test"** o **"+ chiave live"**.
2. La chiave viene mostrata **una sola volta** nella UI al momento della creazione. Copiala subito.
3. Puoi aggiungere `domini_ammessi` (lista di origin whitelist) se vuoi rifiutare invii da altri domini. Vuoto = accetta da qualsiasi origin.

Revoca chiave: nella lista chiavi, click "revoca". Fatta una chiave non può più essere riattivata, ne crei una nuova.

### 4.7 Generare il kit di integrazione (PDF)

Il "kit" è il pacchetto che dai a chi deve integrare il CRM nel sito. Contiene endpoint, chiave, campi, snippet pronto, e **un prompt auto-contenuto per Claude** o altro AI assistant.

1. Nel modulo, sezione **Kit integrazione** → **"↓ scarica kit PDF"**.
2. Scegli quale chiave includere nel PDF (test o live).
3. Click **"Scarica PDF"**. Il browser ti salva un file tipo `kit-<modulo>-<ambiente>-YYYY-MM-DD.pdf`.

**Cosa trovi dentro:**
- Tabella configurazione (endpoint, chiave, consenso_versione, flusso minori sì/no).
- Elenco campi specifici del modulo.
- Esempio cURL per testare l'endpoint da terminale.
- Snippet JS pronto per form HTML puri.
- **Prompt per AI assistant**: lo sviluppatore lo incolla nel suo Claude/Copilot/Cursor e l'AI integra il CRM nel codice del sito senza aver bisogno di leggere docs nostre.

**Attenzione:** il PDF contiene la chiave pubblica. Non è un segreto (vive comunque nel codice del sito), ma evita di postarla in canali pubblici "a caso". Mandala allo sviluppatore con un canale adeguato.

### 4.8 Monitorare gli invii in arrivo

1. Console → tab **Contatti**. Lista di tutti gli invii non `prova`.
2. Per ogni riga: data, email, nome, stato, modulo di provenienza.
3. Click su una riga → scheda dettaglio:
   - Dati tipizzati (nome, cognome, email, telefono, consensi).
   - Dati specifici (JSON dei campi custom).
   - UTM / campagna / pagina / tempo di compilazione.
   - **Timeline eventi** (chi ha cambiato stato, chi ha scritto una nota).
   - Se è un minore in attesa: metadati del consenso (scadenza, esito).
4. Dalla scheda puoi cambiare **stato** e aggiungere **note**.

Stati possibili di un invio:
- `nuovo` → appena arrivato, da lavorare.
- `contattato` → l'operatore l'ha preso in carico.
- `archiviato` → gestito, non serve più.
- `spam` → honeypot compilato o tempo < 3s, non è un essere umano.
- `in_attesa_consenso` → minore, aspettiamo il clic del genitore.
- `consenso_rifiutato` → il genitore ha detto no.

### 4.9 Gestire i membri della console

Chi può entrare nella console? Solo chi ha una riga in `crm.membri` con stato `attivo`.

1. Console → tab **Membri**.
2. Vedi lista con email, nome, ruoli, stato.
3. Per aggiungere qualcuno: **"+ nuovo membro"**:
   - Email (dell'account Supabase Auth che useranno).
   - Nome.
   - Ruoli: uno o più fra `sviluppo`, `marketing`, `approvatore`.
   - Stato: `attivo`.
4. Il membro viene salvato con `user_id = null`. Al suo primo login via Supabase Auth, se l'email combacia, l'`user_id` viene auto-associato (onboarding automatico).

Per sospendere o cambiare ruoli: azioni inline nella tabella.

Nota: **non puoi auto-sospenderti** (la UI blocca l'azione sulla tua riga).

### 4.10 Gestire le policy privacy

Il CRM serve la policy privacy versionata per i siti che la vogliono prendere via API pubblica.

1. Console → tab **Policy**.
2. Vedi versioni di `privacy` e `termini`.
3. Per pubblicare una nuova versione:
   - Click **"+ nuova versione"** nella policy voluta.
   - Scrivi il testo (markdown).
   - Note modifiche (cosa cambia rispetto alla precedente).
   - Pubblica o salva come bozza.
4. La versione attiva è esposta su `GET /v1/policy/:nome` (endpoint pubblico, cacheable).

Immutabilità: come per le versioni di modulo, una volta pubblicata non si modifica.

---

## 5. Flusso minori (se il tuo modulo lo usa)

Si attiva quando una versione ha il flag `richiede_maggiore_14`. Il form chiede l'età; se l'utente dichiara meno di 14 anni, il payload deve includere `maggiore14: 'no'` e `emailGenitore`.

**Cosa succede dietro:**
1. L'API riceve l'invio, lo salva con `stato = 'in_attesa_consenso'` e `pii_riservate = true` (email/nome/telefono mascherati agli operatori nella lista).
2. L'API crea una riga in `crm.consensi_minori` con un token UUID monouso e scadenza 30 giorni.
3. In produzione (fase 5 roadmap, non ancora attiva) viene mandata una mail al genitore con un link `landingpage.skillherz.com/studenti/consenso?token=…`.
4. Il genitore apre la pagina → click **"Autorizzo"** → l'API registra la conferma.
5. L'invio passa a `stato = 'nuovo'`, le PII si de-mascherano.

**Policy critiche** (CONTESTO sez. 2 punto 6, REGOLE #12):
- La `POST /v1/consenso/:token` parte **solo al clic umano**, mai all'apertura della pagina (gli antispam di posta aprono i link in automatico).
- Token monouso, scadenza 30 giorni, cancellazione dati automatica dopo scadenza senza risposta.

Dettagli operativi: `docs/riferimento/flusso-minori.md`.

---

## 6. Casi studio

### Caso A — Landing Skillherz in convivenza con Apps Script

**Contesto:** le 4 landing Skillherz (`/orientamento`, `/imprese`, `/talentmatching`, `/studenti`) già inviano i form a un Apps Script che scrive su Google Sheet. Vogliamo sostituirlo con il CRM, senza rischiare di perdere invii durante la transizione.

**Strategia:** *convivenza shadow* — la landing fa **due** POST: una verso l'Apps Script (invariata, decide la UX), una verso il CRM (fire-and-forget, in ombra). Validiamo per 2 settimane la parità dei dati, poi spegniamo il vecchio.

**Passi applicati a `/orientamento` il 2026-11-17:**
1. Console → creo modulo `Prova` nel sito seedato `landingpage.skillherz.com` (sostituito poi dal modulo definitivo in produzione).
2. Versione v1 con i 5 campi (`nome`, `cognome`, `email`, `classe`, `citta`) + testo consenso + `consenso_versione` → pubblicata.
3. Chiave `pub_test_...` generata.
4. Nel repo `Edoomark/skillherz-landing`, branch `feat/crm-orientamento`, 29 righe aggiunte in `orientamento/index.html`:
   - Dentro il submit handler, **prima** della `fetch` esistente verso l'Apps Script, aggiunta una seconda `fetch` con `keepalive: true`, `Content-Type: text/plain;charset=utf-8`, `X-CRM-Key: pub_test_…`.
5. PR #1 → merge su main → deploy Worker landing (manuale via `npx wrangler deploy` perché la Git Integration non si è innescata — da investigare).
6. Primo invio reale shadow: compilato il form, risposta "Grazie!" vista dall'utente (venuta dall'Apps Script), riga registrata in `crm.invii` con `prova = true`, `versione_consenso = v1-orientamento-20261117`, tutti i campi corretti.

**Prossimi passi su questa landing:** confronto settimanale Sheet vs `crm.invii` → quando sono allineati, generiamo una `pub_live_...` + swap + spegnimento Apps Script.

Riferimento: `docs/riferimento/convivenza-landing.md` + `docs/riferimento/snippet-landing.md`.

### Caso B — Sito cliente terzo (Uniacque) con kit PDF

**Contesto:** Uniacque ha un sito `uniacque-scuole.pages.dev` con un form "Contattaci" che hanno sviluppato loro. Vogliamo che gli invii arrivino nel CRM Skillherz. Edoomark non ha accesso al loro codice e non deve passarsi email/credenziali.

**Strategia:** generare un **PDF kit** dalla console, includere un **prompt auto-contenuto** che lo sviluppatore del sito incolla nel suo AI assistant (Claude/Copilot/Cursor). L'AI integra il CRM nel loro codebase senza aver bisogno di parlare con noi.

**Passi applicati il 2026-11-17:**
1. Console → tab **Clienti** → **"+ nuovo cliente"** → Nome `Uniacque`, ruolo privacy `responsabile` → creato.
2. Tab **Moduli** → **"+ nuovo sito"** → cliente Uniacque, nome `https://educational.uniacque.bg.it/`, dominio live.
3. Nel sito: **"+ nuovo modulo"** → `Modulo Uniacque`.
4. Versione con campi del form Uniacque (`nome e cognome`, `email`, `Istituto Scolastico`, `Messaggio`) + consenso + `consenso_versione: v1-modulouniacque` → pubblicata.
5. Chiave `pub_test_...` generata.
6. Sezione **Kit integrazione** → **"↓ scarica kit PDF"** → scelgo la chiave test → scarico il file.
7. Mando il PDF allo sviluppatore del sito Uniacque (o lo uso noi come se fossimo lui).
8. Lo sviluppatore incolla il prompt dentro Claude (o altro AI).
9. Claude legge: endpoint, chiave, campi, regole di convivenza, procedura. Individua il submit handler del form nel codebase Uniacque, aggiunge la fetch CRM in parallelo. Mostra il diff.
10. Primo invio reale dopo l'integrazione → arriva in `crm.invii` con `prova = true`.

**Perché funziona:** il prompt del PDF è stato scritto come briefing completo (configurazione, regole, campi, procedura), così l'AI non deve inferire nulla. Non serve documentazione CRM aperta accanto, non serve un contatto con noi: il PDF è il pacchetto completo.

**Validato:** l'utente ha confermato che l'integrazione del sito Uniacque ha funzionato al primo colpo.

---

## 7. Risoluzione problemi comuni

### "Non vedo invii nella lista Contatti"

- **Sono `prova = true`?** I filtri di default nascondono gli invii di test. Verifica la chiave usata nel form (deve essere `pub_live_`, non `pub_test_`). Se stai facendo shadow convivenza è normale.
- **Sono di oggi?** Controlla il filtro data.
- **Verifica via SQL** (solo dev/sviluppo): query diretta su `crm.invii`.

### "L'invio dal sito fallisce con 400 'versione del consenso non valida'"

Il payload manda un `consenso_versione` diverso da quello della versione attualmente pubblicata. Succede tipicamente quando:
- Hai pubblicato una v2 del modulo ma il sito manda ancora l'ID della v1.
- C'è un typo nella stringa.

Soluzione: aggiorna il valore nel codice del sito (o lascia convivenza con la v1 attiva finché non deployi il sito nuovo).

### "L'invio fallisce con 401 'chiave mancante' o 403 'chiave non valida'"

- Chiave scritta male nel codice del sito.
- Chiave revocata dalla console.
- `domini_ammessi` è settato e l'origin del sito non è in whitelist.

### "Non riesco a entrare in console (Accesso non autorizzato)"

La tua email è in `auth.users` di Supabase (hai fatto login) ma **non** in `crm.membri`.

- Chiedi a chi ha ruolo `sviluppo` di aggiungerti: tab Membri → + nuovo membro → tua email + ruoli.
- Al tuo prossimo login l'onboarding auto-associa l'`user_id`.

### "Workers Builds non ricompila al push su main"

Problema noto con il repo `skillherz-landing` (vedi `STATO.md` → Blocchi attivi). Workaround: deploy manuale con `npx wrangler deploy` dal repo. Da investigare quando riapriremo il tema.

### "PDF kit ha testo troncato/illeggibile"

Il generatore è stato riscritto il 2026-11-17 proprio per questo. Se ti capita ancora: rigeneralo da una build recente (hard reload della console). Se persiste, aprire issue.

---

## 8. Dove trovare cos'altro

- **Decisioni architetturali prese e perché:** `docs/DECISIONI.md`.
- **Stato corrente del progetto:** `docs/STATO.md` (snapshot 30 secondi).
- **Prossimi task:** `docs/TODO.md`.
- **Dubbi aperti da risolvere con il team:** `docs/DOMANDE-APERTE.md`.
- **Come sono fatte le tabelle:** `docs/riferimento/schema-crm.md`.
- **Flusso minori end-to-end:** `docs/riferimento/flusso-minori.md`.
- **Playbook deploy produzione:** `docs/riferimento/deploy-prod.md`.
- **Snippet code copia-incolla per landing:** `docs/riferimento/snippet-landing.md`.
- **Regole non negoziabili del progetto:** `CONTESTO-CRM.md` sez. 2 e `docs/REGOLE.md`.
