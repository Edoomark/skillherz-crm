// Seed del dev stack locale.
//
// Idempotente: puoi lanciarlo quante volte vuoi, inserisce solo cio' che manca.
// Serve a chi:
//   - apre il repo per la prima volta e vuole dati "normali" per sviluppare
//   - lancia i test di `apps/api` (dipendono dalla chiave `pub_test_...` del
//     modulo orientamento)
//   - ha fatto `pnpm db:reset` e deve rimettere su le tabelle di base
//
// Non tocca mai la produzione: la stringa di connessione e' hardcoded sul
// Postgres locale (porta 54532, utente `postgres`). Se si vuole seedare
// altro, modificare il codice: nessuna variabile d'ambiente.
//
// REGOLE.md #11: zero email reali, zero IP reali. Qui mettiamo solo "Edoomark"
// (nome del cliente, pubblico) e domini `.test`/`.localhost`.
//
// Lanciare con: `pnpm seed:dev`

import postgres from "postgres";

const DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:54532/postgres";

type Modulo = {
  nome: string;
  descrizione: string;
  consenso_versione: string;
  consenso_testo: string;
  campi: Array<{ nome: string; tipo: string; obbligatorio: boolean }>;
  chiave_test: string;
  /** Se true, il modulo attiva il flusso di consenso del genitore. */
  richiede_maggiore_14?: boolean;
};

const CLIENTE_NOME = "Edoomark";
const SITO_NOME = "landingpage.skillherz.com";

const MODULI: Modulo[] = [
  {
    nome: "orientamento",
    descrizione: "Form orientamento studenti (landing /orientamento)",
    consenso_versione: "v1-orient-20261026",
    consenso_testo:
      "Ho letto l'informativa privacy e acconsento al trattamento dei dati per essere ricontattato in merito ai percorsi di orientamento.",
    campi: [
      { nome: "nome", tipo: "text", obbligatorio: true },
      { nome: "cognome", tipo: "text", obbligatorio: true },
      { nome: "email", tipo: "email", obbligatorio: true },
      { nome: "classe", tipo: "text", obbligatorio: false },
      { nome: "citta", tipo: "text", obbligatorio: false },
    ],
    chiave_test: "pub_test_1e18dfee262b56e1cbfd86b3e3b56489",
  },
  {
    nome: "imprese",
    descrizione: "Form imprese (landing /imprese)",
    consenso_versione: "v1-imprese-20261026",
    consenso_testo:
      "Ho letto l'informativa privacy e acconsento al trattamento dei dati per essere ricontattato in merito ai servizi per imprese.",
    campi: [
      { nome: "nome", tipo: "text", obbligatorio: true },
      { nome: "cognome", tipo: "text", obbligatorio: true },
      { nome: "azienda", tipo: "text", obbligatorio: true },
      { nome: "ruolo", tipo: "text", obbligatorio: false },
      { nome: "email", tipo: "email", obbligatorio: true },
      { nome: "telefono", tipo: "text", obbligatorio: false },
      { nome: "dipendenti", tipo: "text", obbligatorio: false },
    ],
    chiave_test: "pub_test_d41d8cd98f00b204e9800998ecf8427e",
  },
  {
    nome: "talentmatching",
    descrizione: "Form talent matching (landing /talentmatching)",
    consenso_versione: "v1-talentmatching-20261026",
    consenso_testo:
      "Ho letto l'informativa privacy e acconsento al trattamento dei dati per essere ricontattato in merito al servizio talent matching.",
    campi: [
      { nome: "nome", tipo: "text", obbligatorio: true },
      { nome: "cognome", tipo: "text", obbligatorio: true },
      { nome: "azienda", tipo: "text", obbligatorio: true },
      { nome: "ruolo", tipo: "text", obbligatorio: false },
      { nome: "email", tipo: "email", obbligatorio: true },
      { nome: "telefono", tipo: "text", obbligatorio: false },
      { nome: "dipendenti", tipo: "text", obbligatorio: false },
    ],
    chiave_test: "pub_test_098f6bcd4621d373cade4e832627b4f6",
  },
  {
    nome: "studenti",
    descrizione:
      "Form studenti (landing /studenti) — unico modulo con flusso minori < 14 (richiede_maggiore_14=true).",
    consenso_versione: "v1-studenti-20261026",
    consenso_testo:
      "Ho letto l'informativa privacy. Se sei minore di 14 anni e' obbligatoria l'autorizzazione di un genitore via email.",
    campi: [
      { nome: "nome", tipo: "text", obbligatorio: true },
      { nome: "cognome", tipo: "text", obbligatorio: true },
      { nome: "email", tipo: "email", obbligatorio: true },
      { nome: "citta", tipo: "text", obbligatorio: false },
      { nome: "interesse", tipo: "text", obbligatorio: false },
      { nome: "eta", tipo: "text", obbligatorio: false },
    ],
    chiave_test: "pub_test_5ebe2294ecd0e0f08eab7690d2a6ee69",
    richiede_maggiore_14: true,
  },
];

async function main(): Promise<void> {
  const sql = postgres(DATABASE_URL, { max: 1, prepare: false });
  try {
    // 1. cliente Edoomark (lookup per nome; se non esiste, create)
    const [cliente] = await sql<{ id: string; creato: boolean }[]>`
      with ins as (
        insert into crm.clienti (nome, ruolo_privacy)
        select ${CLIENTE_NOME}, 'titolare'
        where not exists (
          select 1 from crm.clienti where nome = ${CLIENTE_NOME}
        )
        returning id
      )
      select id, true as creato from ins
      union all
      select id, false as creato from crm.clienti where nome = ${CLIENTE_NOME}
      limit 1
    `;
    log("cliente", CLIENTE_NOME, cliente!.creato ? "creato" : "esiste");

    // 2. sito landingpage (lookup per cliente+nome)
    const [sito] = await sql<{ id: string; creato: boolean }[]>`
      with ins as (
        insert into crm.siti (cliente_id, nome, scopo, stato, dominio_test, dominio_live, repository)
        select ${cliente!.id}, ${SITO_NOME},
          'Landing marketing Edoomark (le 4 landing originarie: imprese/orientamento/studenti/talentmatching).',
          'in_sviluppo',
          'localhost',
          ${SITO_NOME},
          'Edoomark/skillherz-landing'
        where not exists (
          select 1 from crm.siti where cliente_id = ${cliente!.id} and nome = ${SITO_NOME}
        )
        returning id
      )
      select id, true as creato from ins
      union all
      select id, false as creato
        from crm.siti
        where cliente_id = ${cliente!.id} and nome = ${SITO_NOME}
      limit 1
    `;
    log("sito", SITO_NOME, sito!.creato ? "creato" : "esiste");

    // 3. per ogni modulo: upsert modulo + versione + chiave + aggancio versione_attiva
    for (const m of MODULI) {
      // modulo (unique su sito_id + nome)
      const [modulo] = await sql<{ id: string; creato: boolean }[]>`
        with ins as (
          insert into crm.moduli (sito_id, nome, descrizione, stato)
          select ${sito!.id}, ${m.nome}, ${m.descrizione}, 'bozza'
          where not exists (
            select 1 from crm.moduli where sito_id = ${sito!.id} and nome = ${m.nome}
          )
          returning id
        )
        select id, true as creato from ins
        union all
        select id, false as creato
          from crm.moduli
          where sito_id = ${sito!.id} and nome = ${m.nome}
        limit 1
      `;
      log("modulo", m.nome, modulo!.creato ? "creato" : "esiste");

      // versione (unique su modulo_id + numero). Cerchiamo per consenso_versione:
      // se la versione che vogliamo esiste gia' la riutilizziamo, altrimenti ne
      // creiamo una nuova con numero progressivo.
      let [versione] = await sql<{ id: string }[]>`
        select id from crm.moduli_versioni
        where modulo_id = ${modulo!.id}
          and consenso_privacy_versione = ${m.consenso_versione}
        limit 1
      `;
      if (!versione) {
        const [maxNumero] = await sql<{ max: number | null }[]>`
          select max(numero) as max from crm.moduli_versioni
          where modulo_id = ${modulo!.id}
        `;
        const prossimo = (maxNumero!.max ?? 0) + 1;
        [versione] = await sql<{ id: string }[]>`
          insert into crm.moduli_versioni (
            modulo_id, numero, campi,
            consenso_privacy_testo, consenso_privacy_versione,
            richiede_maggiore_14, pubblicata_il
          ) values (
            ${modulo!.id}, ${prossimo}, ${sql.json(m.campi as never)},
            ${m.consenso_testo}, ${m.consenso_versione},
            ${m.richiede_maggiore_14 ?? false}, now()
          )
          returning id
        `;
        log("versione", m.nome, "creata numero=" + prossimo);
      } else {
        log("versione", m.nome, "esiste");
      }

      // Aggancio versione_attiva se non impostata o diversa
      await sql`
        update crm.moduli
        set versione_attiva_id = ${versione!.id},
            stato = 'pubblicato'
        where id = ${modulo!.id}
          and (versione_attiva_id is distinct from ${versione!.id} or stato <> 'pubblicato')
      `;

      // chiave test (unique su valore)
      const [chiave] = await sql<{ creata: boolean }[]>`
        with ins as (
          insert into crm.chiavi (modulo_id, ambiente, valore, domini_ammessi, stato)
          select ${modulo!.id}, 'test', ${m.chiave_test}, '{}', 'attiva'
          where not exists (
            select 1 from crm.chiavi where valore = ${m.chiave_test}
          )
          returning 1
        )
        select true as creata from ins
        union all
        select false as creata where exists (
          select 1 from crm.chiavi where valore = ${m.chiave_test}
        )
        limit 1
      `;
      log("chiave", m.nome, chiave!.creata ? "creata" : "esiste");
    }

    console.log("\nSeed completato.");
    console.log("Chiavi di test disponibili:");
    for (const m of MODULI) {
      console.log(
        "  " +
          m.nome.padEnd(16) +
          m.chiave_test +
          "  (versione: " +
          m.consenso_versione +
          ")",
      );
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function log(tipo: string, nome: string, azione: string): void {
  console.log(`  [${tipo.padEnd(8)}] ${nome.padEnd(20)} ${azione}`);
}

main().catch((err) => {
  console.error("Seed fallito:", err);
  process.exit(1);
});
