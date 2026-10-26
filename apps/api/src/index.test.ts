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
