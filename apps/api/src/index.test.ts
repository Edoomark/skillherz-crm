// Test di integrazione per `POST /v1/submit`. Non chiama HTTP: importa l'app
// Hono e la invoca via `app.request()`, passando l'env come secondo argomento.
// Richiede che Supabase locale sia in esecuzione (porta 54532) e che la
// migrazione del seed abbia creato cliente/sito/modulo/versione/chiave di prova.
//
// Dati seedati (vedi STATO.md):
//   chiave `pub_test_1e18dfee262b56e1cbfd86b3e3b56489` → modulo `orientamento`,
//   versione `v1-orient-20261026`, dominio_test vuoto.
//
// Idempotenza: ogni test marca le proprie righe con un `test_run_id` dentro
// `dati_specifici`, cosi' non interferiamo con altre run ne' con dati seedati.
// Non puliamo in teardown: le righe test sopravvivono per ispezione manuale.

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import app from "./index";

const DATABASE_URL =
  "postgresql://crm_api:crm_api_locale@127.0.0.1:54532/postgres";
const DATABASE_URL_ADMIN =
  "postgresql://postgres:postgres@127.0.0.1:54532/postgres";
const CHIAVE_TEST = "pub_test_1e18dfee262b56e1cbfd86b3e3b56489";
const VERSIONE_TEST = "v1-orient-20261026";
const CHIAVE_STUDENTI = "pub_test_5ebe2294ecd0e0f08eab7690d2a6ee69";
const VERSIONE_STUDENTI = "v1-studenti-20261026";

const sql = postgres(DATABASE_URL_ADMIN, { max: 1, prepare: false });

const env = { DATABASE_URL };

function runId(): string {
  return "test-" + Math.random().toString(36).slice(2, 10);
}

async function submit(
  body: Record<string, unknown>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return app.request(
    "/v1/submit",
    {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
        "X-CRM-Key": CHIAVE_TEST,
        ...headers,
      },
      body: JSON.stringify(body),
    },
    env,
  );
}

beforeAll(async () => {
  const r = await sql`
    select 1
    from crm.chiavi
    where valore = ${CHIAVE_TEST} and stato = 'attiva'
  `;
  if (r.length === 0) {
    throw new Error(
      "Setup di test non pronto: chiave " +
        CHIAVE_TEST +
        " non trovata in crm.chiavi. Esegui `pnpm db:reset` oppure applica il seed.",
    );
  }
});

afterAll(async () => {
  await sql.end({ timeout: 5 });
});

describe("GET /health", () => {
  it("risponde ok", async () => {
    const r = await app.request("/health", {}, env);
    expect(r.status).toBe(200);
    const j = (await r.json()) as { ok: boolean; servizio: string };
    expect(j).toEqual({ ok: true, servizio: "crm-api" });
  });
});

describe("POST /v1/submit (happy path)", () => {
  it("invio valido → 200 ok + riga in crm.invii con stato 'nuovo'", async () => {
    const id = runId();
    const r = await submit({
      consenso_privacy: "si",
      consenso_versione: VERSIONE_TEST,
      nome: "Mario",
      cognome: "Rossi",
      email: "test@example.com",
      secondi: 15,
      campagna: id,
    });

    expect(r.status).toBe(200);
    const j = (await r.json()) as { ok: boolean };
    expect(j.ok).toBe(true);

    const righe = await sql<{ stato: string; email: string | null }[]>`
      select stato, email from crm.invii where campagna = ${id}
    `;
    expect(righe).toHaveLength(1);
    expect(righe[0]!.stato).toBe("nuovo");
    expect(righe[0]!.email).toBe("test@example.com");
  });
});

describe("POST /v1/submit (antispam)", () => {
  it("honeypot `sito_web` compilato → risposta ok ma riga con stato 'spam'", async () => {
    const id = runId();
    const r = await submit({
      consenso_privacy: "si",
      consenso_versione: VERSIONE_TEST,
      sito_web: "https://bot.example.com",
      email: "bot@example.com",
      secondi: 15,
      campagna: id,
    });

    expect(r.status).toBe(200);
    const j = (await r.json()) as { ok: boolean };
    expect(j.ok).toBe(true);

    const righe = await sql<{ stato: string }[]>`
      select stato from crm.invii where campagna = ${id}
    `;
    expect(righe).toHaveLength(1);
    expect(righe[0]!.stato).toBe("spam");
  });

  it("submit troppo veloce (secondi < 3) → stato 'spam'", async () => {
    const id = runId();
    const r = await submit({
      consenso_privacy: "si",
      consenso_versione: VERSIONE_TEST,
      secondi: 1,
      campagna: id,
    });

    expect(r.status).toBe(200);
    const righe = await sql<{ stato: string }[]>`
      select stato from crm.invii where campagna = ${id}
    `;
    expect(righe[0]!.stato).toBe("spam");
  });
});

describe("POST /v1/submit (rifiuti)", () => {
  it("versione del consenso sbagliata → 400 e nessuna riga", async () => {
    const id = runId();
    const r = await submit({
      consenso_privacy: "si",
      consenso_versione: "v-sbagliata-9999",
      campagna: id,
    });

    expect(r.status).toBe(400);
    const j = (await r.json()) as { ok: boolean; error: string };
    expect(j.ok).toBe(false);
    expect(j.error).toContain("versione");

    const righe = await sql`select 1 from crm.invii where campagna = ${id}`;
    expect(righe).toHaveLength(0);
  });

  it("consenso privacy = 'no' → 400 e nessuna riga", async () => {
    const id = runId();
    const r = await submit({
      consenso_privacy: "no",
      consenso_versione: VERSIONE_TEST,
      campagna: id,
    });

    expect(r.status).toBe(400);
    const righe = await sql`select 1 from crm.invii where campagna = ${id}`;
    expect(righe).toHaveLength(0);
  });

  it("chiave assente → 401", async () => {
    const r = await app.request(
      "/v1/submit",
      {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          consenso_privacy: "si",
          consenso_versione: VERSIONE_TEST,
        }),
      },
      env,
    );
    expect(r.status).toBe(401);
  });

  it("chiave inesistente → 401", async () => {
    const r = await submit(
      {
        consenso_privacy: "si",
        consenso_versione: VERSIONE_TEST,
      },
      { "X-CRM-Key": "pub_test_" + "f".repeat(32) },
    );
    expect(r.status).toBe(401);
  });

  it("payload non JSON → 400", async () => {
    const r = await app.request(
      "/v1/submit",
      {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8",
          "X-CRM-Key": CHIAVE_TEST,
        },
        body: "{non-json",
      },
      env,
    );
    expect(r.status).toBe(400);
  });
});

// ---------------------------------------------------------------------------
// Flusso minori: /v1/submit (studenti) + /v1/consenso/:token
// ---------------------------------------------------------------------------

async function submitStudenti(
  extra: Record<string, unknown>,
): Promise<Response> {
  return app.request(
    "/v1/submit",
    {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
        "X-CRM-Key": CHIAVE_STUDENTI,
      },
      body: JSON.stringify({
        consenso_privacy: "si",
        consenso_versione: VERSIONE_STUDENTI,
        nome: "Minore",
        email: "minore@example.com",
        secondi: 15,
        ...extra,
      }),
    },
    env,
  );
}

async function creaInvioMinore(id: string): Promise<string> {
  // Submit minore con maggiore14=no → l'API crea invio + consenso_minori.
  const r = await submitStudenti({
    maggiore14: "no",
    emailGenitore: "genitore@example.com",
    campagna: id,
  });
  expect(r.status).toBe(200);
  const [row] = await sql<{ token: string }[]>`
    select cm.token
    from crm.consensi_minori cm
    join crm.invii i on i.id = cm.invio_id
    where i.campagna = ${id}
    limit 1
  `;
  if (!row) throw new Error("token non creato");
  return row.token;
}

describe("POST /v1/submit (minori)", () => {
  it("minore valido → invio con stato in_attesa_consenso + riga consensi_minori con token UUID", async () => {
    const id = runId();
    await submitStudenti({
      maggiore14: "no",
      emailGenitore: "genitore@example.com",
      campagna: id,
    });

    const righe = await sql<
      {
        stato: string;
        maggiore_14: boolean | null;
        token: string;
        email_genitore_cm: string;
        esito: string;
      }[]
    >`
      select i.stato, i.maggiore_14,
             cm.token, cm.email_genitore as email_genitore_cm, cm.esito
      from crm.invii i
      join crm.consensi_minori cm on cm.invio_id = i.id
      where i.campagna = ${id}
    `;
    expect(righe).toHaveLength(1);
    const r = righe[0]!;
    expect(r.stato).toBe("in_attesa_consenso");
    expect(r.maggiore_14).toBe(false);
    expect(r.token).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(r.email_genitore_cm).toBe("genitore@example.com");
    expect(r.esito).toBe("in_attesa");
  });

  it("maggiore14='si' → invio normale, nessuna riga in consensi_minori", async () => {
    const id = runId();
    await submitStudenti({
      maggiore14: "si",
      campagna: id,
    });
    const [i] = await sql<{ id: string; stato: string }[]>`
      select id, stato from crm.invii where campagna = ${id}
    `;
    expect(i!.stato).toBe("nuovo");
    const cm = await sql`
      select 1 from crm.consensi_minori where invio_id = ${i!.id}
    `;
    expect(cm).toHaveLength(0);
  });

  it("minore senza emailGenitore → 400 e nessuna riga", async () => {
    const id = runId();
    const r = await submitStudenti({
      maggiore14: "no",
      campagna: id,
    });
    expect(r.status).toBe(400);
    const righe = await sql`select 1 from crm.invii where campagna = ${id}`;
    expect(righe).toHaveLength(0);
  });

  it("minore con honeypot → stato spam, nessun token generato", async () => {
    const id = runId();
    await submitStudenti({
      maggiore14: "no",
      emailGenitore: "genitore@example.com",
      sito_web: "https://bot.example.com",
      campagna: id,
    });
    const righe = await sql<
      { stato: string; n_consensi: number }[]
    >`
      select i.stato,
             (select count(*)::int from crm.consensi_minori cm where cm.invio_id = i.id) as n_consensi
      from crm.invii i
      where i.campagna = ${id}
    `;
    expect(righe[0]!.stato).toBe("spam");
    expect(righe[0]!.n_consensi).toBe(0);
  });
});

describe("GET /v1/consenso/:token", () => {
  it("token valido → metadati", async () => {
    const id = runId();
    const token = await creaInvioMinore(id);

    const r = await app.request("/v1/consenso/" + token, {}, env);
    expect(r.status).toBe(200);
    const j = (await r.json()) as {
      ok: boolean;
      email_genitore: string;
      esito: string;
      scaduto: boolean;
    };
    expect(j.ok).toBe(true);
    expect(j.email_genitore).toBe("genitore@example.com");
    expect(j.esito).toBe("in_attesa");
    expect(j.scaduto).toBe(false);
  });

  it("token malformato → 400", async () => {
    const r = await app.request("/v1/consenso/non-un-uuid", {}, env);
    expect(r.status).toBe(400);
  });

  it("token non esistente → 404", async () => {
    const r = await app.request(
      "/v1/consenso/" + "f".repeat(8) + "-" + "f".repeat(4) + "-4" +
        "f".repeat(3) + "-8" + "f".repeat(3) + "-" + "f".repeat(12),
      {},
      env,
    );
    expect(r.status).toBe(404);
  });
});

describe("POST /v1/consenso/:token", () => {
  async function post(
    token: string,
    body: unknown,
  ): Promise<Response> {
    return app.request(
      "/v1/consenso/" + token,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      env,
    );
  }

  it("scelta=conferma → esito accettato, invio.stato resta in_attesa_consenso", async () => {
    const id = runId();
    const token = await creaInvioMinore(id);
    const r = await post(token, { scelta: "conferma" });
    expect(r.status).toBe(200);
    const j = (await r.json()) as { ok: boolean };
    expect(j.ok).toBe(true);

    const [row] = await sql<
      {
        esito: string;
        risposto_il: Date | null;
        stato_invio: string;
      }[]
    >`
      select cm.esito, cm.risposto_il, i.stato as stato_invio
      from crm.consensi_minori cm
      join crm.invii i on i.id = cm.invio_id
      where cm.token = ${token}
    `;
    expect(row!.esito).toBe("accettato");
    expect(row!.risposto_il).not.toBeNull();
    expect(row!.stato_invio).toBe("in_attesa_consenso");
  });

  it("scelta=rifiuta → esito rifiutato, invio.stato=consenso_rifiutato", async () => {
    const id = runId();
    const token = await creaInvioMinore(id);
    const r = await post(token, { scelta: "rifiuta" });
    expect(r.status).toBe(200);
    const [row] = await sql<{ esito: string; stato_invio: string }[]>`
      select cm.esito, i.stato as stato_invio
      from crm.consensi_minori cm
      join crm.invii i on i.id = cm.invio_id
      where cm.token = ${token}
    `;
    expect(row!.esito).toBe("rifiutato");
    expect(row!.stato_invio).toBe("consenso_rifiutato");
  });

  it("secondo POST sullo stesso token → 409", async () => {
    const id = runId();
    const token = await creaInvioMinore(id);
    const r1 = await post(token, { scelta: "conferma" });
    expect(r1.status).toBe(200);
    const r2 = await post(token, { scelta: "rifiuta" });
    expect(r2.status).toBe(409);
  });

  it("scelta invalida → 400", async () => {
    const id = runId();
    const token = await creaInvioMinore(id);
    const r = await post(token, { scelta: "boh" });
    expect(r.status).toBe(400);
  });

  it("token malformato → 400", async () => {
    const r = await post("non-un-uuid", { scelta: "conferma" });
    expect(r.status).toBe(400);
  });
});
