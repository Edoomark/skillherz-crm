# Snippet landing — invio al CRM in parallelo all'Apps Script

Riferimento operativo. Blocco JS da incollare accanto al codice esistente delle landing per far partire la "seconda fetch" verso il nuovo CRM. L'utente continua a vedere la risposta del vecchio Apps Script (vedi `convivenza-landing.md`): il CRM gira in ombra.

## Dove va

Dentro il blocco `submit` del form, **subito prima** della `fetch` esistente verso `script.google.com`. Nessun refactor: aggiungere, non riscrivere.

## Snippet

Zero dipendenze, funziona a copia-incolla. Sostituire `pub_test_...` con la chiave del kit e `https://api.crm.edoomark.com/v1/submit` con l'endpoint reale (in sviluppo: `http://localhost:8787/v1/submit`).

```html
<script>
  // Invio in parallelo al CRM — fire-and-forget, non blocca l'utente.
  // Vedi docs/riferimento/convivenza-landing.md.
  (function () {
    window.inviaAlCRM = function (dati) {
      try {
        fetch("https://api.crm.edoomark.com/v1/submit", {
          method: "POST",
          headers: {
            "Content-Type": "text/plain;charset=utf-8",
            "X-CRM-Key": "pub_test_1e18dfee262b56e1cbfd86b3e3b56489",
          },
          body: JSON.stringify(dati),
          keepalive: true,
          credentials: "omit",
          mode: "cors",
        })
          .then(function (r) { return r.json().catch(function () { return null; }); })
          .then(function (j) {
            if (!j || j.ok !== true) console.warn("[crm] risposta inattesa", j);
          })
          .catch(function (e) { console.warn("[crm] rete non disponibile", e); });
      } catch (e) {
        console.warn("[crm] errore invio", e);
      }
    };
  })();
</script>
```

Poi, nel gestore del submit del form:

```js
// Payload: stessi campi che gia' invii all'Apps Script, piu' consenso_versione.
var dati = Object.assign({}, datiForm, {
  consenso_versione: "v1-orient-20261026", // ID della versione mostrata all'utente
});
window.inviaAlCRM(dati);     // <-- aggiunta: parte prima, non attende
// fetch esistente verso script.google.com qui, invariata.
```

## Mapping per landing

Ogni landing ha un modulo CRM dedicato, con la sua chiave e la sua `consenso_versione`. Il payload JSON e' lo stesso contratto (`SchemaPayloadInvio`): i campi noti vanno in colonne tipizzate, il resto in `dati_specifici jsonb`.

Dati del dev stack (output di `pnpm seed:dev`):

| Landing | Chiave `pub_test_...` | `consenso_versione` | Campi del form |
|---|---|---|---|
| `/orientamento` | `pub_test_1e18dfee262b56e1cbfd86b3e3b56489` | `v1-orient-20261026` | nome, cognome, email, classe, citta |
| `/imprese` | `pub_test_d41d8cd98f00b204e9800998ecf8427e` | `v1-imprese-20261026` | nome, cognome, azienda, ruolo, email, telefono, dipendenti |
| `/talentmatching` | `pub_test_098f6bcd4621d373cade4e832627b4f6` | `v1-talentmatching-20261026` | nome, cognome, azienda, ruolo, email, telefono, dipendenti |

In produzione i valori arrivano nel kit del cliente: sostituire chiave e versione, non cambiare il resto.

### /orientamento

```js
window.inviaAlCRM({
  consenso_versione: "v1-orient-20261026",
  nome: form.nome.value,
  cognome: form.cognome.value,
  email: form.email.value,
  classe: form.classe.value,        // → dati_specifici.classe
  citta: form.citta.value,          // → dati_specifici.citta
  consenso_privacy: form.consenso_privacy.checked ? "si" : "no",
  consenso_marketing: form.consenso_marketing.checked ? "si" : "no",
  sito_web: form.sito_web.value,    // honeypot (deve essere vuoto)
  campagna: form.dataset.campagna,
  pagina: location.pathname,
  utm_source: utm.source, utm_medium: utm.medium, utm_campaign: utm.campaign,
  secondi: Math.round((Date.now() - inizioForm) / 1000),
});
```

### /imprese e /talentmatching

Stesso mapping tra le due, cambiano chiave e `consenso_versione`.

```js
window.inviaAlCRM({
  consenso_versione: "v1-imprese-20261026",  // o "v1-talentmatching-20261026"
  nome: form.nome.value,
  cognome: form.cognome.value,
  azienda: form.azienda.value,      // → dati_specifici.azienda
  ruolo: form.ruolo.value,          // → dati_specifici.ruolo
  email: form.email.value,
  telefono: form.telefono.value,
  dipendenti: form.dipendenti.value, // → dati_specifici.dipendenti
  consenso_privacy: form.consenso_privacy.checked ? "si" : "no",
  consenso_marketing: form.consenso_marketing.checked ? "si" : "no",
  sito_web: form.sito_web.value,
  campagna: form.dataset.campagna,
  pagina: location.pathname,
  utm_source: utm.source, utm_medium: utm.medium, utm_campaign: utm.campaign,
  secondi: Math.round((Date.now() - inizioForm) / 1000),
});
```

Nota: la chiave nello snippet della sezione precedente (`pub_test_1e18dfee...`) va cambiata per /imprese e /talentmatching nelle rispettive pagine. In produzione le chiavi sono `pub_live_...` e vivono una per landing nel file HTML corrispondente.

## Campo `consenso_versione`

**Obbligatorio.** Identifica il testo di consenso privacy mostrato all'utente nel momento esatto dell'invio. Senza, l'API risponde `400 "versione del consenso non valida"`.

Il valore e' quello pubblicato nel modulo (`crm.moduli_versioni.consenso_privacy_versione`). Per le landing di sviluppo: `v1-orient-20261026`. In produzione il kit del cliente include la stringa esatta.

## Honeypot

Il campo nascosto `sito_web` deve essere incluso vuoto nel payload. L'API segna lo stato `spam` se il bot lo compila, ma risponde `ok` per non dare segnali — l'utente reale non lo vede mai.

```html
<input type="text" name="sito_web" value="" tabindex="-1" autocomplete="off"
       style="position:absolute;left:-9999px" aria-hidden="true" />
```

## Antispam `secondi`

Opzionale ma raccomandato: tempo in secondi tra render del form e click su "Invia". Sotto 3 secondi la riga viene marcata `spam`. Il blocco esistente delle landing lo calcola gia' — passarlo come `secondi`.

## Variante con SDK (quando le landing adotteranno un bundler)

Oggi le landing sono HTML puro: lo snippet sopra basta. Quando migreremo a Vite / Astro / simile, usare `@skillherz-crm/sdk`:

```ts
import { inviaForm } from "@skillherz-crm/sdk";

const r = await inviaForm(dati, {
  endpoint: "https://api.crm.edoomark.com/v1/submit",
  chiave: "pub_live_...",
  timeoutMs: 5000,
});
if (!r.ok) console.warn("[crm]", r.error);
```

Stesso comportamento del blocco inline, solo tipizzato e con timeout esplicito.

## Checklist di collaudo

- [ ] La vecchia fetch verso Apps Script continua a girare e la risposta a schermo e' invariata.
- [ ] Network tab mostra la seconda POST verso `/v1/submit` con header `X-CRM-Key` e `Content-Type: text/plain;charset=utf-8`.
- [ ] Nessuna richiesta `OPTIONS` di preflight (il `text/plain` lo evita).
- [ ] Riga comparsa in `crm.invii` con `stato = 'nuovo'` (Studio locale: http://127.0.0.1:54533).
- [ ] Honeypot compilato → riga con `stato = 'spam'`.
- [ ] `consenso_versione` sbagliato → risposta `400`, nessuna riga.
