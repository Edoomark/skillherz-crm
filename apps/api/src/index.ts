// API CRM — Worker Cloudflare (Hono).
//
// Endpoint:
//   GET  /health      — probe
//   POST /v1/submit   — riceve il form di una landing
//
// Autenticazione: header `X-CRM-Key` con una chiave `pub_live_...` o
// `pub_test_...` registrata in `crm.chiavi`. La chiave e' sola scrittura:
// non legge nulla, non e' un segreto (sta in chiaro nel codice della landing).
//
// Verifica origine: `Origin` HTTP del browser deve corrispondere (per hostname
// o sottodominio) a uno dei `crm.chiavi.domini_ammessi`. Vuoto = tutto permesso
// (utile in locale).
//
// Risposta: lo stesso formato del vecchio Apps Script,
//   { ok: true, titolo, messaggio }  oppure  { ok: false, error }
// Durante la convivenza con l'Apps Script la landing usa comunque la risposta
// del vecchio per mostrare qualcosa all'utente: il nuovo e' fire-and-forget.

import { Hono } from "hono";
import postgres from "postgres";
import {
  SchemaPayloadInvio,
  separaDatiSpecifici,
} from "@skillherz-crm/schemi";

type Env = {
  Bindings: {
    DATABASE_URL: string;
  };
};

const SECONDI_MIN_COMPILAZIONE = 3;

type Risposta =
  | { ok: true; titolo: string; messaggio: string }
  | { ok: false; error: string };

const app = new Hono<Env>();

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Vary": "Origin",
});

app.get("/health", (c) => c.json({ ok: true, servizio: "crm-api" }));

// Preflight: senza chiave non possiamo validare domini_ammessi. Rispondiamo
// permissivi; la verifica vera avviene sul POST.
app.options("/v1/submit", (c) => {
  const origin = c.req.header("Origin") || "*";
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-CRM-Key",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
});

app.post("/v1/submit", async (c) => {
  const origin = c.req.header("Origin") || "";
  const chiaveValore = c.req.header("X-CRM-Key") || "";

  if (!chiaveValore) {
    return c.json<Risposta>(
      { ok: false, error: "chiave mancante" },
      401,
      corsHeaders(origin),
    );
  }

  const sql = postgres(c.env.DATABASE_URL, { max: 1, prepare: false });

  try {
    // Risolve chiave → modulo → sito → cliente + versione attiva
    const righe = await sql`
      select
        c.id              as chiave_id,
        c.modulo_id,
        c.domini_ammessi,
        c.stato           as chiave_stato,
        m.sito_id,
        m.versione_attiva_id,
        s.cliente_id,
        v.id              as versione_id,
        v.consenso_privacy_versione,
        v.richiede_maggiore_14
      from crm.chiavi c
      join crm.moduli m on m.id = c.modulo_id
      join crm.siti   s on s.id = m.sito_id
      left join crm.moduli_versioni v on v.id = m.versione_attiva_id
      where c.valore = ${chiaveValore}
      limit 1
    `;
    const r = righe[0];

    if (!r) {
      return c.json<Risposta>(
        { ok: false, error: "chiave non valida" },
        401,
        corsHeaders(origin),
      );
    }
    if (r.chiave_stato !== "attiva") {
      return c.json<Risposta>(
        { ok: false, error: "chiave revocata" },
        401,
        corsHeaders(origin),
      );
    }
    if (!r.versione_id) {
      return c.json<Risposta>(
        { ok: false, error: "modulo senza versione attiva" },
        400,
        corsHeaders(origin),
      );
    }

    const dominiAmmessi: string[] = r.domini_ammessi ?? [];
    if (dominiAmmessi.length > 0) {
      let originHost: string;
      try {
        originHost = new URL(origin).host;
      } catch {
        originHost = origin;
      }
      const ammesso = dominiAmmessi.some(
        (d) => originHost === d || originHost.endsWith("." + d),
      );
      if (!ammesso) {
        return c.json<Risposta>(
          { ok: false, error: "origine non ammessa" },
          403,
          corsHeaders(origin),
        );
      }
    }

    const raw = await c.req.text();
    let body: unknown;
    try {
      body = JSON.parse(raw);
    } catch {
      return c.json<Risposta>(
        { ok: false, error: "payload non JSON" },
        400,
        corsHeaders(origin),
      );
    }

    const parsed = SchemaPayloadInvio.safeParse(body);
    if (!parsed.success) {
      return c.json<Risposta>(
        {
          ok: false,
          error: parsed.error.issues[0]?.message || "payload non valido",
        },
        400,
        corsHeaders(origin),
      );
    }
    const p = parsed.data;

    if (p.consenso_privacy !== true) {
      return c.json<Risposta>(
        { ok: false, error: "consenso privacy mancante" },
        400,
        corsHeaders(origin),
      );
    }
    if (p.consenso_versione !== r.consenso_privacy_versione) {
      return c.json<Risposta>(
        { ok: false, error: "versione del consenso non valida" },
        400,
        corsHeaders(origin),
      );
    }

    // Honeypot + antispam → stato "spam", ma risposta ok falsa per non dare
    // segnali al bot.
    const honeypot =
      typeof p.sito_web === "string" && p.sito_web.trim() !== "";
    const antispam =
      typeof p.secondi === "number" && p.secondi < SECONDI_MIN_COMPILAZIONE;
    let stato: string = honeypot || antispam ? "spam" : "nuovo";

    // Minori
    let maggiore_14: boolean | null = null;
    let email_genitore: string | null = null;
    if (r.richiede_maggiore_14) {
      if (typeof p.maggiore14 !== "boolean") {
        return c.json<Risposta>(
          { ok: false, error: "campo maggiore14 obbligatorio per questo modulo" },
          400,
          corsHeaders(origin),
        );
      }
      maggiore_14 = p.maggiore14;
      if (!maggiore_14) {
        if (!p.emailGenitore) {
          return c.json<Risposta>(
            { ok: false, error: "email del genitore obbligatoria per minori" },
            400,
            corsHeaders(origin),
          );
        }
        email_genitore = p.emailGenitore;
        if (stato === "nuovo") stato = "in_attesa_consenso";
      }
    }

    // Cast ad `any` necessario: `separaDatiSpecifici` restituisce
    // `Record<string, unknown>`, ma `sql.json()` vuole il tipo `JSONValue`
    // di postgres.js (ricorsivo). I valori arrivano gia' sanificati da Zod,
    // quindi sono JSON-safe per costruzione.
    const datiSpecifici = separaDatiSpecifici(
      p as unknown as Record<string, unknown>,
    );
    const ipClient =
      c.req.header("CF-Connecting-IP") ||
      c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ||
      null;

    await sql`
      insert into crm.invii (
        cliente_id, sito_id, modulo_id, versione_id, chiave_id,
        email, nome, cognome, telefono,
        consenso_privacy, consenso_marketing, consenso_versione,
        maggiore_14, email_genitore,
        campagna, pagina,
        utm_source, utm_medium, utm_campaign,
        secondi_compilazione, origin, ip,
        dati_specifici, stato
      ) values (
        ${r.cliente_id}, ${r.sito_id}, ${r.modulo_id}, ${r.versione_id}, ${r.chiave_id},
        ${p.email ?? null}, ${p.nome ?? null}, ${p.cognome ?? null}, ${p.telefono ?? null},
        ${p.consenso_privacy}, ${p.consenso_marketing ?? null}, ${p.consenso_versione},
        ${maggiore_14}, ${email_genitore},
        ${p.campagna ?? null}, ${p.pagina ?? null},
        ${p.utm_source ?? null}, ${p.utm_medium ?? null}, ${p.utm_campaign ?? null},
        ${p.secondi ?? null}, ${origin || null}, ${ipClient},
        ${sql.json(datiSpecifici as never)}, ${stato}
      )
    `;

    return c.json<Risposta>(
      {
        ok: true,
        titolo: "Grazie!",
        messaggio: "Abbiamo ricevuto la tua richiesta.",
      },
      200,
      corsHeaders(origin),
    );
  } catch (err) {
    console.error("submit error", err);
    return c.json<Risposta>(
      { ok: false, error: "errore interno" },
      500,
      corsHeaders(origin),
    );
  } finally {
    try {
      await sql.end({ timeout: 5 });
    } catch {
      // ignore
    }
  }
});

export default app;
