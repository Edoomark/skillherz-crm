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

// Geometria pagina (mm, A4 portrait).
const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 18;
const MAX_W = PAGE_W - MARGIN * 2;

// Altezze linea (mm) ottenute empiricamente perche' siano sopra la font ascender
// e non si sovrappongano. Valori per 10pt body / 8pt code.
const LH_BODY = 4.6;
const LH_CODE = 3.4;

type Writer = { doc: jsPDF; y: number };

function nuovaPagina(w: Writer): void {
  w.doc.addPage();
  w.y = MARGIN;
}

function spazio(w: Writer, mm: number): void {
  w.y += mm;
  if (w.y > PAGE_H - MARGIN) nuovaPagina(w);
}

function assicuraSpazio(w: Writer, mm: number): void {
  if (w.y + mm > PAGE_H - MARGIN) nuovaPagina(w);
}

function setBody(w: Writer, bold = false, muted = false): void {
  w.doc.setFont("helvetica", bold ? "bold" : "normal");
  w.doc.setFontSize(10);
  if (muted) {
    w.doc.setTextColor(100, 116, 139);
  } else {
    w.doc.setTextColor(30, 41, 59);
  }
}

function setCode(w: Writer): void {
  w.doc.setFont("courier", "normal");
  w.doc.setFontSize(8);
  w.doc.setTextColor(30, 41, 59);
}

function righeWrap(w: Writer, testo: string, larghezza: number): string[] {
  return w.doc.splitTextToSize(testo, larghezza) as string[];
}

function h1(w: Writer, testo: string): void {
  w.doc.setFont("helvetica", "bold");
  w.doc.setFontSize(18);
  w.doc.setTextColor(15, 23, 42);
  const righe = righeWrap(w, testo, MAX_W);
  for (const riga of righe) {
    assicuraSpazio(w, 8);
    w.doc.text(riga, MARGIN, w.y);
    w.y += 7;
  }
  spazio(w, 2);
}

function h2(w: Writer, testo: string): void {
  spazio(w, 5);
  assicuraSpazio(w, 12);
  w.doc.setFont("helvetica", "bold");
  w.doc.setFontSize(12);
  w.doc.setTextColor(15, 23, 42);
  w.doc.text(testo, MARGIN, w.y);
  w.y += 2;
  w.doc.setDrawColor(203, 213, 225);
  w.doc.setLineWidth(0.3);
  w.doc.line(MARGIN, w.y, PAGE_W - MARGIN, w.y);
  spazio(w, 5);
}

function paragrafo(
  w: Writer,
  testo: string,
  opts: { muted?: boolean; bold?: boolean } = {},
): void {
  setBody(w, opts.bold, opts.muted);
  const righe = righeWrap(w, testo, MAX_W);
  for (const riga of righe) {
    assicuraSpazio(w, LH_BODY);
    w.doc.text(riga, MARGIN, w.y);
    w.y += LH_BODY;
  }
  w.y += 1.5;
}

function tabella(w: Writer, righe: Array<[string, string]>): void {
  const labelW = 50;
  const valW = MAX_W - labelW - 2;
  for (const [etichetta, valore] of righe) {
    const righeVal = righeWrap(
      { ...w, doc: w.doc } as Writer,
      valore,
      valW,
    );
    // calcolo il blocco per far stare la riga intera senza spezzare chiave/valore
    const altRiga = Math.max(LH_BODY, righeVal.length * LH_BODY);
    assicuraSpazio(w, altRiga);

    w.doc.setFont("helvetica", "bold");
    w.doc.setFontSize(9);
    w.doc.setTextColor(71, 85, 105);
    w.doc.text(etichetta, MARGIN, w.y);

    w.doc.setFont("courier", "normal");
    w.doc.setFontSize(9);
    w.doc.setTextColor(15, 23, 42);
    let localY = w.y;
    for (const r of righeVal) {
      w.doc.text(r, MARGIN + labelW, localY);
      localY += LH_BODY;
    }
    w.y += altRiga;
  }
  spazio(w, 2);
}

// Blocco codice: niente background, solo barra verticale grigia a sinistra +
// testo monospace rientrato. Immune ai page break (ogni riga e' indipendente).
function blocco(w: Writer, codice: string): void {
  const barX = MARGIN;
  const textX = MARGIN + 5;
  const maxCodeW = MAX_W - 5;
  setCode(w);
  const righeInput = codice.split("\n");
  spazio(w, 1);
  for (const rigaOriginale of righeInput) {
    // Per righe vuote lascio solo uno spazio verticale.
    if (rigaOriginale.trim() === "") {
      assicuraSpazio(w, LH_CODE);
      w.doc.setDrawColor(148, 163, 184);
      w.doc.setLineWidth(1);
      w.doc.line(barX, w.y - LH_CODE + 1, barX, w.y + 0.5);
      w.y += LH_CODE;
      continue;
    }
    const righeWrappate = righeWrap(w, rigaOriginale, maxCodeW);
    for (const r of righeWrappate) {
      assicuraSpazio(w, LH_CODE);
      w.doc.setDrawColor(148, 163, 184);
      w.doc.setLineWidth(1);
      w.doc.line(barX, w.y - LH_CODE + 1, barX, w.y + 0.5);
      setCode(w); // reset dopo setDrawColor
      w.doc.text(r, textX, w.y);
      w.y += LH_CODE;
    }
  }
  spazio(w, 3);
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
  ]
    .filter((r) => r !== "")
    .join("\n");
}

function promptClaude(d: DatiKit): string {
  const campiElenco = d.campi_specifici
    .map(
      (c) =>
        `- ${c.nome} (${c.tipo}${c.obbligatorio ? ", obbligatorio" : ""})`,
    )
    .join("\n");
  return `Sei uno sviluppatore che deve integrare il CRM Skillherz in un sito/landing esistente.

OBIETTIVO
Aggiungere l'invio dei form al CRM Skillherz in parallelo all'invio esistente del sito, in modalita' "convivenza": fire-and-forget, non blocca l'utente. Eventuali errori restano solo in console.warn, l'utente non se ne accorge.

CONFIGURAZIONE DI QUESTO MODULO
- Cliente: ${d.cliente_nome}
- Sito: ${d.sito_nome}
- Modulo: ${d.modulo_nome}
- Endpoint: ${d.endpoint}
- Chiave pubblica (sola scrittura, NON e' un segreto, puo' stare nel codice): ${d.chiave}
- Ambiente: ${d.ambiente}${d.ambiente === "test" ? " — gli invii avranno prova=true, non visibili agli operatori reali" : ""}
- consenso_versione: ${d.consenso_versione}
${d.richiede_maggiore_14 ? "- Modulo con FLUSSO MINORI: il payload deve includere anche maggiore14 ('si'/'no') e, se minore, emailGenitore. Senza, l'API risponde 400." : ""}
CAMPI ATTESI NEL PAYLOAD
Colonne tipizzate riconosciute dall'API:
- consenso_versione (obbligatorio, uguale a quello sopra)
- consenso_privacy ('si' oppure 'no', obbligatorio)
- consenso_marketing ('si' oppure 'no', facoltativo)
- nome, cognome, email, telefono
- sito_web (honeypot, DEVE essere stringa vuota)
- campagna, pagina, utm_source, utm_medium, utm_campaign
- secondi (int, tempo compilazione form)${d.richiede_maggiore_14 ? "\n- maggiore14 ('si' / 'no'), emailGenitore (string, solo se minore)" : ""}

Campi specifici di questo modulo (finiscono in dati_specifici jsonb):
${campiElenco || "- (nessun campo specifico, solo campi standard)"}

REGOLE OPERATIVE
1. NON toccare l'invio esistente del sito (Apps Script, API custom, SDK, ecc.). Aggiungi una SECONDA fetch; la prima resta identica.
2. Content-Type: text/plain;charset=utf-8 (evita il CORS preflight).
3. Header X-CRM-Key con la chiave data sopra.
4. keepalive: true (la pagina potrebbe navigare via dopo il "Grazie!").
5. Errori di rete o risposte != 200: solo console.warn, nessun impatto UX.
6. Mai preventDefault o bloccare l'event submit originale.

PROCEDURA
1. Individua nel codice il submit handler del form (handler onSubmit in React/Vue/Svelte, listener submit nel JS inline, file dove si fa gia' fetch verso il backend).
2. Aggiungi la fetch verso il CRM PRIMA della fetch esistente.
3. Mappa i campi del form specifico ai nomi standard sopra. I campi senza match standard finiscono comunque in dati_specifici lato DB, quindi si possono passare con il loro nome originale.
4. Mostra all'utente un diff pulito prima di applicare.
5. Dopo l'apply chiedi di testare un invio reale e verificare in Network tab:
   - La POST verso l'endpoint del CRM parte con header X-CRM-Key e Content-Type text/plain.
   - Risponde 200 con body {ok: true}.
   - La risposta del backend esistente (quella che l'utente vede) resta invariata.

RIFERIMENTO VANILLA JS
Il PDF allegato contiene uno snippet pronto per form in HTML puro. Se il sito usa un framework (React, Vue, Svelte, Next, Astro, ecc.), adatta la stessa logica al contesto mantenendo le stesse regole.`;
}

export function generaKitPdf(d: DatiKit): void {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w: Writer = { doc, y: MARGIN };

  h1(w, "Kit integrazione CRM");
  paragrafo(
    w,
    `${d.cliente_nome} • ${d.sito_nome} • modulo "${d.modulo_nome}"`,
    { muted: true },
  );
  paragrafo(w, `Generato il ${new Date().toLocaleString("it-IT")}`, {
    muted: true,
  });

  h2(w, "Configurazione");
  tabella(w, [
    ["Endpoint", d.endpoint],
    ["Chiave", d.chiave],
    ["Ambiente", d.ambiente + (d.ambiente === "test" ? " (prova=true)" : "")],
    ["consenso_versione", d.consenso_versione],
    [
      "Flusso minori",
      d.richiede_maggiore_14 ? "si (maggiore14 + emailGenitore)" : "no",
    ],
  ]);

  h2(w, "Campi specifici del modulo");
  if (d.campi_specifici.length === 0) {
    paragrafo(w, "Nessun campo specifico. Solo campi standard.", {
      muted: true,
    });
  } else {
    tabella(
      w,
      d.campi_specifici.map(
        (c) =>
          [
            c.nome,
            `${c.tipo}${c.obbligatorio ? " · obbligatorio" : ""}`,
          ] as [string, string],
      ),
    );
  }

  h2(w, "Test rapido con cURL");
  blocco(
    w,
    [
      `curl -X POST '${d.endpoint}' \\`,
      `  -H 'Content-Type: text/plain;charset=utf-8' \\`,
      `  -H 'X-CRM-Key: ${d.chiave}' \\`,
      `  -d '{`,
      `    "consenso_versione": "${d.consenso_versione}",`,
      `    "consenso_privacy": "si",`,
      `    "nome": "Mario",`,
      `    "cognome": "Rossi",`,
      `    "email": "test@example.com",`,
      `    "sito_web": "",`,
      `    "secondi": 10`,
      `  }'`,
    ].join("\n"),
  );

  h2(w, "Snippet pronto (HTML puro)");
  paragrafo(
    w,
    "Per form in HTML puro: incolla questo blocco subito prima della chiusura di </body>, oppure dove gestisci gia' il submit. Non interferisce con eventuali altre fetch.",
    { muted: true },
  );
  blocco(w, snippetJS(d));

  h2(w, "Prompt per Claude / AI assistant");
  paragrafo(
    w,
    "Se il sito usa un framework (React, Vue, Astro, ecc.) o un repository con piu' file, copia il blocco sotto nell'AI assistant dello sviluppatore. E' auto-contenuto: non richiede di aprire altri documenti.",
    { muted: true },
  );
  blocco(w, promptClaude(d));

  const nomeFile =
    `kit-${d.modulo_nome.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${d.ambiente}-${new Date().toISOString().slice(0, 10)}.pdf`;
  doc.save(nomeFile);
}
