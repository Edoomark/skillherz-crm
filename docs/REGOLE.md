# Regole operative

Vincoli che valgono per ogni sessione di lavoro sul CRM. Le prime sono non negoziabili: una loro violazione va dichiarata esplicitamente in chat e giustificata.

Riferimento maestro: `CONTESTO-CRM.md`. Questo file lo integra con il *come si lavora*, non con *cos'e' il progetto*.

## 1. Aggiornare i file di stato dopo ogni commit

Regola numero uno, richiesta esplicita del team. Dopo ogni `git commit`, prima di passare al task successivo:

- aggiornare `docs/STATO.md` → sezione "ultimo commit", "in corso", eventuali nuovi blocchi
- aggiornare `docs/TODO.md` → spuntare i task completati, aggiungere eventuali follow-up emersi
- se e' stata presa una decisione nuova: aggiungere riga in `docs/DECISIONI.md`
- se e' emerso un dubbio da chiedere all'utente: aggiungere in `docs/DOMANDE-APERTE.md`

Perche': io (Claude) non ricordo tra sessioni. Senza questi file vivi ogni turno riparte da zero e sprechiamo tempo a ricostruire il contesto.

Formato dell'aggiornamento: puo' andare nel commit tecnico stesso (se la modifica a `STATO.md` e' breve e coerente), oppure in un commit immediatamente successivo `chore(stato): avanzamento post-<sha>`. Importante che accada *subito dopo*, non "piu' tardi".

## 2. Lavorare su rami, mai push diretto su `main`

Nome rami: `tipo/descrizione-breve`. Esempi: `feat/sdk-inviaform`, `fix/zod-honeypot`, `docs/avvio-locale`, `chore/pnpm-lock`.

Merge su `main` solo via PR (quando ci sara' un repo remoto) o fast-forward esplicito da locale, mai sovrascritture.

## 3. Conventional commits in italiano

Formato: `tipo(scope): descrizione breve`. Lo scope e' opzionale ma raccomandato.

Esempi:
- `feat(api): nuovo endpoint /v1/consenso`
- `fix(sdk): keepalive mancante in fetch`
- `docs: regole di scrittura PR`
- `chore(deps): pnpm-lock aggiornato`
- `chore(stato): avanzamento post-4b6dc77`

Lingua: italiano. Soggetto in minuscolo, senza punto finale. Corpo (se serve) a 72 colonne.

## 4. Verifica segreti prima di ogni commit

```
git diff --cached | grep -E "(AKfyc|AIza|ya29\.|-----BEGIN|api[_-]?key|secret|token|password)" -i
```

Falsi positivi possibili (parola "token" in commenti sui minori, URL Apps Script gia' pubblico, menzione di `password` nelle istruzioni). Leggere ogni match e decidere. Se qualcosa e' davvero un segreto: toglierlo, revocarlo, aggiungerlo a `.gitignore`.

## 5. Mai `service_role` nel codice CRM

L'API usa `crm_api` o un altro ruolo con permessi solo sullo schema `crm`. Il `service_role` di Supabase e' riservato ad amministrazione del progetto Supabase stesso: userlo nel CRM annullerebbe l'isolamento rispetto al gestionale.

Riferimento: CONTESTO-CRM.md sez. 2 punto 3.

## 6. Mai modifiche manuali al DB di produzione

Solo migrazioni versionate dentro `supabase/migrations/`. Niente SQL spot dal pannello Supabase, niente modifiche di struttura dall'editor web. Un cambio di schema non versionato = schema che diverge in silenzio dall'ambiente locale.

Riferimento: CONTESTO-CRM.md sez. 2 punto 9.

## 7. Niente deploy in produzione finche' la sez. 9 non e' chiusa

Lo "strumento di migrazione proprio del CRM" e' una decisione aperta (CONTESTO sez. 9). Finche' non e' chiusa, nessuna applicazione di migrazioni al progetto Supabase di produzione — nemmeno "una volta sola per iniziare". Dev stack locale: libero.

Idem per il dominio del Worker e il login console. L'elenco aggiornato dei blocchi e' in `DOMANDE-APERTE.md`.

## 8. Non decidere da soli i punti CONTESTO sez. 9

Quando un task tocca uno dei punti elencati in `DOMANDE-APERTE.md`: fermarsi, aggiungere/aggiornare la riga della domanda, chiedere all'utente. Mai scegliere di default per "non interrompere il flusso".

Riferimento: CONTESTO-CRM.md sez. 2 regola 10.

## 9. Il kit per le landing non contiene segreti

La chiave `pub_live_*` e' sola scrittura (validata dallo schema DB) e vive in chiaro nel codice landing. Le password del ruolo DB e i secret di produzione (chiavi Resend, Supavisor, GitHub Actions) vivono in:

- Dashboard Supabase (database password)
- `wrangler secret put` (secret del Worker)
- Repository Secrets di GitHub (CI/CD, quando ci sara')

Mai dentro il repo. Mai dentro commit.

## 10. Dev stack locale separato dal gestionale

- Porte CRM: `54530-54537` (configurate in `supabase/config.toml`)
- Porte gestionale: `54520-54527`

I due `supabase start` possono convivere accesi contemporaneamente. Mai cambiare le porte senza aggiornare `README.md`, `STATO.md` e il doc `riferimento/avvio-locale.md`.

## 11. Niente dati reali in locale o test

Mai scaricare dump da produzione nel dev stack locale. Mai usare email vere (`@gmail.com`, `@edoomark.com`) nei test automatici o nei seed. Mai IP veri.

Per il collaudo: `test@example.com`, `127.0.0.1`, `Mario Rossi`, dati finti verificabili a vista.

## 12. Minori < 14: policy immutabile

- Consenso del genitore registrato **solo al clic** sul pulsante della pagina di consenso. Mai all'apertura del link (i programmi di posta aprono i link per controllarli).
- Dati di contatto nascosti agli operatori finche' il genitore non conferma (campi `riservati` lato API, non solo lato UI).
- Token monouso formato UUID (36 caratteri), scadenza 30 giorni.
- Cancellazione del contatto dopo 30 giorni senza risposta del genitore (soft delete + nullify PII).

Riferimento: CONTESTO-CRM.md sez. 2 punto 6.

## 13. Risposta API in formato compatibile Apps Script

Durante la convivenza con il backend Apps Script, l'API nuova risponde nello stesso formato:

- Successo: `{ok: true, titolo: string, messaggio: string}`
- Errore: `{ok: false, error: string}`
- Spam/honeypot: come successo (per non dare segnali al bot), ma salvato con stato `spam`

Questo vale finche' l'ultima landing non ha smesso di chiamare l'Apps Script. Dopo si potra' arricchire il payload di risposta.
