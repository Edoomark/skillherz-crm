# CONTESTO — skillherz-crm (piattaforma moduli e invii)

> Per chi lavora sul codice (persone o agenti AI): leggere tutto prima di scrivere codice.
> Ultimo aggiornamento: 26/10/2026. Documento completo di progetto: https://claude.ai/artifact/FeGVzovXTtf9AQewQzpd5e

## 1. Cos'è

Piattaforma **interna** di Edoomark per definire moduli di raccolta dati, riceverne gli invii dalle landing e dai siti dei clienti, e consultarli da una console. Sostituisce gli script Google Apps Script che oggi scrivono su Google Sheet.

- Gli sviluppatori dei siti (anche terzi o AI) **non hanno account né accesso al database**. Ricevono un "kit di integrazione" per mail e inviano dati a un'API con una chiave pubblica in sola scrittura.
- Edoomark (sviluppo, marketing) crea progetti e moduli da una console con interfaccia guidata.

## 2. Regole non negoziabili

1. **Separazione dal gestionale.** Il CRM condivide il database Supabase del gestionale SkillHerz solo perché esiste già. Nessuna integrazione, nessuna chiave esterna, nessun accesso incrociato. Un'integrazione futura è un capitolo separato.
2. **Tutto nello schema `crm`.** Non creare né modificare nulla in `public` o in altri schemi. Funzioni, tabelle, ruoli e policy del CRM stanno in `crm`.
3. **Mai `service_role` nel codice del CRM.** L'API usa un ruolo Postgres dedicato con permessi solo sullo schema `crm`.
4. **Schema `crm` non esposto** alle API automatiche di Supabase (oggi sono esposti solo `public` e `graphql_public`: non cambiarlo).
5. **Il kit non contiene segreti.** La chiave pubblica può solo inviare dati, mai leggerli. Una chiave segreta per backend non entra mai nel kit.
6. **Minori di 14 anni:** nessun consenso registrato all'apertura di un link, solo al clic; dati nascosti agli operatori finché il genitore non conferma; token monouso; cancellazione dopo 30 giorni senza risposta.
7. **Ogni invio cita la versione del consenso** mostrata all'utente; senza, l'API lo rifiuta.
8. **Una versione pubblicata di un modulo è immutabile.** Ogni modifica crea una nuova versione.
9. **Niente modifiche manuali dal pannello Supabase.** Solo migrazioni versionate nel repo.
10. **Non decidere da soli** i punti della sezione 9: proporre e chiedere.

## 3. Architettura

```
siti e landing --(chiave pubblica, POST)--> API pubblica (Cloudflare Worker, Hono)
team Edoomark --(login Google)-----------> console interna (React SPA)
                                                    |
                          ruolo Postgres dedicato (solo schema crm)
                                                    v
                          Supabase Postgres (schema crm | public = gestionale, non toccare)
```

Flusso di lavoro: crea sito (progetto) → crea moduli → pubblica (approvatore per moduli con minori) → genera kit → mail allo sviluppatore → test con chiave sandbox → live → archiviazione a fine vita (chiavi revocate, conservazione applicata).

Stati del sito: `bozza`, `in_sviluppo`, `test_ricevuto`, `live`, `archiviato`.

## 4. Stack

| Livello | Scelta |
|---|---|
| Console | React + Vite (SPA), TypeScript, Tailwind + shadcn/ui, TanStack Table/Query |
| Form e validazione | React Hook Form + Zod (stessi schemi per console, API, builder) |
| API pubblica | Hono su Cloudflare Workers (deploy da GitHub) |
| Database | Supabase Postgres 17, regione eu-central-1, schema `crm` |
| SDK per i siti | TypeScript senza framework, minimale |
| Repo | Monorepo: console, schemi condivisi, SDK, progetti Apps Script (con `clasp`) |

Nota: il gestionale usa JavaScript puro senza build per scelta esplicita. Il CRM è un'app nuova e può avere un build; non proporre di cambiare il gestionale.

## 5. Modello dati (schema `crm`)

Convenzioni identiche al gestionale: nomi in italiano `snake_case`, chiavi `uuid` (`gen_random_uuid()`), `creato_il/creato_da`, `aggiornato_il/aggiornato_da` valorizzati da trigger (mai dal client), vincoli `CHECK` al posto di enum, cancellazione logica `eliminato_il` dove serve. Ogni invio risale a sito e cliente (export e cancellazione per cliente).

| Tabella | Contenuto |
|---|---|
| `clienti` | chi commissiona il sito; ruolo privacy di Edoomark (titolare/responsabile); riferimento accordo |
| `contatti` | persone con ruolo (referente cliente, sviluppatore, supporto, responsabile interno) |
| `siti` | il progetto: scopo, stato, domini test/produzione, hosting, repository, GTM, link policy, conservazione |
| `siti_contatti` | ruolo di un contatto in un sito |
| `moduli` | un modulo di raccolta dentro un sito |
| `moduli_versioni` | definizione immutabile: campi, regole, testi di consenso con id di versione |
| `chiavi` | chiave pubblica sola scrittura per modulo e ambiente (test/live), domini ammessi, stato, revoca |
| `invii` | colonne tipizzate (email, nome, consensi, UTM, stato) + JSON dei campi + versione modulo + flag prova |
| `consensi_minori` | token monouso, scadenza 30 giorni, esito, cancellazione automatica |
| `kit_inviati` | a chi e quando è stato mandato il kit, di quale versione |
| `promemoria` | regole per modulo: giorni dalla data evento, testi, fino a 3 solleciti, copia interna |
| `membri` | utenti console con ruolo: sviluppo, marketing, approvatore |
| `eventi` | audit: chi ha pubblicato/revocato cosa |

**Una sola tabella `invii` per tutti i moduli**, non una per modulo. La tabella dei siti si chiama `siti`, non `progetti`: nel gestionale esiste già `public.progetti`. Qualificare sempre i nomi con lo schema (`crm.siti`).

## 6. Contratto attuale delle landing (da migrare)

Repo `Edoomark/skillherz-landing` (Cloudflare Worker con asset statici, `landingpage.skillherz.com`, deploy su push a `main`). Quattro landing: `/imprese`, `/orientamento`, `/studenti`, `/talentmatching`, più `/studenti/consenso`. In ogni pagina c'è lo stesso blocco JS di invio, con **un solo endpoint Apps Script** `https://script.google.com/macros/s/AKfycbym7qTKVoAFjf6PZ38kZm0zhERBM_L9GYnBl1MWKEq_E77llbb2uXzuylr_Oh173ErK/exec`.

Invio: `POST` con `Content-Type: text/plain;charset=utf-8` (evita il preflight CORS) e corpo JSON:

- campi del form per `name` (`nome`, `cognome`, `email`, ecc.) + `sito_web` (honeypot, deve restare vuoto);
- `consenso_privacy` e `consenso_marketing` come `'si'`/`'no'`;
- `maggiore14` (`'si'`/`'no'`) dove esiste, `emailGenitore` per i minori;
- `campagna` (da `data-campagna` del form), `pagina`, `utm_source`, `utm_medium`, `utm_campaign`, `secondi` (tempo di compilazione).

Risposta attesa: `{ok: true, titolo, messaggio}` oppure `{ok: false, error}`. Consenso del genitore: `POST {azione: 'consenso', token, scelta}` dalla pagina `/studenti/consenso`.

Campi per landing: `imprese` e `talentmatching` (nome, cognome, azienda, ruolo, email, telefono, dipendenti); `orientamento` (nome, cognome, email, classe, città); `studenti` (nome, cognome, email, città, interesse, età, email genitore).

Tracking: GTM `GTM-5T6C2MVS` caricato solo dopo il consenso cookie. Gli eventi di conversione devono continuare ad arrivare al `dataLayer`.

## 7. Cosa c'è oggi (Apps Script, fuori da qualsiasi repo)

| Progetto | Ruolo |
|---|---|
| Contatti campagne | endpoint pubblico: riceve i form, valida, antispam, scrive su Sheet, manda la conferma, gestisce il consenso dei minori |
| Gestionale contatti landing | web app interna (account `@edoomark.com`): elenco, filtri, stato (Nuovo, Contattato, Archiviato), note |
| Delta Navigator + Gestionale | questionario pubblico e report PDF su Drive; progetto satellite, **fuori dal primo giro** |

Lo Sheet "Contatti campagne" ha le schede `Campagne` (configurazione per campagna) e `Contatti` (una riga per invio, campi specifici in JSON nella colonna `Altri dati`). Il codice dell'endpoint pubblico non è ancora in questo contesto: **chiederlo prima di riscrivere la logica di validazione e di consenso**.

## 8. Convivenza con il gestionale (stesso progetto Supabase)

- Progetto `gpjojdkxunfouypijfki`, Postgres 17, eu-central-1. **Piano Free**: secondo la pagina prezzi di Supabase niente backup automatici, niente ripristino a un momento preciso, pausa dopo una settimana di inattività. Il documento del gestionale dice che i backup sono inclusi: da verificare nel pannello. Con lead reali e dati di minorenni serve il piano Pro e un ripristino provato.
- Solo produzione, nessuno staging. Sviluppare in locale (`supabase start`); porte locali 545xx già usate dal gestionale.
- Migrazioni del gestionale: 99 file in `supabase/migrations/`, cronologia unica gestita dal CLI. Regola loro: i satelliti fanno PR sul loro repo. **Il CRM non deve far comparire sue migrazioni nella cronologia del CLI.** Proposta: strumento di migrazione proprio con tabella di storico dentro `crm` (da provare in locale).
- Auth: utenti in `auth.users`, ruoli in `public.profili` (6 valori in un `CHECK`). Non toccare `profili` né le impostazioni di Auth (SMTP Resend, template, URL di ritorno). Per il login della console si propone Cloudflare Access (Google `@edoomark.com`) con ruoli in `crm.membri`.
- Il gestionale ha viste `*_pubblico` con `security_definer` accettate di proposito per nascondere il codice fiscale: non "correggerle".
- Convenzioni da seguire: vedi sezione 5.

## 9. Decisioni aperte (non decidere da soli)

| Decisione | Raccomandazione |
|---|---|
| Piano Supabase | Pro prima di ricevere lead reali |
| Stesso progetto o separato | Stesso, con schema `crm`, se Pro e migrazioni separate; separato se il contratto chiede backup indipendenti per cliente |
| Migrazioni del CRM | Repo proprio, storico dentro `crm` |
| Login della console | Cloudflare Access |
| Ruolo privacy sui siti dei clienti (titolare o responsabile) | Da chiarire per contratto prima del primo sito cliente |
| Stack e refactor del gestionale (software house Serplay) | CRM indipendente ora |
| Policy privacy | Pagina stabile sul dominio, oggi è un file Drive |

Mancano ancora: il TRD del refactor del gestionale, il codice di "Contatti campagne", la struttura delle schede `Campagne` e `Contatti`, i dettagli dei due siti dei clienti.

## 10. Fasi

1. **Prerequisiti**: piano Pro e ripristino provato; decisioni su migrazioni e login; PR `feat/visite`; accesso di Paolo a `skillherz-landing`; cancellare il worker legacy `skillherz-studenti` dopo il 27/10 (controllare prima che i link di consenso inviati siano scaduti).
2. **Repo `skillherz-crm`** con i quattro progetti Apps Script, i test già scritti (43 + 17 + 16 controlli), `clasp`, documentazione.
3. **Fondamenta**: schema `crm`, ruolo dedicato, API `/v1/submit`, chiavi test e live, definizione del modulo esposta in sola lettura.
4. **Pilota**: landing `orientamento` (senza minori) con doppia scrittura su database e Sheet; si procede solo se coincidono.
5. **Moduli con minori**: `studenti` e `visite`, consenso del genitore, promemoria.
6. **Console e kit**: progetti, builder guidato, kit via mail, approvazione.
7. **Siti dei clienti** e satelliti (Delta Navigator).
8. **Collegamento al gestionale**: capitolo separato; principio: nessun invio pubblico diventa anagrafica senza approvazione umana.

## 11. Come lavorare qui

- Flusso git: ramo → PR → revisione → `main`. Mai push diretto su `main`.
- Nessun dato personale reale in locale o nei test: mai dump di produzione.
- Ogni modifica a schema o policy: nuova migrazione + collaudo con ruoli diversi in locale, non solo rilettura.
- Prima di scrivere codice nuovo, controllare questo file e, se tocca i punti della sezione 9, fermarsi e chiedere.
