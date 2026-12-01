// Kit PDF integrazione — SkillHerz
//
// PDF tecnico A4 portrait, testo SELEZIONABILE e copiabile (jsPDF text mode).
// Pensato per sviluppatori: endpoint, chiave, campi, snippet, prompt in un
// documento denso e scannerizzabile. Brand come accento (viola sui numeri
// sezione, rosa sugli asterischi obbligatori, barra gradient in testata),
// niente illustrazioni né gradient full-page.
//
// Font: Helvetica + Courier (built-in in jsPDF). Niente custom font per
// mantenere selezionabilità, dimensione file piccola, resa print-friendly.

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

/* ─────────────────────────────── geometria ─────────────────────────────── */

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN = 18;
const MAX_W = PAGE_W - MARGIN * 2;

// Altezze di linea in mm (calibrate sulla font-size).
const LH_BODY = 4.6;   // body 10pt
const LH_SMALL = 3.8;  // small 8pt
const LH_CODE = 3.6;   // code 8pt

/* ─────────────────────────────── palette brand ─────────────────────────────── */

const C = {
  text: [26, 26, 46] as const,         // #1a1a2e
  body: [30, 41, 59] as const,         // slate-800
  muted: [107, 114, 128] as const,     // #6B7280
  light: [156, 163, 175] as const,     // #9CA3AF
  rule: [229, 231, 235] as const,      // #E5E7EB
  purple: [123, 63, 196] as const,     // #7B3FC4
  pink: [224, 64, 160] as const,       // #E040A0
  blue: [59, 91, 219] as const,        // #3B5BDB
  green: [16, 185, 129] as const,      // #10B981
  codeBg: [245, 244, 252] as const,    // very light purple-tinted
  codeBorder: [220, 220, 235] as const,
  proseBg: [248, 247, 255] as const,   // --page-bg
};

/* ─────────────────────────────── writer helpers ─────────────────────────────── */

type W = { doc: jsPDF; y: number; pagina: number };

function nuova(w: W): void {
  w.doc.addPage();
  w.pagina += 1;
  w.y = MARGIN;
  piediPagina(w);
  w.y = MARGIN;
}

function assicura(w: W, mm: number): void {
  if (w.y + mm > PAGE_H - MARGIN - 8) nuova(w);
}

function spazio(w: W, mm: number): void {
  w.y += mm;
  if (w.y > PAGE_H - MARGIN - 8) nuova(w);
}

function rgb(w: W, c: readonly [number, number, number]): void {
  w.doc.setTextColor(c[0], c[1], c[2]);
}

function fill(w: W, c: readonly [number, number, number]): void {
  w.doc.setFillColor(c[0], c[1], c[2]);
}

function draw(w: W, c: readonly [number, number, number]): void {
  w.doc.setDrawColor(c[0], c[1], c[2]);
}

function font(
  w: W,
  famiglia: "helvetica" | "courier",
  stile: "normal" | "bold",
  size: number,
): void {
  w.doc.setFont(famiglia, stile);
  w.doc.setFontSize(size);
}

/* ─────────────────────────────── componenti ─────────────────────────────── */

function testataBrand(w: W, d: DatiKit): void {
  // Barra gradient brand a inizio pagina: 3 fasce sottili colorate.
  const yTop = MARGIN - 8;
  const barH = 2.2;
  const seg = MAX_W / 3;
  fill(w, C.blue);
  w.doc.rect(MARGIN, yTop, seg, barH, "F");
  fill(w, C.purple);
  w.doc.rect(MARGIN + seg, yTop, seg, barH, "F");
  fill(w, C.pink);
  w.doc.rect(MARGIN + seg * 2, yTop, seg, barH, "F");

  // Brand lockup.
  font(w, "helvetica", "bold", 9);
  rgb(w, C.muted);
  w.doc.text("SKILLHERZ CRM · KIT INTEGRAZIONE", MARGIN, MARGIN - 2);

  const dataIt = new Date().toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
  w.doc.text(
    dataIt.toUpperCase(),
    PAGE_W - MARGIN,
    MARGIN - 2,
    { align: "right" },
  );

  w.y = MARGIN + 2;

  // Titolo del documento.
  font(w, "helvetica", "bold", 20);
  rgb(w, C.text);
  w.doc.text(`Modulo ${d.modulo_nome}`, MARGIN, w.y + 7);
  w.y += 10;

  font(w, "helvetica", "normal", 10);
  rgb(w, C.muted);
  w.doc.text(
    `${d.cliente_nome} · ${d.sito_nome}`,
    MARGIN,
    w.y + 4,
  );
  w.y += 8;

  // Linea di chiusura header.
  draw(w, C.rule);
  w.doc.setLineWidth(0.3);
  w.doc.line(MARGIN, w.y, PAGE_W - MARGIN, w.y);
  spazio(w, 8);
}

function piediPagina(w: W): void {
  const yF = PAGE_H - MARGIN + 2;
  font(w, "helvetica", "normal", 8);
  rgb(w, C.light);
  w.doc.text(
    "Edoomark · SkillHerz CRM · supporto: sviluppo@edoomark.com",
    MARGIN,
    yF,
  );
  w.doc.text(
    `pag. ${w.pagina}`,
    PAGE_W - MARGIN,
    yF,
    { align: "right" },
  );
}

function sezione(w: W, numero: string, titolo: string, nota?: string): void {
  spazio(w, 2);
  assicura(w, 12);

  // Chip numero sezione in viola.
  const chipW = 7;
  const chipH = 5;
  fill(w, C.purple);
  w.doc.roundedRect(MARGIN, w.y - 3.8, chipW, chipH, 1.2, 1.2, "F");
  font(w, "helvetica", "bold", 8);
  rgb(w, [255, 255, 255]);
  w.doc.text(numero, MARGIN + chipW / 2, w.y - 0.3, {
    align: "center",
  });

  // Titolo sezione.
  font(w, "helvetica", "bold", 12);
  rgb(w, C.text);
  w.doc.text(titolo, MARGIN + chipW + 3, w.y);

  // Nota opzionale a destra.
  if (nota) {
    font(w, "helvetica", "normal", 8);
    rgb(w, C.muted);
    w.doc.text(nota, PAGE_W - MARGIN, w.y, { align: "right" });
  }

  spazio(w, 5);
}

function righeWrap(w: W, testo: string, larghezza: number): string[] {
  return w.doc.splitTextToSize(testo, larghezza) as string[];
}

function paragrafo(
  w: W,
  testo: string,
  opts: { muted?: boolean; bold?: boolean; size?: number } = {},
): void {
  const size = opts.size ?? 10;
  const famiglia = "helvetica" as const;
  const stile: "normal" | "bold" = opts.bold ? "bold" : "normal";
  const colore = opts.muted ? C.muted : C.body;
  // Font qui per far calcolare il wrap con la metrica corretta.
  font(w, famiglia, stile, size);
  const righe = righeWrap(w, testo, MAX_W);
  for (const r of righe) {
    assicura(w, LH_BODY);
    // Ri-setto font/colore ad ogni riga perché assicura() può aver chiamato
    // nuova() → piediPagina setta font small + light. Senza ri-set, il testo
    // della pagina successiva uscirebbe grigio chiaro e piccolo.
    font(w, famiglia, stile, size);
    rgb(w, colore);
    w.doc.text(r, MARGIN, w.y);
    w.y += LH_BODY;
  }
}

function tabellaKV(w: W, righe: Array<[string, string, { mono?: boolean; color?: readonly [number, number, number] }?]>): void {
  const keyW = 42;
  const valW = MAX_W - keyW - 4;
  const padY = 2.2;

  // Bordo esterno.
  draw(w, C.codeBorder);
  w.doc.setLineWidth(0.25);

  for (let i = 0; i < righe.length; i++) {
    const [k, v, cfg] = righe[i]!;
    const mono = cfg?.mono ?? false;
    const color = cfg?.color ?? C.body;

    font(w, mono ? "courier" : "helvetica", "bold", mono ? 9 : 10);
    const righeV = righeWrap(w, v, valW);
    const altezzaRiga =
      Math.max(LH_BODY, righeV.length * LH_BODY) + padY * 2;

    assicura(w, altezzaRiga);

    // Separatore top (tranne la prima riga).
    if (i > 0) {
      w.doc.line(MARGIN, w.y - 1, PAGE_W - MARGIN, w.y - 1);
    }

    // Chiave.
    font(w, "helvetica", "bold", 8);
    rgb(w, C.muted);
    w.doc.text(k.toUpperCase(), MARGIN, w.y + 2);

    // Valore.
    font(w, mono ? "courier" : "helvetica", mono ? "bold" : "normal", mono ? 9 : 10);
    rgb(w, color);
    let yLocal = w.y + 2;
    for (const r of righeV) {
      w.doc.text(r, MARGIN + keyW, yLocal);
      yLocal += LH_BODY;
    }

    w.y += altezzaRiga;
  }
  spazio(w, 3);
}

function blocco(w: W, codice: string): void {
  const padX = 4;
  const padY = 3;

  font(w, "courier", "normal", 8.2);
  rgb(w, C.body);

  const maxCodeW = MAX_W - padX * 2;
  const righeInput = codice.split("\n");

  // Pre-calcola tutte le righe wrappate + inizia il background box.
  const righeFinali: string[] = [];
  for (const riga of righeInput) {
    if (riga === "") {
      righeFinali.push("");
      continue;
    }
    const wrap = righeWrap(w, riga, maxCodeW);
    for (const r of wrap) righeFinali.push(r);
  }

  // Disegna il blocco in chunks che stanno nella pagina corrente.
  let i = 0;
  while (i < righeFinali.length) {
    const startY = w.y;
    const maxRighePossibili = Math.floor(
      (PAGE_H - MARGIN - 8 - startY) / LH_CODE,
    );
    if (maxRighePossibili < 4) {
      nuova(w);
      continue;
    }
    const end = Math.min(righeFinali.length, i + maxRighePossibili);
    const chunk = righeFinali.slice(i, end);
    const boxH = chunk.length * LH_CODE + padY * 2;

    // Background del box.
    fill(w, C.codeBg);
    draw(w, C.codeBorder);
    w.doc.setLineWidth(0.25);
    w.doc.roundedRect(MARGIN, startY, MAX_W, boxH, 1.5, 1.5, "FD");

    // Accenno barra viola a sinistra.
    fill(w, C.purple);
    w.doc.rect(MARGIN, startY, 1.2, boxH, "F");

    // Righe di codice.
    font(w, "courier", "normal", 8.2);
    rgb(w, C.body);
    let yLocal = startY + padY + 2.6;
    for (const r of chunk) {
      w.doc.text(r, MARGIN + padX, yLocal);
      yLocal += LH_CODE;
    }

    w.y = startY + boxH + 2;
    i = end;
  }
  spazio(w, 2);
}

function campiPills(
  w: W,
  campi: DatiKit["campi_specifici"],
): void {
  if (campi.length === 0) {
    font(w, "helvetica", "normal", 10);
    rgb(w, C.muted);
    assicura(w, LH_BODY);
    w.doc.text(
      "Nessun campo specifico. Solo campi standard.",
      MARGIN,
      w.y + 1,
    );
    spazio(w, 5);
    return;
  }

  // Pills su più righe. Misuro con il font corretto segmento per segmento
  // (nome=bold 9, asterisco=bold 9 rosa, tipo=normal 8 muted) e sommo.
  const padX = 3;
  const gap = 2;
  const pillH = 6;
  const lineH = pillH + 2;
  const sep = "  ";
  let x = MARGIN;
  let yLine = w.y;

  for (const c of campi) {
    // Larghezze segmenti con il font di scrittura effettivo.
    font(w, "helvetica", "bold", 9);
    const nomeW = w.doc.getTextWidth(c.nome);
    const astStr = c.obbligatorio ? " *" : "";
    const astW = w.doc.getTextWidth(astStr);

    font(w, "helvetica", "normal", 8);
    const tipoStr = sep + c.tipo + (c.obbligatorio ? " · obbl." : "");
    const tipoW = w.doc.getTextWidth(tipoStr);

    const pillW = padX + nomeW + astW + tipoW + padX;

    if (x + pillW > PAGE_W - MARGIN) {
      x = MARGIN;
      yLine += lineH;
    }
    assicura(w, lineH + 2);

    // Background pill.
    fill(w, C.codeBg);
    draw(w, C.codeBorder);
    w.doc.setLineWidth(0.25);
    w.doc.roundedRect(x, yLine, pillW, pillH, 1.2, 1.2, "FD");

    const yText = yLine + pillH - 1.9;
    let cursor = x + padX;

    // Nome (bold 9).
    font(w, "helvetica", "bold", 9);
    rgb(w, C.text);
    w.doc.text(c.nome, cursor, yText);
    cursor += nomeW;

    // Asterisco rosa.
    if (c.obbligatorio) {
      rgb(w, C.pink);
      w.doc.text(astStr, cursor, yText);
      cursor += astW;
    }

    // Tipo (normal 8).
    font(w, "helvetica", "normal", 8);
    rgb(w, C.muted);
    w.doc.text(tipoStr, cursor, yText);

    x += pillW + gap;
  }

  w.y = yLine + pillH;
  spazio(w, 3);
}

/* ─────────────────────────────── snippet / prompt ─────────────────────────────── */

function snippetCurl(d: DatiKit): string {
  return [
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
  ].join("\n");
}

function snippetJS(d: DatiKit): string {
  return [
    "<script>",
    "(function () {",
    "  var form = document.querySelector('form[data-campagna]');",
    "  if (!form) return;",
    "  var apertura = Date.now();",
    "",
    "  form.addEventListener('submit', function () {",
    "    var dati = {};",
    "    new FormData(form).forEach(function (v, k) { dati[k] = String(v); });",
    "    var spunta = function (n) {",
    "      var el = form.querySelector('[name=\"' + n + '\"]');",
    "      return el ? (el.checked ? 'si' : 'no') : '';",
    "    };",
    "    dati.consenso_privacy   = spunta('consenso_privacy');",
    "    dati.consenso_marketing = spunta('consenso_marketing');",
    "    dati.consenso_versione  = " + JSON.stringify(d.consenso_versione) + ";",
    "    dati.campagna = form.getAttribute('data-campagna') || " +
      JSON.stringify(d.modulo_nome) +
      ";",
    "    dati.pagina = location.pathname;",
    "    try {",
    "      var q = new URLSearchParams(location.search);",
    "      dati.utm_source   = q.get('utm_source')   || '';",
    "      dati.utm_medium   = q.get('utm_medium')   || '';",
    "      dati.utm_campaign = q.get('utm_campaign') || '';",
    "    } catch (e) {}",
    "    dati.secondi = Math.round((Date.now() - apertura) / 1000);",
    d.richiede_maggiore_14
      ? "    // Flusso minori: aggiungi maggiore14 + emailGenitore qui."
      : "",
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
  const campiElenco =
    d.campi_specifici
      .map(
        (c) =>
          `- ${c.nome} (${c.tipo}${c.obbligatorio ? ", obbligatorio" : ""})`,
      )
      .join("\n") || "- (nessun campo specifico, solo campi standard)";
  return `Sei uno sviluppatore che deve integrare il CRM SkillHerz in un sito/landing esistente.

OBIETTIVO
Aggiungere l'invio dei form al CRM SkillHerz in parallelo all'invio esistente del sito, in modalita' "convivenza": fire-and-forget, non blocca l'utente. Errori: solo console.warn.

CONFIGURAZIONE DI QUESTO MODULO
- Cliente: ${d.cliente_nome}
- Sito: ${d.sito_nome}
- Modulo: ${d.modulo_nome}
- Endpoint: ${d.endpoint}
- Chiave pubblica (sola scrittura, NON e' un segreto, puo' stare nel codice): ${d.chiave}
- Ambiente: ${d.ambiente}${d.ambiente === "test" ? " (gli invii avranno prova=true)" : ""}
- consenso_versione: ${d.consenso_versione}
${d.richiede_maggiore_14 ? "- FLUSSO MINORI: il payload deve includere maggiore14 ('si'/'no') e, se minore, emailGenitore." : ""}
CAMPI ATTESI NEL PAYLOAD
- consenso_versione (obbligatorio), consenso_privacy ('si' | 'no', obbligatorio)
- consenso_marketing ('si' | 'no', facoltativo)
- nome, cognome, email, telefono
- sito_web (honeypot, DEVE essere stringa vuota)
- campagna, pagina, utm_source, utm_medium, utm_campaign
- secondi (int, tempo compilazione form)${d.richiede_maggiore_14 ? "\n- maggiore14 ('si' | 'no'), emailGenitore (string, solo se minore)" : ""}

Campi specifici di questo modulo (finiscono in dati_specifici jsonb):
${campiElenco}

REGOLE OPERATIVE
1. NON toccare l'invio esistente del sito (Apps Script, API custom, SDK, ecc.). Aggiungi una SECONDA fetch; la prima resta identica.
2. Content-Type: text/plain;charset=utf-8 (evita il CORS preflight).
3. Header X-CRM-Key con la chiave data sopra.
4. keepalive: true (la pagina potrebbe navigare via dopo il "Grazie!").
5. Errori di rete o risposte != 200: solo console.warn, nessun impatto UX.
6. Mai preventDefault o bloccare l'event submit originale.

PROCEDURA
1. Individua nel codice il submit handler del form (onSubmit React/Vue/Svelte, listener submit JS inline, file dove si fa gia' fetch).
2. Aggiungi la fetch verso il CRM PRIMA della fetch esistente.
3. Mappa i campi del form specifico ai nomi standard. Quelli senza match finiscono in dati_specifici lato DB.
4. Mostra all'utente un diff pulito prima di applicare.
5. Dopo l'apply chiedi di testare un invio reale e verificare in Network tab:
   - POST con header X-CRM-Key e Content-Type text/plain.
   - Risposta 200 con body {ok: true}.
   - La risposta del backend esistente resta invariata.`;
}

/* ─────────────────────────────── API pubblica ─────────────────────────────── */

export async function generaKitPdf(d: DatiKit): Promise<void> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const w: W = { doc, y: MARGIN, pagina: 1 };

  piediPagina(w);
  testataBrand(w, d);

  // 01 — Configurazione
  sezione(w, "01", "Configurazione", "i valori da usare nel codice del sito");
  const badgeAmbiente =
    d.ambiente === "live"
      ? "live"
      : "test (prova=true)";
  const colAmbiente = d.ambiente === "live" ? C.pink : C.blue;

  tabellaKV(w, [
    ["Endpoint", d.endpoint, { mono: true }],
    ["X-CRM-Key", d.chiave, { mono: true }],
    ["Ambiente", badgeAmbiente, { color: colAmbiente }],
    ["consenso_versione", d.consenso_versione, { mono: true }],
    [
      "Flusso minori",
      d.richiede_maggiore_14
        ? "sì - richiede maggiore14 + emailGenitore nel payload"
        : "no",
      { color: d.richiede_maggiore_14 ? C.green : C.muted },
    ],
  ]);

  // 02 — Campi specifici
  sezione(
    w,
    "02",
    "Campi specifici",
    "oltre a quelli standard / dati_specifici jsonb",
  );
  campiPills(w, d.campi_specifici);

  // 03 — Test rapido cURL
  sezione(w, "03", "Test rapido - cURL", "copia in terminale");
  blocco(w, snippetCurl(d));

  // 04 — Snippet HTML puro
  sezione(
    w,
    "04",
    "Snippet HTML puro",
    "incolla prima di </body>",
  );
  // NB: la stringa sopra usa parentesi angolari ma vanno in HTML del file sorgente,
  // non nel PDF: jsPDF Helvetica le gestisce senza problemi.
  blocco(w, snippetJS(d));

  // 05 — Prompt per Claude
  sezione(
    w,
    "05",
    "Prompt per Claude",
    "incolla nell'AI dello sviluppatore se il sito usa un framework",
  );
  // Il prompt è prosa lunga, uso paragrafi con background morbido.
  // Diviso in blocchi delimitati da due newlines per aerarlo.
  const blocchi = promptClaude(d).split(/\n\n+/);
  for (const b of blocchi) {
    paragrafo(w, b, { size: 9 });
    spazio(w, 1.5);
  }

  const nomeFile = `kit-${d.modulo_nome
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")}-${d.ambiente}-${new Date()
    .toISOString()
    .slice(0, 10)}.pdf`;
  doc.save(nomeFile);
}
