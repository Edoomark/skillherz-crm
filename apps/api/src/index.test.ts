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
import { SignJWT, exportJWK, generateKeyPair, type JWK } from "jose";
import app from "./index";

const DATABASE_URL =
  "postgresql://crm_api:crm_api_locale@127.0.0.1:54532/postgres";
const DATABASE_URL_ADMIN =
  "postgresql://postgres:postgres@127.0.0.1:54532/postgres";
const CHIAVE_TEST = "pub_test_1e18dfee262b56e1cbfd86b3e3b56489";
const VERSIONE_TEST = "v1-orient-20261026";
const CHIAVE_STUDENTI = "pub_test_5ebe2294ecd0e0f08eab7690d2a6ee69";
const VERSIONE_STUDENTI = "v1-studenti-20261026";
// URL finto. In beforeAll intercettiamo `fetch` per servire la JWKS locale
// (keypair ES256 generato al volo). Il Worker pensa di parlare con Supabase.
const SUPABASE_URL = "https://test.supabase.local";
const KID = "test-key-1";
const KID_SCONOSCIUTO = "test-unknown-key";
// Chiave privata usata per firmare i token "buoni". Esportata la pubblica
// come JWK + servita dalla fetch mock.
let chiavePrivata!: Parameters<SignJWT["sign"]>[0];
// Keypair "sconosciuta": firma token non verificabili, per il caso 401.
let chiaveSconosciuta!: Parameters<SignJWT["sign"]>[0];

const sql = postgres(DATABASE_URL_ADMIN, { max: 1, prepare: false });

const env = { DATABASE_URL, SUPABASE_URL };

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

  // Keypair ES256 per firmare i token di test + JWKS servita via fetch mock.
  const kpBuona = await generateKeyPair("ES256", { extractable: true });
  chiavePrivata = kpBuona.privateKey;
  const jwkPubblica = (await exportJWK(kpBuona.publicKey)) as JWK;
  const jwks = {
    keys: [{ ...jwkPubblica, alg: "ES256", kid: KID, use: "sig" }],
  };

  const kpSconosciuta = await generateKeyPair("ES256", { extractable: true });
  chiaveSconosciuta = kpSconosciuta.privateKey;

  const jwksUrl = SUPABASE_URL + "/auth/v1/.well-known/jwks.json";
  const fetchOriginale = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (async (input: unknown, init?: unknown) => {
    const url =
      input instanceof Request
        ? input.url
        : input instanceof URL
          ? input.toString()
          : String(input);
    if (url === jwksUrl) {
      return new Response(JSON.stringify(jwks), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return fetchOriginale(input as any, init as any);
  }) as typeof fetch;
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

// ---------------------------------------------------------------------------
// Console: /v1/me, /v1/invii, PATCH /v1/invii/:id
// ---------------------------------------------------------------------------

async function jwtPer(sub: string): Promise<string> {
  // JWT come lo emette Supabase (JWT Signing Keys asimmetrici):
  // alg ES256 + kid che corrisponde alla JWKS mockata.
  return new SignJWT({ role: "authenticated" })
    .setProtectedHeader({ alg: "ES256", kid: KID })
    .setSubject(sub)
    .setIssuer(SUPABASE_URL + "/auth/v1")
    .setAudience("authenticated")
    .setExpirationTime("1h")
    .sign(chiavePrivata);
}

async function creaMembro(opts: {
  email: string;
  nome?: string;
  ruoli?: string[];
}): Promise<{ user_id: string; token: string; email: string }> {
  // user_id arbitrario (crm.membri non ha FK verso auth.users: solo unique).
  // In test non simuliamo auth.users: ci basta che il JWT abbia `sub` = user_id.
  // Email univoca per evitare collisioni fra test paralleli / run multiple.
  const user_id = crypto.randomUUID();
  const email = opts.email.replace("@", "-" + runId() + "@");
  await sql`
    insert into crm.membri (user_id, email, nome, ruoli)
    values (${user_id}, ${email}, ${opts.nome ?? null}, ${opts.ruoli ?? ["sviluppo"]})
  `;
  const token = await jwtPer(user_id);
  return { user_id, token, email };
}

async function cleanupMembro(user_id: string): Promise<void> {
  await sql`delete from crm.membri where user_id = ${user_id}`;
}

describe("GET /v1/me (console)", () => {
  it("JWT valido + membro attivo → 200 con nome e ruoli", async () => {
    const m = await creaMembro({
      email: "me-ok@example.com",
      nome: "Me OK",
      ruoli: ["sviluppo", "approvatore"],
    });
    try {
      const r = await app.request(
        "/v1/me",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        ok: boolean;
        email: string;
        nome: string;
        ruoli: string[];
      };
      expect(j.ok).toBe(true);
      expect(j.email).toBe(m.email);
      expect(j.ruoli).toEqual(["sviluppo", "approvatore"]);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("JWT valido ma utente non in crm.membri → 403", async () => {
    const token = await jwtPer(crypto.randomUUID());
    const r = await app.request(
      "/v1/me",
      { headers: { Authorization: "Bearer " + token } },
      env,
    );
    expect(r.status).toBe(403);
  });

  it("membro sospeso → 403", async () => {
    const m = await creaMembro({ email: "me-sosp@example.com" });
    await sql`update crm.membri set stato='sospeso' where user_id = ${m.user_id}`;
    try {
      const r = await app.request(
        "/v1/me",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(403);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("JWT firmato con chiave non nella JWKS → 401", async () => {
    const token = await new SignJWT({ role: "authenticated" })
      .setProtectedHeader({ alg: "ES256", kid: KID_SCONOSCIUTO })
      .setSubject("qualunque")
      .setIssuer(SUPABASE_URL + "/auth/v1")
      .setAudience("authenticated")
      .setExpirationTime("1h")
      .sign(chiaveSconosciuta);
    const r = await app.request(
      "/v1/me",
      { headers: { Authorization: "Bearer " + token } },
      env,
    );
    expect(r.status).toBe(401);
  });

  it("senza Authorization → 401", async () => {
    const r = await app.request("/v1/me", {}, env);
    expect(r.status).toBe(401);
  });
});

describe("GET /v1/invii (console)", () => {
  it("lista + filtro per campagna via q + totale coerente", async () => {
    const m = await creaMembro({ email: "list1@example.com" });
    const id = runId();
    try {
      // Due invii della stessa campagna, uno di altra
      await submit({
        consenso_privacy: "si",
        consenso_versione: VERSIONE_TEST,
        nome: "Alice",
        email: "alice@example.com",
        campagna: id,
        secondi: 15,
      });
      await submit({
        consenso_privacy: "si",
        consenso_versione: VERSIONE_TEST,
        nome: "Bob",
        email: "bob@example.com",
        campagna: id,
        secondi: 15,
      });

      const r = await app.request(
        "/v1/invii?q=" + encodeURIComponent(id),
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        ok: boolean;
        righe: Array<{
          email: string | null;
          stato: string;
          pii_riservate: boolean;
        }>;
        totale: number;
      };
      expect(j.ok).toBe(true);
      expect(j.totale).toBe(2);
      expect(j.righe).toHaveLength(2);
      expect(j.righe.every((r) => r.pii_riservate === false)).toBe(true);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("minore in attesa consenso: riga presente ma PII nulle, pii_riservate=true", async () => {
    const m = await creaMembro({ email: "list2@example.com" });
    const id = runId();
    try {
      // Submit minore → genera consenso in attesa
      await app.request(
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
            maggiore14: "no",
            emailGenitore: "genitore@example.com",
            campagna: id,
            secondi: 15,
          }),
        },
        env,
      );

      const r = await app.request(
        "/v1/invii?q=" + encodeURIComponent(id),
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      const j = (await r.json()) as {
        righe: Array<{
          email: string | null;
          nome: string | null;
          stato: string;
          pii_riservate: boolean;
          maggiore_14: boolean | null;
        }>;
      };
      expect(j.righe).toHaveLength(1);
      const r0 = j.righe[0]!;
      expect(r0.stato).toBe("in_attesa_consenso");
      expect(r0.maggiore_14).toBe(false);
      expect(r0.pii_riservate).toBe(true);
      expect(r0.email).toBeNull();
      expect(r0.nome).toBeNull();
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("filtro stato=nuovo esclude gli spam", async () => {
    const m = await creaMembro({ email: "list3@example.com" });
    const id = runId();
    try {
      await submit({
        consenso_privacy: "si",
        consenso_versione: VERSIONE_TEST,
        campagna: id,
        secondi: 15,
      });
      await submit({
        consenso_privacy: "si",
        consenso_versione: VERSIONE_TEST,
        campagna: id,
        sito_web: "https://bot.example.com",
        secondi: 15,
      });

      const nuovi = await app.request(
        "/v1/invii?stato=nuovo&q=" + encodeURIComponent(id),
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      const jN = (await nuovi.json()) as { totale: number };
      expect(jN.totale).toBe(1);

      const spam = await app.request(
        "/v1/invii?stato=spam&q=" + encodeURIComponent(id),
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      const jS = (await spam.json()) as { totale: number };
      expect(jS.totale).toBe(1);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("non autorizzato → 403, non entra in query", async () => {
    const token = await jwtPer(crypto.randomUUID());
    const r = await app.request(
      "/v1/invii",
      { headers: { Authorization: "Bearer " + token } },
      env,
    );
    expect(r.status).toBe(403);
  });

  it("stato=xxx invalido → 400", async () => {
    const m = await creaMembro({ email: "list4@example.com" });
    try {
      const r = await app.request(
        "/v1/invii?stato=xxx",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(400);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });
});

describe("GET /v1/invii/:id (console)", () => {
  it("ritorna invio + dati_specifici + metadata completi", async () => {
    const m = await creaMembro({ email: "d1@example.com" });
    const id = runId();
    try {
      await submit({
        consenso_privacy: "si",
        consenso_versione: VERSIONE_TEST,
        nome: "Dettaglio",
        cognome: "Test",
        email: "dettaglio@example.com",
        campagna: id,
        secondi: 15,
        azienda: "Acme SpA",
        ruolo: "CTO",
      });
      const [row] = await sql<{ id: string }[]>`
        select id from crm.invii where campagna = ${id} limit 1
      `;
      const r = await app.request(
        "/v1/invii/" + row!.id,
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        ok: boolean;
        invio: {
          email: string;
          dati_specifici: Record<string, unknown>;
          sito_nome: string;
          cliente_nome: string;
          pii_riservate: boolean;
        };
        consenso: unknown;
      };
      expect(j.ok).toBe(true);
      expect(j.invio.email).toBe("dettaglio@example.com");
      expect(j.invio.dati_specifici).toMatchObject({
        azienda: "Acme SpA",
        ruolo: "CTO",
      });
      expect(j.invio.sito_nome).toBe("landingpage.skillherz.com");
      expect(j.invio.cliente_nome).toBe("Edoomark");
      expect(j.invio.pii_riservate).toBe(false);
      expect(j.consenso).toBeNull();
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("minore con consenso in attesa: dati_specifici vuoto, consenso presente", async () => {
    const m = await creaMembro({ email: "d2@example.com" });
    const id = runId();
    try {
      await app.request(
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
            maggiore14: "no",
            emailGenitore: "genitore@example.com",
            citta: "Milano",
            eta: "12",
            campagna: id,
            secondi: 15,
          }),
        },
        env,
      );
      const [row] = await sql<{ id: string }[]>`
        select id from crm.invii where campagna = ${id} limit 1
      `;
      const r = await app.request(
        "/v1/invii/" + row!.id,
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      const j = (await r.json()) as {
        invio: {
          email: string | null;
          dati_specifici: Record<string, unknown>;
          pii_riservate: boolean;
        };
        consenso: { esito: string; email_genitore: string } | null;
      };
      expect(j.invio.pii_riservate).toBe(true);
      expect(j.invio.email).toBeNull();
      expect(j.invio.dati_specifici).toEqual({});
      expect(j.consenso).not.toBeNull();
      expect(j.consenso!.esito).toBe("in_attesa");
      expect(j.consenso!.email_genitore).toBe("genitore@example.com");
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("id non trovato → 404", async () => {
    const m = await creaMembro({ email: "d3@example.com" });
    try {
      const r = await app.request(
        "/v1/invii/ffffffff-ffff-4fff-8fff-ffffffffffff",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(404);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("id malformato → 400", async () => {
    const m = await creaMembro({ email: "d4@example.com" });
    try {
      const r = await app.request(
        "/v1/invii/non-uuid",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(400);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("non autorizzato → 403", async () => {
    const token = await jwtPer(crypto.randomUUID());
    const r = await app.request(
      "/v1/invii/ffffffff-ffff-4fff-8fff-ffffffffffff",
      { headers: { Authorization: "Bearer " + token } },
      env,
    );
    expect(r.status).toBe(403);
  });
});

describe("PATCH /v1/invii/:id (console)", () => {
  async function creaInvio(campagna: string): Promise<string> {
    await submit({
      consenso_privacy: "si",
      consenso_versione: VERSIONE_TEST,
      email: "patch@example.com",
      campagna,
      secondi: 15,
    });
    const [row] = await sql<{ id: string }[]>`
      select id from crm.invii where campagna = ${campagna} limit 1
    `;
    return row!.id;
  }

  async function patch(
    id: string,
    body: unknown,
    token: string,
  ): Promise<Response> {
    return app.request(
      "/v1/invii/" + id,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      },
      env,
    );
  }

  it("stato='contattato' + note → aggiornato", async () => {
    const m = await creaMembro({ email: "pat1@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      const r = await patch(
        invioId,
        { stato: "contattato", note: "chiamato il 2026-10-26" },
        m.token,
      );
      expect(r.status).toBe(200);
      const [row] = await sql<{ stato: string; note: string | null }[]>`
        select stato, note from crm.invii where id = ${invioId}
      `;
      expect(row!.stato).toBe("contattato");
      expect(row!.note).toBe("chiamato il 2026-10-26");
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("solo note (senza stato) → aggiorna solo note", async () => {
    const m = await creaMembro({ email: "pat2@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      const r = await patch(invioId, { note: "solo nota" }, m.token);
      expect(r.status).toBe(200);
      const [row] = await sql<{ stato: string; note: string | null }[]>`
        select stato, note from crm.invii where id = ${invioId}
      `;
      expect(row!.stato).toBe("nuovo");
      expect(row!.note).toBe("solo nota");
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("body vuoto → 400", async () => {
    const m = await creaMembro({ email: "pat3@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      const r = await patch(invioId, {}, m.token);
      expect(r.status).toBe(400);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("stato invalido → 400", async () => {
    const m = await creaMembro({ email: "pat4@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      const r = await patch(invioId, { stato: "boh" }, m.token);
      expect(r.status).toBe(400);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("id malformato → 400", async () => {
    const m = await creaMembro({ email: "pat5@example.com" });
    try {
      const r = await patch("not-a-uuid", { stato: "contattato" }, m.token);
      expect(r.status).toBe(400);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("id valido ma inesistente → 404", async () => {
    const m = await creaMembro({ email: "pat6@example.com" });
    try {
      const r = await patch(
        "ffffffff-ffff-4fff-8fff-ffffffffffff",
        { stato: "contattato" },
        m.token,
      );
      expect(r.status).toBe(404);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("minore in attesa consenso → 409 (non modificabile dalla console)", async () => {
    const m = await creaMembro({ email: "pat7@example.com" });
    const id = runId();
    try {
      // Submit minore
      await app.request(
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
            maggiore14: "no",
            emailGenitore: "genitore@example.com",
            campagna: id,
            secondi: 15,
          }),
        },
        env,
      );
      const [row] = await sql<{ id: string }[]>`
        select id from crm.invii where campagna = ${id} limit 1
      `;
      const r = await patch(row!.id, { stato: "contattato" }, m.token);
      expect(r.status).toBe(409);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("non autorizzato → 403", async () => {
    const token = await jwtPer(crypto.randomUUID());
    const r = await app.request(
      "/v1/invii/ffffffff-ffff-4fff-8fff-ffffffffffff",
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({ stato: "contattato" }),
      },
      env,
    );
    expect(r.status).toBe(403);
  });
});

describe("GET /v1/siti e GET /v1/moduli/:id (console)", () => {
  it("GET /v1/siti ritorna i siti con moduli raggruppati", async () => {
    const m = await creaMembro({ email: "sit1@example.com" });
    try {
      const r = await app.request(
        "/v1/siti",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        siti: Array<{
          nome: string;
          cliente_nome: string;
          moduli: Array<{ nome: string; richiede_maggiore_14: boolean }>;
        }>;
      };
      expect(j.siti.length).toBeGreaterThanOrEqual(1);
      const landing = j.siti.find(
        (s) => s.nome === "landingpage.skillherz.com",
      );
      expect(landing).toBeDefined();
      expect(landing!.cliente_nome).toBe("Edoomark");
      const nomiModuli = landing!.moduli.map((m) => m.nome).sort();
      expect(nomiModuli).toEqual(
        expect.arrayContaining([
          "orientamento",
          "imprese",
          "talentmatching",
          "studenti",
        ]),
      );
      const studenti = landing!.moduli.find((m) => m.nome === "studenti");
      expect(studenti!.richiede_maggiore_14).toBe(true);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("GET /v1/moduli/:id ritorna versioni e chiavi del modulo", async () => {
    const m = await creaMembro({ email: "mod1@example.com" });
    try {
      // Prendo id del modulo orientamento dal DB
      const [modOrient] = await sql<{ id: string }[]>`
        select id from crm.moduli where nome = 'orientamento' limit 1
      `;
      const r = await app.request(
        "/v1/moduli/" + modOrient!.id,
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        modulo: { nome: string; stato: string };
        versioni: Array<{ numero: number; attiva: boolean }>;
        chiavi: Array<{ valore: string; ambiente: string; stato: string }>;
        statistiche: { totale_invii: number };
      };
      expect(j.modulo.nome).toBe("orientamento");
      expect(j.versioni.length).toBeGreaterThanOrEqual(1);
      expect(j.versioni.some((v) => v.attiva)).toBe(true);
      expect(j.chiavi.length).toBeGreaterThanOrEqual(1);
      expect(
        j.chiavi.some((k) =>
          k.valore.startsWith("pub_test_1e18dfee"),
        ),
      ).toBe(true);
      expect(j.statistiche.totale_invii).toBeGreaterThanOrEqual(0);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("GET /v1/moduli/:id con id inesistente → 404", async () => {
    const m = await creaMembro({ email: "mod2@example.com" });
    try {
      const r = await app.request(
        "/v1/moduli/ffffffff-ffff-4fff-8fff-ffffffffffff",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(404);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("GET /v1/siti senza auth → 401", async () => {
    const r = await app.request("/v1/siti", {}, env);
    expect(r.status).toBe(401);
  });
});

describe("membri console (gestione + onboarding automatico)", () => {
  it("POST /v1/membri crea membro con user_id null (onboarding)", async () => {
    const m = await creaMembro({ email: "mg1@example.com" });
    try {
      const nuovaEmail = "nuovo-" + runId() + "@example.com";
      const r = await app.request(
        "/v1/membri",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            email: nuovaEmail,
            nome: "Nuovo Membro",
            ruoli: ["marketing"],
          }),
        },
        env,
      );
      expect(r.status).toBe(201);
      const [row] = await sql<{ user_id: string | null }[]>`
        select user_id from crm.membri where email = ${nuovaEmail.toLowerCase()}
      `;
      expect(row!.user_id).toBeNull();
      await sql`delete from crm.membri where email = ${nuovaEmail.toLowerCase()}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("GET /v1/me associa user_id al primo accesso (lookup2 via email)", async () => {
    // Simulo l'admin che inserisce un membro con email ma senza user_id
    const nuovaEmail = "onboard-" + runId() + "@example.com";
    await sql`
      insert into crm.membri (user_id, email, nome, ruoli, stato)
      values (null, ${nuovaEmail}, 'Onboarder', ARRAY['sviluppo'], 'attivo')
    `;
    try {
      // Un utente auth con quella email arriva per la prima volta.
      // Il JWT contiene sub (nuovo) + email.
      const userId = crypto.randomUUID();
      const token = await new SignJWT({
        role: "authenticated",
        email: nuovaEmail,
      })
        .setProtectedHeader({ alg: "ES256", kid: KID })
        .setSubject(userId)
        .setIssuer(SUPABASE_URL + "/auth/v1")
        .setAudience("authenticated")
        .setExpirationTime("1h")
        .sign(chiavePrivata);
      const r = await app.request(
        "/v1/me",
        { headers: { Authorization: "Bearer " + token } },
        env,
      );
      expect(r.status).toBe(200);

      // Dopo la prima /v1/me, user_id dev'essere stato associato
      const [row] = await sql<{ user_id: string }[]>`
        select user_id from crm.membri where email = ${nuovaEmail}
      `;
      expect(row!.user_id).toBe(userId);
    } finally {
      await sql`delete from crm.membri where email = ${nuovaEmail}`;
    }
  });

  it("POST /v1/membri email duplicata → 409", async () => {
    const m = await creaMembro({ email: "mg2@example.com" });
    try {
      const dup = "dup-" + runId() + "@example.com";
      await sql`
        insert into crm.membri (email, ruoli, stato)
        values (${dup}, ARRAY[]::text[], 'attivo')
      `;
      const r = await app.request(
        "/v1/membri",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ email: dup, ruoli: [] }),
        },
        env,
      );
      expect(r.status).toBe(409);
      await sql`delete from crm.membri where email = ${dup}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("PATCH /v1/membri/:id auto-sospensione → 409", async () => {
    const m = await creaMembro({ email: "mg3@example.com" });
    try {
      // guard.membro.id e' l'id interno; dobbiamo recuperarlo
      const [row] = await sql<{ id: string }[]>`
        select id from crm.membri where user_id = ${m.user_id}
      `;
      const r = await app.request(
        "/v1/membri/" + row!.id,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ stato: "sospeso" }),
        },
        env,
      );
      expect(r.status).toBe(409);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("PATCH /v1/membri/:id altro membro: sospendi e riattiva", async () => {
    const admin = await creaMembro({ email: "mg4-admin@example.com" });
    const altro = await creaMembro({ email: "mg4-altro@example.com" });
    try {
      const [row] = await sql<{ id: string }[]>`
        select id from crm.membri where user_id = ${altro.user_id}
      `;
      const r1 = await app.request(
        "/v1/membri/" + row!.id,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + admin.token,
          },
          body: JSON.stringify({ stato: "sospeso" }),
        },
        env,
      );
      expect(r1.status).toBe(200);
      const r2 = await app.request(
        "/v1/membri/" + row!.id,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + admin.token,
          },
          body: JSON.stringify({ stato: "attivo" }),
        },
        env,
      );
      expect(r2.status).toBe(200);
    } finally {
      await cleanupMembro(admin.user_id);
      await cleanupMembro(altro.user_id);
    }
  });

  it("GET /v1/membri ritorna la lista con onboarding_pending", async () => {
    const m = await creaMembro({ email: "mg5@example.com" });
    const pending = "pending-" + runId() + "@example.com";
    await sql`
      insert into crm.membri (email, ruoli, stato)
      values (${pending}, ARRAY['sviluppo'], 'attivo')
    `;
    try {
      const r = await app.request(
        "/v1/membri",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        membri: Array<{
          email: string;
          onboarding_pending: boolean;
        }>;
      };
      const p = j.membri.find((x) => x.email === pending);
      expect(p).toBeDefined();
      expect(p!.onboarding_pending).toBe(true);
      const me = j.membri.find((x) => x.email === m.email);
      expect(me!.onboarding_pending).toBe(false);
    } finally {
      await sql`delete from crm.membri where email = ${pending}`;
      await cleanupMembro(m.user_id);
    }
  });
});

describe("kit integrazione (invio stub + storico)", () => {
  it("POST /v1/moduli/:id/invia-kit crea riga 'simulato' + evento", async () => {
    const m = await creaMembro({ email: "kit1@example.com" });
    try {
      const [mod] = await sql<{ id: string }[]>`
        select id from crm.moduli where nome='orientamento' limit 1
      `;
      const r = await app.request(
        "/v1/moduli/" + mod!.id + "/invia-kit",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            email_destinatario: "dev-" + runId() + "@example.com",
            nome_destinatario: "Dev Test",
          }),
        },
        env,
      );
      expect(r.status).toBe(201);
      const j = (await r.json()) as { id: string; esito: string };
      expect(j.esito).toBe("simulato");

      const [row] = await sql<
        { esito: string; email_destinatario: string; oggetto: string }[]
      >`
        select esito, email_destinatario, oggetto from crm.kit_inviati where id = ${j.id}
      `;
      expect(row!.esito).toBe("simulato");
      expect(row!.oggetto).toContain("orientamento");

      await sql`delete from crm.kit_inviati where id = ${j.id}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("GET /v1/moduli/:id/kit ritorna lo storico", async () => {
    const m = await creaMembro({ email: "kit2@example.com" });
    try {
      const [mod] = await sql<{ id: string }[]>`
        select id from crm.moduli where nome='orientamento' limit 1
      `;
      const email1 = "dev1-" + runId() + "@example.com";
      await app.request(
        "/v1/moduli/" + mod!.id + "/invia-kit",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ email_destinatario: email1 }),
        },
        env,
      );
      const r = await app.request(
        "/v1/moduli/" + mod!.id + "/kit",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      const j = (await r.json()) as {
        kit: Array<{ email_destinatario: string }>;
      };
      expect(j.kit.some((k) => k.email_destinatario === email1)).toBe(true);
      await sql`delete from crm.kit_inviati where email_destinatario = ${email1}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("Modulo senza chiave test attiva → 409", async () => {
    const m = await creaMembro({ email: "kit3@example.com" });
    try {
      const [sito] = await sql<{ id: string }[]>`
        select id from crm.siti where nome='landingpage.skillherz.com' limit 1
      `;
      const nomeMod = "no-key-" + runId();
      const r0 = await app.request(
        "/v1/siti/" + sito!.id + "/moduli",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ nome: nomeMod }),
        },
        env,
      );
      const moduloId = (await r0.json() as { id: string }).id;
      const r = await app.request(
        "/v1/moduli/" + moduloId + "/invia-kit",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ email_destinatario: "x@example.com" }),
        },
        env,
      );
      expect(r.status).toBe(409);
      await sql`delete from crm.moduli where id = ${moduloId}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });
});

describe("policy privacy (D5)", () => {
  it("POST /v1/policies crea bozza, poi pubblicata, GET pubblico ritorna l'ultima pubblicata", async () => {
    const m = await creaMembro({ email: "pol1@example.com" });
    try {
      // Nessuna versione pubblicata inizialmente → 404
      const r0 = await app.request("/v1/policy/privacy", {}, env);
      expect(r0.status).toBe(404);

      // Crea v1 come bozza
      const r1 = await app.request(
        "/v1/policies",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            nome: "privacy",
            testo: "testo policy v1",
          }),
        },
        env,
      );
      expect(r1.status).toBe(201);

      // Pubblico sempre non trova (la v1 e' bozza)
      const r2 = await app.request("/v1/policy/privacy", {}, env);
      expect(r2.status).toBe(404);

      // Crea v2 pubblicata subito
      const r3 = await app.request(
        "/v1/policies",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            nome: "privacy",
            testo: "testo policy v2 pubblicata",
            pubblica_subito: true,
          }),
        },
        env,
      );
      expect(r3.status).toBe(201);

      // Pubblico ora ritorna v2
      const r4 = await app.request("/v1/policy/privacy", {}, env);
      expect(r4.status).toBe(200);
      const j = (await r4.json()) as {
        nome: string;
        numero: number;
        testo: string;
      };
      expect(j.nome).toBe("privacy");
      expect(j.numero).toBe(2);
      expect(j.testo).toBe("testo policy v2 pubblicata");

      // Cleanup
      await sql`alter table crm.policy_versioni disable trigger trg_policy_versioni_immutabile`;
      await sql`delete from crm.policy_versioni where nome = 'privacy'`;
      await sql`alter table crm.policy_versioni enable trigger trg_policy_versioni_immutabile`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("GET /v1/policy/<nome non valido> → 404", async () => {
    const r = await app.request("/v1/policy/cookie", {}, env);
    expect(r.status).toBe(404);
  });

  it("POST /v1/policies senza auth → 401", async () => {
    const r = await app.request(
      "/v1/policies",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: "privacy", testo: "x" }),
      },
      env,
    );
    expect(r.status).toBe(401);
  });
});

describe("GET/POST /v1/clienti (console)", () => {
  it("GET /v1/clienti ritorna almeno Edoomark con conteggio siti", async () => {
    const m = await creaMembro({ email: "cli-list@example.com" });
    try {
      const r = await app.request(
        "/v1/clienti",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        ok: boolean;
        clienti: {
          id: string;
          nome: string;
          ruolo_privacy: string;
          totale_siti: number;
        }[];
      };
      expect(j.ok).toBe(true);
      const edoomark = j.clienti.find((c) => c.nome === "Edoomark");
      expect(edoomark).toBeDefined();
      expect(edoomark!.ruolo_privacy).toBe("titolare");
      expect(typeof edoomark!.totale_siti).toBe("number");
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/clienti crea un cliente con ruolo_privacy valido", async () => {
    const m = await creaMembro({ email: "cli-new@example.com" });
    const nome = "TestCliente-" + runId();
    try {
      const r = await app.request(
        "/v1/clienti",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ nome, ruolo_privacy: "responsabile" }),
        },
        env,
      );
      expect(r.status).toBe(201);
      const j = (await r.json()) as { ok: boolean; id: string };
      expect(j.ok).toBe(true);
      await sql`delete from crm.clienti where id = ${j.id}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/clienti con ruolo_privacy invalido → 400", async () => {
    const m = await creaMembro({ email: "cli-bad@example.com" });
    try {
      const r = await app.request(
        "/v1/clienti",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ nome: "X", ruolo_privacy: "pirata" }),
        },
        env,
      );
      expect(r.status).toBe(400);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });
});

describe("builder: siti, moduli, versioni, pubblicazione, chiavi", () => {
  async function clienteId(): Promise<string> {
    const [c] = await sql<{ id: string }[]>`
      select id from crm.clienti where nome='Edoomark' limit 1
    `;
    return c!.id;
  }

  it("POST /v1/siti crea un sito", async () => {
    const m = await creaMembro({ email: "b-sito@example.com" });
    try {
      const r = await app.request(
        "/v1/siti",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            cliente_id: await clienteId(),
            nome: "sito-test-" + runId(),
            stato: "bozza",
          }),
        },
        env,
      );
      expect(r.status).toBe(201);
      const j = (await r.json()) as { ok: boolean; id: string };
      expect(j.ok).toBe(true);
      await sql`delete from crm.siti where id = ${j.id}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/siti/:id/moduli: duplicate nome → 409", async () => {
    const m = await creaMembro({ email: "b-mod@example.com" });
    try {
      const [sito] = await sql<{ id: string }[]>`
        select id from crm.siti where nome='landingpage.skillherz.com' limit 1
      `;
      const nomeMod = "mod-test-" + runId();
      const r1 = await app.request(
        "/v1/siti/" + sito!.id + "/moduli",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ nome: nomeMod }),
        },
        env,
      );
      expect(r1.status).toBe(201);
      const r2 = await app.request(
        "/v1/siti/" + sito!.id + "/moduli",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ nome: nomeMod }),
        },
        env,
      );
      expect(r2.status).toBe(409);
      await sql`delete from crm.moduli where nome = ${nomeMod}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/moduli/:id/versioni crea versione con numero progressivo", async () => {
    const m = await creaMembro({ email: "b-ver@example.com" });
    try {
      const [sito] = await sql<{ id: string }[]>`
        select id from crm.siti where nome='landingpage.skillherz.com' limit 1
      `;
      const nomeMod = "ver-test-" + runId();
      const r0 = await app.request(
        "/v1/siti/" + sito!.id + "/moduli",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ nome: nomeMod }),
        },
        env,
      );
      const moduloId = (await r0.json() as { id: string }).id;

      const r1 = await app.request(
        "/v1/moduli/" + moduloId + "/versioni",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            campi: [{ nome: "email", tipo: "email", obbligatorio: true }],
            consenso_privacy_testo: "testo",
            consenso_privacy_versione: "v1-x-" + runId(),
          }),
        },
        env,
      );
      expect(r1.status).toBe(201);
      const j1 = (await r1.json()) as { numero: number };
      expect(j1.numero).toBe(1);

      const r2 = await app.request(
        "/v1/moduli/" + moduloId + "/versioni",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            campi: [],
            consenso_privacy_testo: "testo2",
            consenso_privacy_versione: "v2-x-" + runId(),
          }),
        },
        env,
      );
      const j2 = (await r2.json()) as { numero: number };
      expect(j2.numero).toBe(2);

      // Cleanup via unsafe (le versioni sono immutabili, disabilitiamo il trigger
      // SOLO qui per cleanup di test — non in produzione).
      // In produzione: niente da pulire, le versioni restano per sempre.
      await sql`update crm.moduli set versione_attiva_id = null where id = ${moduloId}`;
      // Il trigger blocca delete: non puliamo le righe versioni; restano
      // orfane del test, non interferiscono con altre run.
      await sql`delete from crm.moduli where id = ${moduloId}`.catch(
        () => undefined,
      );
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/moduli/:id/pubblica senza approvatore su modulo minori → 403", async () => {
    const m = await creaMembro({
      email: "b-pub1@example.com",
      ruoli: ["marketing"],
    });
    try {
      // Modulo studenti seedato ha richiede_maggiore_14=true
      const [v] = await sql<{ versione_id: string; modulo_id: string }[]>`
        select m.id as modulo_id, m.versione_attiva_id as versione_id
        from crm.moduli m where m.nome='studenti' limit 1
      `;
      const r = await app.request(
        "/v1/moduli/" + v!.modulo_id + "/pubblica",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ versione_id: v!.versione_id }),
        },
        env,
      );
      expect(r.status).toBe(403);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/moduli/:id/pubblica con approvatore su modulo minori → 200", async () => {
    const m = await creaMembro({
      email: "b-pub2@example.com",
      ruoli: ["approvatore"],
    });
    try {
      const [v] = await sql<{ versione_id: string; modulo_id: string }[]>`
        select m.id as modulo_id, m.versione_attiva_id as versione_id
        from crm.moduli m where m.nome='studenti' limit 1
      `;
      const r = await app.request(
        "/v1/moduli/" + v!.modulo_id + "/pubblica",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ versione_id: v!.versione_id }),
        },
        env,
      );
      expect(r.status).toBe(200);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/moduli/:id/pubblica su una bozza → 200 + pubblicata_il settato", async () => {
    const m = await creaMembro({ email: "b-pub-bozza@example.com" });
    try {
      const [mod] = await sql<{ id: string }[]>`
        select id from crm.moduli where nome='orientamento' limit 1
      `;
      // Crea una nuova versione bozza (numero successivo all'ultima).
      const [max] = await sql<{ maxn: number | null }[]>`
        select max(numero) as maxn from crm.moduli_versioni where modulo_id=${mod!.id}
      `;
      const prossimo = (max?.maxn ?? 0) + 1;
      const [bozza] = await sql<{ id: string }[]>`
        insert into crm.moduli_versioni
          (modulo_id, numero, campi, consenso_privacy_testo, consenso_privacy_versione)
        values
          (${mod!.id}, ${prossimo}, ${sql.json([{ nome: "nome", tipo: "text", obbligatorio: true }])},
           'Testo consenso privacy di test', ${"v" + prossimo + "-orient-pub-test-" + runId()})
        returning id
      `;
      try {
        const r = await app.request(
          "/v1/moduli/" + mod!.id + "/pubblica",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + m.token,
            },
            body: JSON.stringify({ versione_id: bozza!.id }),
          },
          env,
        );
        expect(r.status).toBe(200);
        const [v] = await sql<{ pubblicata_il: Date | null }[]>`
          select pubblicata_il from crm.moduli_versioni where id=${bozza!.id}
        `;
        expect(v!.pubblicata_il).not.toBeNull();
      } finally {
        // Ripristina versione attiva al seed originale.
        await sql`
          update crm.moduli
          set versione_attiva_id = (
            select id from crm.moduli_versioni
            where modulo_id=${mod!.id} and numero=1
          )
          where id=${mod!.id}
        `;
      }
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("POST /v1/moduli/:id/chiavi genera pub_test_<32> e la revoca via PATCH", async () => {
    const m = await creaMembro({ email: "b-key@example.com" });
    try {
      const [mod] = await sql<{ id: string }[]>`
        select id from crm.moduli where nome='orientamento' limit 1
      `;
      const r1 = await app.request(
        "/v1/moduli/" + mod!.id + "/chiavi",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({ ambiente: "test" }),
        },
        env,
      );
      expect(r1.status).toBe(201);
      const j1 = (await r1.json()) as { id: string; valore: string };
      expect(j1.valore).toMatch(/^pub_test_[A-Za-z0-9]{32}$/);

      const r2 = await app.request(
        "/v1/chiavi/" + j1.id,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + m.token,
          },
          body: JSON.stringify({
            revoca: true,
            motivo_revoca: "test chiave",
          }),
        },
        env,
      );
      expect(r2.status).toBe(200);
      const [chk] = await sql<{ stato: string }[]>`
        select stato from crm.chiavi where id = ${j1.id}
      `;
      expect(chk!.stato).toBe("revocata");

      await sql`delete from crm.chiavi where id = ${j1.id}`;
    } finally {
      await cleanupMembro(m.user_id);
    }
  });
});

describe("audit crm.eventi + GET /v1/invii/:id/eventi", () => {
  async function creaInvio(campagna: string): Promise<string> {
    await submit({
      consenso_privacy: "si",
      consenso_versione: VERSIONE_TEST,
      email: "audit@example.com",
      campagna,
      secondi: 15,
    });
    const [row] = await sql<{ id: string }[]>`
      select id from crm.invii where campagna = ${campagna} limit 1
    `;
    return row!.id;
  }
  async function patch(
    id: string,
    body: unknown,
    token: string,
  ): Promise<Response> {
    return app.request(
      "/v1/invii/" + id,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify(body),
      },
      env,
    );
  }

  it("PATCH stato → riga crm.eventi 'cambio_stato' con vecchio+nuovo", async () => {
    const m = await creaMembro({ email: "ev1@example.com", nome: "Ev One" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      await patch(invioId, { stato: "contattato" }, m.token);
      const righe = await sql<
        { azione: string; dati: Record<string, unknown>; membro_id: string }[]
      >`
        select azione, dati, membro_id from crm.eventi
        where entita_tipo='invio' and entita_id=${invioId}
      `;
      expect(righe).toHaveLength(1);
      expect(righe[0]!.azione).toBe("cambio_stato");
      expect(righe[0]!.dati).toEqual({
        stato_vecchio: "nuovo",
        stato_nuovo: "contattato",
      });
      expect(righe[0]!.membro_id).toBeTruthy();
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("PATCH stato=stesso valore → nessun evento", async () => {
    const m = await creaMembro({ email: "ev2@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      await patch(invioId, { stato: "nuovo" }, m.token);
      const righe = await sql`
        select 1 from crm.eventi where entita_id = ${invioId}
      `;
      expect(righe).toHaveLength(0);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("PATCH note → evento 'nota_aggiornata'", async () => {
    const m = await creaMembro({ email: "ev3@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      await patch(invioId, { note: "prima chiamata" }, m.token);
      const [row] = await sql<
        { azione: string; dati: Record<string, unknown> }[]
      >`
        select azione, dati from crm.eventi where entita_id = ${invioId}
      `;
      expect(row!.azione).toBe("nota_aggiornata");
      expect(row!.dati).toEqual({ note: "prima chiamata" });
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("PATCH stato+note contemporanei → due eventi", async () => {
    const m = await creaMembro({ email: "ev4@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      await patch(
        invioId,
        { stato: "contattato", note: "chiamato" },
        m.token,
      );
      const righe = await sql<{ azione: string }[]>`
        select azione from crm.eventi where entita_id = ${invioId} order by creato_il
      `;
      expect(righe.map((r) => r.azione).sort()).toEqual([
        "cambio_stato",
        "nota_aggiornata",
      ]);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("GET /v1/invii/:id/eventi ritorna timeline con nome membro", async () => {
    const m = await creaMembro({
      email: "ev5@example.com",
      nome: "Timeline User",
    });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      await patch(invioId, { stato: "contattato" }, m.token);
      const r = await app.request(
        "/v1/invii/" + invioId + "/eventi",
        { headers: { Authorization: "Bearer " + m.token } },
        env,
      );
      expect(r.status).toBe(200);
      const j = (await r.json()) as {
        eventi: Array<{
          azione: string;
          membro_nome: string | null;
          membro_email: string;
          dati: Record<string, unknown>;
        }>;
      };
      expect(j.eventi).toHaveLength(1);
      expect(j.eventi[0]!.azione).toBe("cambio_stato");
      expect(j.eventi[0]!.membro_nome).toBe("Timeline User");
      expect(j.eventi[0]!.membro_email).toBe(m.email);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });

  it("UPDATE/DELETE su crm.eventi fallisce (trigger di immutabilita')", async () => {
    const m = await creaMembro({ email: "ev6@example.com" });
    const id = runId();
    try {
      const invioId = await creaInvio(id);
      await patch(invioId, { stato: "contattato" }, m.token);
      await expect(
        sql`update crm.eventi set azione='x' where entita_id = ${invioId}`,
      ).rejects.toThrow(/append-only/);
      await expect(
        sql`delete from crm.eventi where entita_id = ${invioId}`,
      ).rejects.toThrow(/append-only/);
    } finally {
      await cleanupMembro(m.user_id);
    }
  });
});
