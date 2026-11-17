import { jsPDF } from "jspdf";

export type DatiKit = {
  modulo_nome: string;
  sito_nome: string;
  cliente_nome: string;
  endpoint: string;
  chiave: string;
  ambiente: "test" | "live";
  consenso_versione: string;
  campi_specifici: { nome: string; tipo: string; obbligatorio: boolean }[];
  richiede_maggiore_14: boolean;
};

const MARGIN = 15;
const PAGE_W = 210;
const PAGE_H = 297;
const MAX_W = PAGE_W - MARGIN * 2;

type Scrittore = {
  doc: jsPDF;
  y: number;
};

function nuovoScrittore(doc: jsPDF): Scrittore {
  return { doc, y: MARGIN };
}

function spazio(s: Scrittore, mm: number): void {
  s.y += mm;
  if (s.y > PAGE_H - MARGIN) {
    s.doc.addPage();
    s.y = MARGIN;
  }
}

function h1(s: Scrittore, testo: string): void {
  s.doc.setFont("helvetica", "bold");
  s.doc.setFontSize(18);
  s.doc.setTextColor(15, 23, 42);
  s.doc.text(testo, MARGIN, s.y);
  spazio(s, 9);
}

function h2(s: Scrittore, testo: string): void {
  if (s.y > PAGE_H - MARGIN - 20) {
    s.doc.addPage();
    s.y = MARGIN;
  }
  s.doc.setFont("helvetica", "bold");
  s.doc.setFontSize(12);
  s.doc.setTextColor(15, 23, 42);
  s.doc.text(testo, MARGIN, s.y);
  spazio(s, 2);
  s.doc.setDrawColor(203, 213, 225);
  s.doc.setLineWidth(0.3);
  s.doc.line(MARGIN, s.y, PAGE_W - MARGIN, s.y);
  spazio(s, 5);
}

function paragrafo(
  s: Scrittore,
  testo: string,
  opts: { mono?: boolean; muted?: boolean } = {},
): void {
  const fontName = opts.mono ? "courier" : "helvetica";
  s.doc.setFont(fontName, "normal");
  s.doc.setFontSize(10);
  s.doc.setTextColor(opts.muted ? 100 : 30, opts.muted ? 116 : 41, opts.muted ? 139 : 59);
  const righe = s.doc.splitTextToSize(testo, MAX_W) as string[];
  for (const riga of righe) {
    if (s.y > PAGE_H - MARGIN) {
      s.doc.addPage();
      s.y = MARGIN;
    }
    s.doc.text(riga, MARGIN, s.y);
    s.y += opts.mono ? 4.5 : 5;
  }
  s.y += 2;
}

function tabella(s: Scrittore, righe: Array<[string, string]>): void {
  const labelW = 42;
  s.doc.setFontSize(10);
  for (const [label, val] of righe) {
    if (s.y > PAGE_H - MARGIN) {
      s.doc.addPage();
      s.y = MARGIN;
    }
    s.doc.setFont("helvetica", "bold");
    s.doc.setTextColor(71, 85, 105);
    s.doc.text(label, MARGIN, s.y);
    s.doc.setFont("courier", "normal");
    s.doc.setTextColor(15, 23, 42);
    const vRighe = s.doc.splitTextToSize(val, MAX_W - labelW) as string[];
    s.doc.text(vRighe[0] ?? "", MARGIN + labelW, s.y);
    s.y += 5;
    for (let i = 1; i < vRighe.length; i++) {
      s.doc.text(vRighe[i]!, MARGIN + labelW, s.y);
      s.y += 5;
    }
  }
  s.y += 2;
}

function blocco(s: Scrittore, codice: string): void {
  s.doc.setFillColor(248, 250, 252);
  s.doc.setDrawColor(203, 213, 225);
  s.doc.setLineWidth(0.2);
  const righe = codice.split("\n");
  const lineHeight = 4;
  const padding = 3;
  const alt = righe.length * lineHeight + padding * 2;
  if (s.y + alt > PAGE_H - MARGIN) {
    s.doc.addPage();
    s.y = MARGIN;
  }
  s.doc.rect(MARGIN, s.y, MAX_W, alt, "FD");
  s.doc.setFont("courier", "normal");
  s.doc.setFontSize(8);
  s.doc.setTextColor(30, 41, 59);
  let yRiga = s.y + padding + lineHeight - 1;
  for (const riga of righe) {
    if (yRiga > PAGE_H - MARGIN) {
      s.doc.addPage();
      s.y = MARGIN;
      yRiga = MARGIN + padding + lineHeight - 1;
      s.doc.rect(MARGIN, MARGIN, MAX_W, PAGE_H - MARGIN * 2, "S");
    }
    s.doc.text(riga, MARGIN + padding, yRiga);
    yRiga += lineHeight;
  }
  s.y += alt + 4;
}

function snippetJS(d: DatiKit): string {
  return [
    "<script>",
    "(function () {",
    "  var form = document.querySelector('form[data-campagna]'); // adatta il selettore",
    "  if (!form) return;",
    "  var apertura = Date.now();",
    "",
    "  form.addEventListener('submit', function () {",
    "    // Non chiamiamo preventDefault: il backend esistente gestisce la UX.",
    "    var dati = {};",
    "    new FormData(form).forEach(function (v, k) { dati[k] = String(v); });",
    "    var spunta = function (n) {",
    "      var el = form.querySelector('[name=\"' + n + '\"]');",
    "      return el ? (el.checked ? 'si' : 'no') : '';",
    "    };",
    "    dati.consenso_privacy = spunta('consenso_privacy');",
    "    dati.consenso_marketing = spunta('consenso_marketing');",
    "    dati.consenso_versione = " + JSON.stringify(d.consenso_versione) + ";",
    "    dati.campagna = form.getAttribute('data-campagna') || " +
      JSON.stringify(d.modulo_nome) +
      ";",
    "    dati.pagina = location.pathname;",
    "    try {",
    "      var q = new URLSearchParams(location.search);",
    "      dati.utm_source = q.get('utm_source') || '';",
    "      dati.utm_medium = q.get('utm_medium') || '';",
    "      dati.utm_campaign = q.get('utm_campaign') || '';",
    "    } catch (e) {}",
    "    dati.secondi = Math.round((Date.now() - apertura) / 1000);",
    d.richiede_maggiore_14
      ? "    // Flusso minori: maggiore14 e emailGenitore vanno aggiunti qui."
      : "",
    "",
    "    try {",
    "      fetch(" + JSON.stringify(d.endpoint) + ", {",
    "        method: 'POST',",
    "        headers: {",
    "          'Content-Type': 'text/plain;charset=utf-8',",
    "          'X-CRM-Key': " + JSON.stringify(d.chiave),
    "        },",
    "        body: JSON.stringify(dati),",
    "        keepalive: true,",
    "        credentials: 'omit',",
    "        mode: 'cors'",
    "      })",
    "        .then(function (r) { return r.json().catch(function () { return null; }); })",
    "        .then(function (j) {",
    "          if (!j || j.ok !== true) console.warn('[crm] risposta inattesa', j);",
    "        })",
    "        .catch(function (e) { console.warn('[crm] rete non disponibile', e); });",
    "    } catch (e) {",
    "      console.warn('[crm] errore invio', e);",
    "    }",
    "  });",
    "})();",
    "</script>",
  ].join("\n");
}

function promptClaude(d: DatiKit): string {
  const campiElenco = d.campi_specifici
    .map(
      (c) =>
        `  - ${c.nome} (${c.tipo}${c.obbligatorio ? ", obbligatorio" : ""})`,
    )
    .join("\n");
  return `Sei uno sviluppatore che deve integrare il CRM Skillherz in un sito/landing esistente.

OBIETTIVO
Aggiungere l'invio dei form al CRM Skillherz **in parallelo** all'invio esistente del sito, in modalita' "convivenza": fire-and-forget, non blocca l'utente. L'eventuale risposta del CRM non viene mostrata a schermo; eventuali errori restano solo in console.warn.

CONFIGURAZIONE DI QUESTO MODULO
- Cliente: ${d.cliente_nome}
- Sito: ${d.sito_nome}
- Modulo: ${d.modulo_nome}
- Endpoint: ${d.endpoint}
- Chiave pubblica (sola scrittura, non e' un segreto): ${d.chiave}
- Ambiente: ${d.ambiente}${d.ambiente === "test" ? " — gli invii avranno prova=true, non visibili agli operatori reali" : ""}
- consenso_versione: ${d.consenso_versione}
${d.richiede_maggiore_14 ? "- Modulo con FLUSSO MINORI: payload deve includere maggiore14 ('si'/'no') e, se minore, emailGenitore. Senza, l'API risponde 400." : ""}

CAMPI ATTESI NEL PAYLOAD
Colonne tipizzate riconosciute dall'API:
  - consenso_versione (obbligatorio, uguale a quello sopra)
  - consenso_privacy ('si' / 'no', obbligatorio)
  - consenso_marketing ('si' / 'no', facoltativo)
  - nome, cognome, email, telefono
  - sito_web (honeypot, DEVE essere stringa vuota)
  - campagna, pagina, utm_source, utm_medium, utm_campaign
  - secondi (int, tempo compilazione form)
${d.richiede_maggiore_14 ? "  - maggiore14 ('si' / 'no'), emailGenitore (string se minore)\n" : ""}
Campi specifici di questo modulo (finiscono in dati_specifici jsonb):
${campiElenco || "  (nessun campo specifico)"}

REGOLE OPERATIVE
1. NON toccare l'invio esistente del sito (Apps Script, API custom, SDK, ecc.). Aggiungi una SECONDA fetch, la prima resta identica.
2. Content-Type: text/plain;charset=utf-8 — evita il CORS preflight.
3. Header X-CRM-Key con la chiave data sopra.
4. keepalive: true — la pagina potrebbe navigare via dopo il "Grazie!".
5. Errori di rete o risposte != 200: solo console.warn, nessun impatto UX.
6. Mai prevendefault o bloccare l'event submit originale.

PROCEDURA
1. Individua nel codice il submit handler del form (o lo sfruttamento onSubmit, o il file dove si fa fetch verso il backend attuale).
2. Aggiungi la fetch verso il CRM PRIMA della fetch esistente — se e' React/Vue/Svelte dentro il relativo handler; se e' HTML puro dentro il listener 'submit'.
3. Mappa i campi del form specifico ai nomi standard sopra. I campi senza match standard finiscono comunque in dati_specifici lato DB.
4. Mostra all'utente un diff pulito prima di applicare.
5. Dopo l'apply chiedigli di testare un invio reale e verificare in Network tab che: la POST verso ${new URL(d.endpoint).host} parta con header X-CRM-Key e Content-Type text/plain, e risponda 200 {ok:true}. La risposta originale verso il backend esistente deve essere invariata.

RIFERIMENTO VANILLA JS
Il PDF allegato contiene uno snippet pronto per form HTML puri. Se il sito usa un framework (React, Vue, Svelte, Next, ecc.), adatta la stessa logica al contesto, mantenendo le stesse regole.
`;
}

export function generaKitPdf(d: DatiKit): void {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const s = nuovoScrittore(doc);

  h1(s, "Kit integrazione CRM");
  paragrafo(
    s,
    `${d.cliente_nome} • ${d.sito_nome} • modulo "${d.modulo_nome}"`,
    { muted: true },
  );
  paragrafo(
    s,
    `Generato il ${new Date().toLocaleString("it-IT")}`,
    { muted: true },
  );

  h2(s, "Configurazione");
  tabella(s, [
    ["Endpoint", d.endpoint],
    ["Chiave", d.chiave],
    ["Ambiente", d.ambiente + (d.ambiente === "test" ? " (prova=true)" : "")],
    ["consenso_versione", d.consenso_versione],
    [
      "Flusso minori",
      d.richiede_maggiore_14 ? "si (maggiore14 + emailGenitore)" : "no",
    ],
  ]);

  h2(s, "Campi specifici del modulo");
  if (d.campi_specifici.length === 0) {
    paragrafo(s, "Nessun campo specifico. Solo campi standard.", {
      muted: true,
    });
  } else {
    tabella(
      s,
      d.campi_specifici.map(
        (c) =>
          [
            c.nome,
            `${c.tipo}${c.obbligatorio ? " · obbligatorio" : ""}`,
          ] as [string, string],
      ),
    );
  }

  h2(s, "Headers HTTP (cURL di prova)");
  blocco(
    s,
    [
      `curl -X POST '${d.endpoint}' \\`,
      `  -H 'Content-Type: text/plain;charset=utf-8' \\`,
      `  -H 'X-CRM-Key: ${d.chiave}' \\`,
      `  -d '{"consenso_versione":"${d.consenso_versione}","consenso_privacy":"si","nome":"Mario","cognome":"Rossi","email":"test@example.com","sito_web":"","secondi":10}'`,
    ].join("\n"),
  );

  h2(s, "Snippet pronto (HTML puro)");
  blocco(s, snippetJS(d));

  h2(s, "Prompt per Claude / AI assistant");
  paragrafo(
    s,
    "Copia e incolla il blocco sotto nell'AI assistant che integrera' il CRM nel codice del sito. E' auto-contenuto: non richiede di aprire altri documenti.",
    { muted: true },
  );
  blocco(s, promptClaude(d));

  const nomeFile =
    `kit-${d.modulo_nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${d.ambiente}-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(nomeFile);
}
