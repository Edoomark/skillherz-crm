// API CRM — Worker Cloudflare (Hono).
//
// Endpoint:
//   GET   /                        — landing informativa (chi finisce qui non e' sulla console)
//   GET   /health                  — probe
//   POST  /v1/submit               — riceve il form di una landing
//   GET   /v1/consenso/:token      — metadati del consenso del genitore
//   POST  /v1/consenso/:token      — scelta del genitore ({scelta: 'conferma'|'rifiuta'})
//   GET   /v1/me                   — identita' + ruoli del membro console (JWT Supabase)
//   GET   /v1/invii                — lista contatti per la console (filtrabile, paginata)
//   GET   /v1/invii/:id            — scheda dettaglio con dati_specifici + consenso minore
//   GET   /v1/invii/:id/eventi     — timeline audit di un invio
//   PATCH /v1/invii/:id            — aggiorna stato + note di un invio (console)
//   GET   /v1/clienti              — elenco clienti con conteggio siti (console)
//   POST  /v1/clienti              — crea un nuovo cliente (console)
//   GET   /v1/siti                 — elenco siti con moduli (console)
//   POST  /v1/siti                 — crea un nuovo sito (console)
//   POST  /v1/siti/:id/moduli      — crea un nuovo modulo per un sito (console)
//   GET   /v1/moduli/:id           — dettaglio modulo: versioni + chiavi (console)
//   POST  /v1/moduli/:id/versioni  — crea una nuova versione (bozza o pubblicabile)
//   POST  /v1/moduli/:id/pubblica  — rende attiva una versione specifica (approvatore per minori)
//   POST  /v1/moduli/:id/chiavi    — genera una nuova chiave `pub_<test|live>_...`
//   PATCH /v1/chiavi/:id           — aggiorna domini_ammessi o revoca
//   POST  /v1/moduli/:id/invia-kit — invia (stub, mail in Fase 5 prod) kit integrazione
//   GET   /v1/moduli/:id/kit       — storico invii del kit per quel modulo
//   GET   /v1/policy/:nome         — ultima versione pubblicata di una policy (PUBBLICO)
//   GET   /v1/policies             — tutte le versioni di tutte le policy (console)
//   POST  /v1/policies             — nuova versione (bozza o pubblicata)
//   GET   /v1/membri               — elenco membri (console)
//   POST  /v1/membri               — nuovo membro (email + nome + ruoli; user_id nullo)
//   PATCH /v1/membri/:id           — stato (attivo|sospeso) o ruoli; non puoi auto-sospenderti
//
// Autenticazione: `/v1/submit` richiede l'header `X-CRM-Key` con una chiave
// `pub_live_...` o `pub_test_...` registrata in `crm.chiavi`. Gli endpoint
// `/v1/consenso/:token` sono pubblici: il token UUID monouso e' la credenziale.
// `/v1/me` richiede `Authorization: Bearer <jwt-supabase>` e verifica che
// esista una riga attiva in `crm.membri` per quell'utente.
//
// Risposta: lo stesso formato del vecchio Apps Script,
//   { ok: true, titolo, messaggio }  oppure  { ok: false, error }
// Durante la convivenza con l'Apps Script la landing usa comunque la risposta
// del vecchio per mostrare qualcosa all'utente: il nuovo e' fire-and-forget.

import { Hono } from "hono";
import { createRemoteJWKSet, jwtVerify } from "jose";
import postgres from "postgres";
import {
  SchemaPayloadInvio,
  separaDatiSpecifici,
} from "@skillherz-crm/schemi";

type Env = {
  Bindings: {
    DATABASE_URL: string;
    /** URL base del progetto Supabase (es. `https://<ref>.supabase.co`).
     *  Da qui si deriva JWKS + issuer per validare i JWT asimmetrici. */
    SUPABASE_URL: string;
  };
};

// Cache della JWKS per isolate: una entry per SUPABASE_URL distinto.
// `createRemoteJWKSet` gia' fa caching interno con refresh automatico.
const jwksPerUrl = new Map<
  string,
  ReturnType<typeof createRemoteJWKSet>
>();

function jwksSetPer(supabaseUrl: string) {
  let set = jwksPerUrl.get(supabaseUrl);
  if (!set) {
    set = createRemoteJWKSet(
      new URL(supabaseUrl.replace(/\/$/, "") + "/auth/v1/.well-known/jwks.json"),
    );
    jwksPerUrl.set(supabaseUrl, set);
  }
  return set;
}

const SECONDI_MIN_COMPILAZIONE = 3;

type Risposta =
  | { ok: true; titolo: string; messaggio: string }
  | { ok: false; error: string };

const app = new Hono<Env>();

const corsHeaders = (origin: string) => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Vary": "Origin",
});

// Root: chi apre l'URL del Worker nel browser pensando sia la console vede
// una pagina che spiega la differenza e punta a Pages. Evita il 404 nudo.
const URL_CONSOLE = "https://skillherz-crm.pages.dev";
app.get("/", (c) =>
  c.html(
    `<!doctype html>
<html lang="it">
<head>
<meta charset="utf-8">
<title>CRM Skillherz — API</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body { font: 15px/1.5 -apple-system, system-ui, sans-serif; color: #1f2937; max-width: 540px; margin: 10vh auto; padding: 0 1.5rem; }
  h1 { font-size: 1.25rem; margin: 0 0 .75rem; }
  p { margin: .5rem 0; }
  code { background: #f3f4f6; padding: .1em .35em; border-radius: 4px; font-size: .9em; }
  a.btn { display: inline-block; margin-top: 1rem; padding: .55rem .9rem; background: #111827; color: #fff; border-radius: 6px; text-decoration: none; }
  a.btn:hover { background: #374151; }
  .muted { color: #6b7280; font-size: .85em; margin-top: 2rem; }
</style>
</head>
<body>
<h1>CRM Skillherz — API</h1>
<p>Sei sull'endpoint dell'<strong>API</strong>, non sulla console.</p>
<p>Per usare il CRM apri la console:</p>
<a class="btn" href="${URL_CONSOLE}">Vai alla console</a>
<p class="muted">Probe: <code>GET /health</code> · Endpoint client: <code>/v1/*</code></p>
</body>
</html>`,
  ),
);

app.get("/health", (c) => c.json({ ok: true, servizio: "crm-api" }));

// Preflight catch-all per tutti gli endpoint `/v1/*` della console.
// Copre siti, moduli, policies, membri, chiavi e qualunque nuovo endpoint
// che non abbia un handler OPTIONS dedicato. I preflight piu' specifici
// (/v1/submit, /v1/me, /v1/invii, /v1/consenso/:token, /v1/policy/:nome)
// registrati sotto hanno priorita' nella risoluzione del router.
app.options("/v1/*", (c) => {
  const origin = c.req.header("Origin") || "*";
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization, X-CRM-Key",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
});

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

    // Minori. Skippato se e' spam: lo honeypot/antispam identifica un bot,
    // non un utente reale. Marcare un bot come "minore" romperebbe il trigger
    // `coerenza_stato_minori` (stato='spam' incompatibile con maggiore_14=false)
    // e ci farebbe generare un token di consenso per nessuno.
    let maggiore_14: boolean | null = null;
    let email_genitore: string | null = null;
    if (r.richiede_maggiore_14 && stato !== "spam") {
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

    // Minore valido ma non spam: oltre all'invio generiamo il token del
    // consenso genitore. Tutto in una transazione: se la seconda INSERT
    // fallisce, nessun invio di minore resta senza token (CONTESTO sez. 2
    // punto 6: il token monouso e' obbligatorio).
    const genereraToken =
      maggiore_14 === false &&
      email_genitore !== null &&
      stato === "in_attesa_consenso";

    if (genereraToken) {
      await sql.begin(async (tx) => {
        const [inv] = await tx<{ id: string }[]>`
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
          returning id
        `;
        await tx`
          insert into crm.consensi_minori (invio_id, token, email_genitore)
          values (${inv!.id}, ${crypto.randomUUID()}, ${email_genitore!})
        `;
      });
    } else {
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
    }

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

// ---------------------------------------------------------------------------
// Flusso consenso genitore (minori < 14)
// ---------------------------------------------------------------------------
// Il link che il genitore riceve per email contiene il token UUID: e' la
// credenziale, non c'e' bisogno di autenticazione. Il token e' monouso: una
// volta risposto l'esito e' definitivo (CONTESTO sez. 2 punto 6).

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type RispostaConsensoMetadata =
  | {
      ok: true;
      email_genitore: string;
      scadenza_il: string;
      esito: "in_attesa" | "accettato" | "rifiutato" | "scaduto";
      scaduto: boolean;
    }
  | { ok: false; error: string };

// Preflight per il POST (il GET non lo richiede).
app.options("/v1/consenso/:token", (c) => {
  const origin = c.req.header("Origin") || "*";
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
});

app.get("/v1/consenso/:token", async (c) => {
  const origin = c.req.header("Origin") || "";
  const token = c.req.param("token").toLowerCase();
  if (!UUID_RE.test(token)) {
    return c.json<RispostaConsensoMetadata>(
      { ok: false, error: "token non valido" },
      400,
      corsHeaders(origin),
    );
  }

  const sql = postgres(c.env.DATABASE_URL, { max: 1, prepare: false });
  try {
    const righe = await sql<
      {
        email_genitore: string;
        scadenza_il: Date;
        esito: "in_attesa" | "accettato" | "rifiutato" | "scaduto";
      }[]
    >`
      select email_genitore, scadenza_il, esito
      from crm.consensi_minori
      where token = ${token} and eliminato_il is null
      limit 1
    `;
    const r = righe[0];
    if (!r) {
      return c.json<RispostaConsensoMetadata>(
        { ok: false, error: "token non trovato" },
        404,
        corsHeaders(origin),
      );
    }
    const scaduto =
      r.esito === "scaduto" || r.scadenza_il.getTime() < Date.now();
    return c.json<RispostaConsensoMetadata>(
      {
        ok: true,
        email_genitore: r.email_genitore,
        scadenza_il: r.scadenza_il.toISOString(),
        esito: r.esito,
        scaduto,
      },
      200,
      corsHeaders(origin),
    );
  } catch (err) {
    console.error("get consenso error", err);
    return c.json<RispostaConsensoMetadata>(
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

app.post("/v1/consenso/:token", async (c) => {
  const origin = c.req.header("Origin") || "";
  const token = c.req.param("token").toLowerCase();
  if (!UUID_RE.test(token)) {
    return c.json<Risposta>(
      { ok: false, error: "token non valido" },
      400,
      corsHeaders(origin),
    );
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
  const scelta = (body as { scelta?: unknown }).scelta;
  if (scelta !== "conferma" && scelta !== "rifiuta") {
    return c.json<Risposta>(
      { ok: false, error: "scelta deve essere 'conferma' o 'rifiuta'" },
      400,
      corsHeaders(origin),
    );
  }
  const nuovoEsito = scelta === "conferma" ? "accettato" : "rifiutato";

  const ipClient =
    c.req.header("CF-Connecting-IP") ||
    c.req.header("X-Forwarded-For")?.split(",")[0]?.trim() ||
    null;

  const sql = postgres(c.env.DATABASE_URL, { max: 1, prepare: false });
  try {
    // UPDATE condizionale: parte solo se la riga e' ancora in_attesa e non
    // scaduta. Idempotenza "al contrario": un secondo clic non ha effetto.
    const righe = await sql<{ esito: string }[]>`
      update crm.consensi_minori
      set esito = ${nuovoEsito},
          risposto_il = now(),
          ip_risposta = ${ipClient}
      where token = ${token}
        and eliminato_il is null
        and esito = 'in_attesa'
        and scadenza_il > now()
      returning esito
    `;
    if (righe.length === 0) {
      // Diagnostica: perche' non abbiamo aggiornato nulla?
      const esistente = await sql<
        {
          esito: string;
          scaduto: boolean;
        }[]
      >`
        select esito, (scadenza_il <= now()) as scaduto
        from crm.consensi_minori
        where token = ${token} and eliminato_il is null
        limit 1
      `;
      if (esistente.length === 0) {
        return c.json<Risposta>(
          { ok: false, error: "token non trovato" },
          404,
          corsHeaders(origin),
        );
      }
      const e = esistente[0]!;
      if (e.scaduto && e.esito === "in_attesa") {
        return c.json<Risposta>(
          { ok: false, error: "link scaduto" },
          410,
          corsHeaders(origin),
        );
      }
      return c.json<Risposta>(
        { ok: false, error: "scelta gia' registrata" },
        409,
        corsHeaders(origin),
      );
    }

    return c.json<Risposta>(
      {
        ok: true,
        titolo: scelta === "conferma" ? "Grazie!" : "Richiesta annullata",
        messaggio:
          scelta === "conferma"
            ? "Hai autorizzato il contatto. Riceverai aggiornamenti all'email del minore."
            : "Abbiamo registrato il rifiuto. I dati verranno cancellati entro 30 giorni.",
      },
      200,
      corsHeaders(origin),
    );
  } catch (err) {
    console.error("post consenso error", err);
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

// ---------------------------------------------------------------------------
// Console: identita' del membro
// ---------------------------------------------------------------------------
// `GET /v1/me` risolve il JWT Supabase e cerca la riga in `crm.membri`.
// La console lo usa come gate: se risponde 200, l'utente puo' entrare;
// 401/403 → "accesso negato".
//
// Perche' qui e non su Supabase direttamente: lo schema `crm` NON e' esposto
// alle API automatiche di Supabase (CONTESTO sez. 2 regola 4). Quindi la
// console non puo' fare `supabase.from('membri').select()`.

const corsHeadersConsole = (origin: string) => ({
  "Access-Control-Allow-Origin": origin || "*",
  "Access-Control-Allow-Credentials": "true",
  "Vary": "Origin",
});

app.options("/v1/me", (c) => {
  const origin = c.req.header("Origin") || "*";
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
});

app.get("/v1/me", async (c) => {
  const origin = c.req.header("Origin") || "";
  // Riusa `autorizzaConsole` che gia' gestisce JWT + lookup user_id +
  // onboarding automatico via email (lookup 2).
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  try {
    return c.json(
      {
        ok: true,
        id: guard.membro.id,
        email: guard.membro.email,
        nome: guard.membro.nome,
        ruoli: guard.membro.ruoli,
      },
      200,
      corsHeadersConsole(origin),
    );
  } finally {
    await guard.sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Console: lista invii + edit stato/note
// ---------------------------------------------------------------------------
// Entrambi gli endpoint richiedono un JWT Supabase valido + riga attiva in
// `crm.membri`. La policy "riservato" nasconde PII dei minori in attesa di
// consenso: la riga appare in lista ma email/nome/telefono sono mascherate
// finche' il genitore non conferma (CONTESTO sez. 2 punto 6, REGOLE #12).

type MembroAutorizzato = {
  id: string;
  email: string;
  nome: string | null;
  ruoli: string[];
};

async function autorizzaConsole(
  c: {
    env: { DATABASE_URL: string; SUPABASE_URL: string };
    req: { header: (name: string) => string | undefined };
  },
): Promise<
  | { ok: true; sql: postgres.Sql; membro: MembroAutorizzato }
  | { ok: false; status: 401 | 403; error: string }
> {
  const auth = c.req.header("Authorization") || "";
  if (!auth.startsWith("Bearer ")) {
    return { ok: false, status: 401, error: "token mancante" };
  }
  const jwt = auth.slice("Bearer ".length);

  const base = c.env.SUPABASE_URL.replace(/\/$/, "");
  let payload: { sub?: string; email?: string };
  try {
    const verified = await jwtVerify(jwt, jwksSetPer(c.env.SUPABASE_URL), {
      issuer: base + "/auth/v1",
      audience: "authenticated",
    });
    payload = verified.payload as { sub?: string; email?: string };
  } catch {
    return { ok: false, status: 401, error: "token non valido" };
  }
  if (!payload.sub) {
    return { ok: false, status: 401, error: "token senza sub" };
  }

  const sql = postgres(c.env.DATABASE_URL, { max: 1, prepare: false });

  // Lookup 1: per user_id (via JWT sub).
  let membro = (await sql<MembroAutorizzato[]>`
    select id, email, nome, ruoli
    from crm.membri
    where user_id = ${payload.sub}
      and stato = 'attivo'
      and eliminato_il is null
    limit 1
  `)[0];

  // Lookup 2 (onboarding): se nessuna riga per user_id ma il JWT ha un email,
  // cerca una riga con quella email e user_id NULL. Se c'e', associa l'user_id.
  if (!membro && payload.email) {
    membro = (await sql<MembroAutorizzato[]>`
      update crm.membri
      set user_id = ${payload.sub}
      where email = ${payload.email.toLowerCase()}
        and user_id is null
        and stato = 'attivo'
        and eliminato_il is null
      returning id, email, nome, ruoli
    `)[0];
  }

  if (!membro) {
    await sql.end({ timeout: 5 }).catch(() => undefined);
    return { ok: false, status: 403, error: "utente non autorizzato" };
  }
  return { ok: true, sql, membro };
}

const STATI_INVIO = [
  "nuovo",
  "contattato",
  "archiviato",
  "spam",
  "in_attesa_consenso",
  "consenso_rifiutato",
] as const;

type StatoInvio = (typeof STATI_INVIO)[number];

function piiRiservate(
  maggiore14: boolean | null,
  stato: string,
): boolean {
  return maggiore14 === false && stato === "in_attesa_consenso";
}

app.options("/v1/invii", (c) => {
  const origin = c.req.header("Origin") || "*";
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
});

app.options("/v1/invii/:id", (c) => {
  const origin = c.req.header("Origin") || "*";
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "PATCH, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, Content-Type",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
});

app.get("/v1/invii", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    // Parsing filtri (tutti opzionali). Limitiamo a valori sani.
    const url = new URL(c.req.raw.url);
    const stato = url.searchParams.get("stato");
    const sitoId = url.searchParams.get("sito_id");
    const moduloId = url.searchParams.get("modulo_id");
    const q = url.searchParams.get("q");
    const limit = Math.min(
      Math.max(parseInt(url.searchParams.get("limit") || "50", 10) || 50, 1),
      200,
    );
    const offset = Math.max(
      parseInt(url.searchParams.get("offset") || "0", 10) || 0,
      0,
    );

    if (stato && !(STATI_INVIO as readonly string[]).includes(stato)) {
      return c.json(
        { ok: false, error: "stato non valido" },
        400,
        corsHeadersConsole(origin),
      );
    }

    // Il builder di postgres.js accetta `sql``...`` dentro `sql``...`` per
    // predicati composizionali. Usiamo questo pattern per i filtri opzionali.
    const filtriStato = stato ? sql`and i.stato = ${stato}` : sql``;
    const filtriSito = sitoId ? sql`and i.sito_id = ${sitoId}` : sql``;
    const filtriModulo = moduloId
      ? sql`and i.modulo_id = ${moduloId}`
      : sql``;
    const qLike = q ? "%" + q.toLowerCase() + "%" : null;
    const filtriQ = qLike
      ? sql`and (
          lower(coalesce(i.email, '')) like ${qLike}
          or lower(coalesce(i.nome, '')) like ${qLike}
          or lower(coalesce(i.cognome, '')) like ${qLike}
          or lower(coalesce(i.campagna, '')) like ${qLike}
        )`
      : sql``;

    const righe = await sql<
      {
        id: string;
        creato_il: Date;
        stato: string;
        email: string | null;
        nome: string | null;
        cognome: string | null;
        telefono: string | null;
        campagna: string | null;
        modulo_id: string;
        modulo_nome: string;
        sito_id: string;
        sito_nome: string;
        maggiore_14: boolean | null;
        prova: boolean;
        dati_specifici: Record<string, unknown>;
      }[]
    >`
      select i.id, i.creato_il, i.stato,
             i.email, i.nome, i.cognome, i.telefono, i.campagna,
             i.modulo_id, m.nome as modulo_nome,
             i.sito_id,   s.nome as sito_nome,
             i.maggiore_14, i.prova,
             i.dati_specifici
      from crm.invii i
      join crm.moduli m on m.id = i.modulo_id
      join crm.siti   s on s.id = i.sito_id
      where true
        ${filtriStato}
        ${filtriSito}
        ${filtriModulo}
        ${filtriQ}
      order by i.creato_il desc
      limit ${limit}
      offset ${offset}
    `;

    const conta = await sql<{ totale: number }[]>`
      select count(*)::int as totale
      from crm.invii i
      where true
        ${filtriStato}
        ${filtriSito}
        ${filtriModulo}
        ${filtriQ}
    `;
    const totale = conta[0]!.totale;

    const risultato = righe.map((r) => {
      const riservato = piiRiservate(r.maggiore_14, r.stato);
      return {
        id: r.id,
        creato_il: r.creato_il.toISOString(),
        stato: r.stato,
        email: riservato ? null : r.email,
        nome: riservato ? null : r.nome,
        cognome: riservato ? null : r.cognome,
        telefono: riservato ? null : r.telefono,
        campagna: r.campagna,
        modulo_id: r.modulo_id,
        modulo_nome: r.modulo_nome,
        sito_id: r.sito_id,
        sito_nome: r.sito_nome,
        maggiore_14: r.maggiore_14,
        prova: r.prova,
        pii_riservate: riservato,
        dati_specifici: riservato ? {} : (r.dati_specifici ?? {}),
      };
    });

    return c.json(
      { ok: true, righe: risultato, totale, limit, offset },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get invii error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.get("/v1/invii/:id", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const id = c.req.param("id");
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        id,
      )
    ) {
      return c.json(
        { ok: false, error: "id non valido" },
        400,
        corsHeadersConsole(origin),
      );
    }

    const [riga] = await sql<
      {
        id: string;
        creato_il: Date;
        aggiornato_il: Date;
        stato: string;
        email: string | null;
        nome: string | null;
        cognome: string | null;
        telefono: string | null;
        campagna: string | null;
        pagina: string | null;
        utm_source: string | null;
        utm_medium: string | null;
        utm_campaign: string | null;
        secondi_compilazione: number | null;
        origin: string | null;
        ip: string | null;
        dati_specifici: Record<string, unknown>;
        consenso_privacy: boolean;
        consenso_marketing: boolean | null;
        consenso_versione: string;
        maggiore_14: boolean | null;
        email_genitore: string | null;
        prova: boolean;
        note: string | null;
        modulo_id: string;
        modulo_nome: string;
        sito_id: string;
        sito_nome: string;
        cliente_id: string;
        cliente_nome: string;
      }[]
    >`
      select i.id, i.creato_il, i.aggiornato_il, i.stato,
             i.email, i.nome, i.cognome, i.telefono, i.campagna, i.pagina,
             i.utm_source, i.utm_medium, i.utm_campaign,
             i.secondi_compilazione, i.origin, i.ip::text as ip,
             i.dati_specifici,
             i.consenso_privacy, i.consenso_marketing, i.consenso_versione,
             i.maggiore_14, i.email_genitore, i.prova, i.note,
             i.modulo_id, m.nome as modulo_nome,
             i.sito_id,   s.nome as sito_nome,
             s.cliente_id, cli.nome as cliente_nome
      from crm.invii i
      join crm.moduli  m   on m.id = i.modulo_id
      join crm.siti    s   on s.id = i.sito_id
      join crm.clienti cli on cli.id = s.cliente_id
      where i.id = ${id}
      limit 1
    `;
    if (!riga) {
      return c.json(
        { ok: false, error: "invio non trovato" },
        404,
        corsHeadersConsole(origin),
      );
    }

    // Consenso minore (se c'e'): la riga esiste solo per invii con maggiore_14=false.
    let consenso:
      | {
          esito: string;
          scadenza_il: string;
          risposto_il: string | null;
          email_genitore: string;
          scaduto: boolean;
        }
      | null = null;
    if (riga.maggiore_14 === false) {
      const [cm] = await sql<
        {
          esito: string;
          scadenza_il: Date;
          risposto_il: Date | null;
          email_genitore: string;
        }[]
      >`
        select esito, scadenza_il, risposto_il, email_genitore
        from crm.consensi_minori
        where invio_id = ${riga.id} and eliminato_il is null
        order by creato_il desc
        limit 1
      `;
      if (cm) {
        consenso = {
          esito: cm.esito,
          scadenza_il: cm.scadenza_il.toISOString(),
          risposto_il: cm.risposto_il?.toISOString() ?? null,
          email_genitore: cm.email_genitore,
          scaduto:
            cm.esito === "scaduto" || cm.scadenza_il.getTime() < Date.now(),
        };
      }
    }

    const riservato = piiRiservate(riga.maggiore_14, riga.stato);
    const invioPublic = {
      id: riga.id,
      creato_il: riga.creato_il.toISOString(),
      aggiornato_il: riga.aggiornato_il.toISOString(),
      stato: riga.stato,
      email: riservato ? null : riga.email,
      nome: riservato ? null : riga.nome,
      cognome: riservato ? null : riga.cognome,
      telefono: riservato ? null : riga.telefono,
      campagna: riga.campagna,
      pagina: riga.pagina,
      utm_source: riga.utm_source,
      utm_medium: riga.utm_medium,
      utm_campaign: riga.utm_campaign,
      secondi_compilazione: riga.secondi_compilazione,
      origin: riga.origin,
      ip: riservato ? null : riga.ip,
      dati_specifici: riservato ? {} : riga.dati_specifici,
      consenso_privacy: riga.consenso_privacy,
      consenso_marketing: riga.consenso_marketing,
      consenso_versione: riga.consenso_versione,
      maggiore_14: riga.maggiore_14,
      email_genitore: riservato ? null : riga.email_genitore,
      prova: riga.prova,
      note: riga.note,
      modulo_id: riga.modulo_id,
      modulo_nome: riga.modulo_nome,
      sito_id: riga.sito_id,
      sito_nome: riga.sito_nome,
      cliente_id: riga.cliente_id,
      cliente_nome: riga.cliente_nome,
      pii_riservate: riservato,
    };

    return c.json(
      { ok: true, invio: invioPublic, consenso },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get invio error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.get("/v1/invii/:id/eventi", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const id = c.req.param("id");
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        id,
      )
    ) {
      return c.json(
        { ok: false, error: "id non valido" },
        400,
        corsHeadersConsole(origin),
      );
    }
    const righe = await sql<
      {
        id: string;
        creato_il: Date;
        azione: string;
        dati: Record<string, unknown>;
        membro_nome: string | null;
        membro_email: string | null;
      }[]
    >`
      select e.id, e.creato_il, e.azione, e.dati,
             m.nome as membro_nome, m.email as membro_email
      from crm.eventi e
      left join crm.membri m on m.id = e.membro_id
      where e.entita_tipo = 'invio' and e.entita_id = ${id}
      order by e.creato_il desc
      limit 200
    `;
    return c.json(
      {
        ok: true,
        eventi: righe.map((r) => ({
          id: r.id,
          creato_il: r.creato_il.toISOString(),
          azione: r.azione,
          dati: r.dati,
          membro_nome: r.membro_nome,
          membro_email: r.membro_email,
        })),
      },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get eventi error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.patch("/v1/invii/:id", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const id = c.req.param("id");
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        id,
      )
    ) {
      return c.json(
        { ok: false, error: "id non valido" },
        400,
        corsHeadersConsole(origin),
      );
    }

    const raw = await c.req.text();
    let body: { stato?: unknown; note?: unknown };
    try {
      body = JSON.parse(raw);
    } catch {
      return c.json(
        { ok: false, error: "payload non JSON" },
        400,
        corsHeadersConsole(origin),
      );
    }

    let nuovoStato: StatoInvio | undefined;
    if (body.stato !== undefined) {
      if (!(STATI_INVIO as readonly string[]).includes(body.stato as string)) {
        return c.json(
          { ok: false, error: "stato non valido" },
          400,
          corsHeadersConsole(origin),
        );
      }
      nuovoStato = body.stato as StatoInvio;
    }

    let nuoveNote: string | null | undefined;
    if (body.note !== undefined) {
      if (body.note !== null && typeof body.note !== "string") {
        return c.json(
          { ok: false, error: "note deve essere string o null" },
          400,
          corsHeadersConsole(origin),
        );
      }
      nuoveNote = body.note as string | null;
    }

    if (nuovoStato === undefined && nuoveNote === undefined) {
      return c.json(
        { ok: false, error: "niente da aggiornare" },
        400,
        corsHeadersConsole(origin),
      );
    }

    // Policy: lo stato di un invio minore in attesa di consenso NON si cambia
    // a mano. Deve passare per il flusso /v1/consenso. Fail-fast con 409.
    if (nuovoStato) {
      const [esistente] = await sql<
        { maggiore_14: boolean | null; stato: string }[]
      >`
        select maggiore_14, stato from crm.invii where id = ${id}
      `;
      if (!esistente) {
        return c.json(
          { ok: false, error: "invio non trovato" },
          404,
          corsHeadersConsole(origin),
        );
      }
      if (
        esistente.maggiore_14 === false &&
        esistente.stato === "in_attesa_consenso" &&
        nuovoStato !== "in_attesa_consenso"
      ) {
        return c.json(
          {
            ok: false,
            error:
              "stato di un minore in attesa di consenso non modificabile dalla console",
          },
          409,
          corsHeadersConsole(origin),
        );
      }
    }

    // Transazione: UPDATE invio + INSERT eventi. Se il log fallisce, roll
    // back del cambio stato — meglio nessun cambio che un cambio senza audit.
    const esito = await sql.begin(async (tx) => {
      const righe = await tx<
        { id: string; stato_vecchio: string; note_vecchie: string | null }[]
      >`
        with vecchio as (
          select stato as stato_vecchio, note as note_vecchie from crm.invii where id = ${id}
        )
        update crm.invii i
        set stato = coalesce(${nuovoStato ?? null}, stato),
            note  = case when ${body.note !== undefined} then ${nuoveNote ?? null} else note end
        from vecchio
        where i.id = ${id}
        returning i.id, vecchio.stato_vecchio, vecchio.note_vecchie
      `;
      if (righe.length === 0) return null;
      const prima = righe[0]!;

      if (nuovoStato && nuovoStato !== prima.stato_vecchio) {
        await tx`
          insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
          values (
            ${guard.membro.id}, 'invio', ${id}, 'cambio_stato',
            ${sql.json({
              stato_vecchio: prima.stato_vecchio,
              stato_nuovo: nuovoStato,
            })}
          )
        `;
      }
      if (body.note !== undefined && (nuoveNote ?? null) !== (prima.note_vecchie ?? null)) {
        await tx`
          insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
          values (
            ${guard.membro.id}, 'invio', ${id}, 'nota_aggiornata',
            ${sql.json({ note: nuoveNote ?? "" })}
          )
        `;
      }
      return prima;
    });

    if (!esito) {
      return c.json(
        { ok: false, error: "invio non trovato" },
        404,
        corsHeadersConsole(origin),
      );
    }
    return c.json(
      { ok: true, id: esito.id },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("patch invio error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Console: clienti (lista + crea)
// ---------------------------------------------------------------------------
// Chi commissiona un sito. In prima fase era solo Edoomark (`titolare`);
// quando arrivano clienti terzi (es. Uniacque) servono qui + come opzione del
// selettore in `/v1/siti` POST.

app.get("/v1/clienti", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const clienti = await sql<
      {
        id: string;
        nome: string;
        ruolo_privacy: "titolare" | "responsabile";
        riferimento_accordo: string | null;
        note: string | null;
        creato_il: Date;
        totale_siti: string;
      }[]
    >`
      select c.id, c.nome, c.ruolo_privacy, c.riferimento_accordo,
             c.note, c.creato_il,
             count(s.id) filter (where s.eliminato_il is null) as totale_siti
      from crm.clienti c
      left join crm.siti s on s.cliente_id = c.id
      where c.eliminato_il is null
      group by c.id
      order by c.nome
    `;
    return c.json(
      {
        ok: true,
        clienti: clienti.map((cl) => ({
          ...cl,
          creato_il: cl.creato_il.toISOString(),
          totale_siti: Number(cl.totale_siti),
        })),
      },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get clienti error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.post("/v1/clienti", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const body = (await c.req.json().catch(() => null)) as {
      nome?: string;
      ruolo_privacy?: string;
      riferimento_accordo?: string;
      note?: string;
    } | null;
    const nome = body?.nome?.trim();
    const ruoloPrivacy = body?.ruolo_privacy;
    if (!nome) {
      return c.json(
        { ok: false, error: "nome obbligatorio" },
        400,
        corsHeadersConsole(origin),
      );
    }
    if (ruoloPrivacy !== "titolare" && ruoloPrivacy !== "responsabile") {
      return c.json(
        { ok: false, error: "ruolo_privacy deve essere 'titolare' o 'responsabile'" },
        400,
        corsHeadersConsole(origin),
      );
    }
    const [cliente] = await sql<{ id: string }[]>`
      insert into crm.clienti (nome, ruolo_privacy, riferimento_accordo, note)
      values (${nome}, ${ruoloPrivacy},
              ${body?.riferimento_accordo?.trim() || null},
              ${body?.note?.trim() || null})
      returning id
    `;
    await logEvento(sql, guard.membro.id, "cliente", cliente!.id, "creato", {
      nome,
      ruolo_privacy: ruoloPrivacy,
    });
    return c.json(
      { ok: true, id: cliente!.id },
      201,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("post cliente error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Console: siti e moduli (read-only)
// ---------------------------------------------------------------------------
// La parte di scrittura (crea sito, crea modulo, pubblica versione, genera
// chiavi) arriva in Fase 7 "builder".

app.get("/v1/siti", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const siti = await sql<
      {
        id: string;
        nome: string;
        stato: string;
        dominio_live: string | null;
        cliente_id: string;
        cliente_nome: string;
      }[]
    >`
      select s.id, s.nome, s.stato, s.dominio_live,
             s.cliente_id, cli.nome as cliente_nome
      from crm.siti s
      join crm.clienti cli on cli.id = s.cliente_id
      where s.eliminato_il is null
      order by s.nome
    `;
    const moduli = await sql<
      {
        id: string;
        sito_id: string;
        nome: string;
        stato: string;
        versione_numero: number | null;
        richiede_maggiore_14: boolean | null;
      }[]
    >`
      select m.id, m.sito_id, m.nome, m.stato,
             v.numero as versione_numero,
             v.richiede_maggiore_14
      from crm.moduli m
      left join crm.moduli_versioni v on v.id = m.versione_attiva_id
      where m.eliminato_il is null
      order by m.nome
    `;
    type ModuloRow = (typeof moduli)[number];
    const perSito = new Map<string, ModuloRow[]>();
    for (const m of moduli) {
      const arr = perSito.get(m.sito_id) ?? [];
      arr.push(m);
      perSito.set(m.sito_id, arr);
    }
    return c.json(
      {
        ok: true,
        siti: siti.map((s) => ({
          ...s,
          moduli: (perSito.get(s.id) ?? []).map((m) => ({
            id: m.id,
            nome: m.nome,
            stato: m.stato,
            versione_attiva_numero: m.versione_numero,
            richiede_maggiore_14: m.richiede_maggiore_14 ?? false,
          })),
        })),
      },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get siti error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.get("/v1/moduli/:id", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const id = c.req.param("id");
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        id,
      )
    ) {
      return c.json(
        { ok: false, error: "id non valido" },
        400,
        corsHeadersConsole(origin),
      );
    }

    const [modulo] = await sql<
      {
        id: string;
        nome: string;
        descrizione: string | null;
        stato: string;
        versione_attiva_id: string | null;
        sito_id: string;
        sito_nome: string;
        cliente_id: string;
        cliente_nome: string;
      }[]
    >`
      select m.id, m.nome, m.descrizione, m.stato, m.versione_attiva_id,
             m.sito_id, s.nome as sito_nome,
             s.cliente_id, cli.nome as cliente_nome
      from crm.moduli m
      join crm.siti s on s.id = m.sito_id
      join crm.clienti cli on cli.id = s.cliente_id
      where m.id = ${id} and m.eliminato_il is null
      limit 1
    `;
    if (!modulo) {
      return c.json(
        { ok: false, error: "modulo non trovato" },
        404,
        corsHeadersConsole(origin),
      );
    }

    const versioni = await sql<
      {
        id: string;
        numero: number;
        campi: unknown;
        consenso_privacy_testo: string;
        consenso_privacy_versione: string;
        consenso_marketing_testo: string | null;
        consenso_marketing_versione: string | null;
        richiede_maggiore_14: boolean;
        pubblicata_il: Date | null;
        creato_il: Date;
      }[]
    >`
      select id, numero, campi,
             consenso_privacy_testo, consenso_privacy_versione,
             consenso_marketing_testo, consenso_marketing_versione,
             richiede_maggiore_14, pubblicata_il, creato_il
      from crm.moduli_versioni
      where modulo_id = ${id}
      order by numero desc
    `;

    const chiavi = await sql<
      {
        id: string;
        ambiente: string;
        valore: string;
        domini_ammessi: string[];
        stato: string;
        revocata_il: Date | null;
        motivo_revoca: string | null;
        creato_il: Date;
      }[]
    >`
      select id, ambiente, valore, domini_ammessi, stato,
             revocata_il, motivo_revoca, creato_il
      from crm.chiavi
      where modulo_id = ${id}
      order by ambiente, creato_il desc
    `;

    const conteggioInvii = await sql<{ totale: number }[]>`
      select count(*)::int as totale from crm.invii where modulo_id = ${id}
    `;

    return c.json(
      {
        ok: true,
        modulo: {
          ...modulo,
        },
        versioni: versioni.map((v) => ({
          id: v.id,
          numero: v.numero,
          campi: v.campi,
          consenso_privacy_testo: v.consenso_privacy_testo,
          consenso_privacy_versione: v.consenso_privacy_versione,
          consenso_marketing_testo: v.consenso_marketing_testo,
          consenso_marketing_versione: v.consenso_marketing_versione,
          richiede_maggiore_14: v.richiede_maggiore_14,
          pubblicata_il: v.pubblicata_il?.toISOString() ?? null,
          creato_il: v.creato_il.toISOString(),
          attiva: v.id === modulo.versione_attiva_id,
        })),
        chiavi: chiavi.map((k) => ({
          id: k.id,
          ambiente: k.ambiente,
          valore: k.valore,
          domini_ammessi: k.domini_ammessi,
          stato: k.stato,
          revocata_il: k.revocata_il?.toISOString() ?? null,
          motivo_revoca: k.motivo_revoca,
          creato_il: k.creato_il.toISOString(),
        })),
        statistiche: {
          totale_invii: conteggioInvii[0]!.totale,
        },
      },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get modulo error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Console: builder — crea sito/modulo/versione, pubblica, chiavi
// ---------------------------------------------------------------------------

function genChiaveValore(ambiente: "test" | "live"): string {
  // 32 base62. Usa crypto.getRandomValues (standard Workers + Node 20+).
  const alfabeto =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  const buf = new Uint8Array(32);
  crypto.getRandomValues(buf);
  let out = "";
  for (const b of buf) out += alfabeto[b % alfabeto.length];
  return "pub_" + ambiente + "_" + out;
}

async function logEvento(
  sql: postgres.Sql,
  membroId: string,
  entitaTipo: string,
  entitaId: string,
  azione: string,
  dati: Record<string, unknown>,
): Promise<void> {
  await sql`
    insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
    values (${membroId}, ${entitaTipo}, ${entitaId}, ${azione}, ${sql.json(dati as never)})
  `;
}

app.post("/v1/siti", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const body = (await c.req.json().catch(() => null)) as {
      cliente_id?: string;
      nome?: string;
      scopo?: string;
      stato?: string;
      dominio_test?: string;
      dominio_live?: string;
    } | null;
    if (!body || !body.cliente_id || !body.nome) {
      return c.json(
        { ok: false, error: "cliente_id e nome obbligatori" },
        400,
        corsHeadersConsole(origin),
      );
    }
    const [sito] = await sql<{ id: string }[]>`
      insert into crm.siti (cliente_id, nome, scopo, stato, dominio_test, dominio_live)
      values (
        ${body.cliente_id}, ${body.nome},
        ${body.scopo ?? null},
        ${body.stato ?? "bozza"},
        ${body.dominio_test ?? null},
        ${body.dominio_live ?? null}
      )
      returning id
    `;
    await logEvento(sql, guard.membro.id, "sito", sito!.id, "creato", {
      nome: body.nome,
    });
    return c.json(
      { ok: true, id: sito!.id },
      201,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("post sito error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.post("/v1/siti/:id/moduli", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const sitoId = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as {
      nome?: string;
      descrizione?: string;
    } | null;
    if (!body || !body.nome) {
      return c.json(
        { ok: false, error: "nome obbligatorio" },
        400,
        corsHeadersConsole(origin),
      );
    }
    try {
      const [modulo] = await sql<{ id: string }[]>`
        insert into crm.moduli (sito_id, nome, descrizione, stato)
        values (${sitoId}, ${body.nome}, ${body.descrizione ?? null}, 'bozza')
        returning id
      `;
      await logEvento(sql, guard.membro.id, "modulo", modulo!.id, "creato", {
        nome: body.nome,
        sito_id: sitoId,
      });
      return c.json(
        { ok: true, id: modulo!.id },
        201,
        corsHeadersConsole(origin),
      );
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "23505") {
        return c.json(
          { ok: false, error: "esiste gia' un modulo con questo nome nel sito" },
          409,
          corsHeadersConsole(origin),
        );
      }
      throw err;
    }
  } catch (err) {
    console.error("post modulo error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.post("/v1/moduli/:id/versioni", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const moduloId = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as {
      campi?: unknown;
      consenso_privacy_testo?: string;
      consenso_privacy_versione?: string;
      consenso_marketing_testo?: string;
      consenso_marketing_versione?: string;
      richiede_maggiore_14?: boolean;
    } | null;
    if (
      !body ||
      !Array.isArray(body.campi) ||
      !body.consenso_privacy_testo ||
      !body.consenso_privacy_versione
    ) {
      return c.json(
        {
          ok: false,
          error:
            "campi (array), consenso_privacy_testo, consenso_privacy_versione obbligatori",
        },
        400,
        corsHeadersConsole(origin),
      );
    }
    const nuovaVersione = await sql.begin(async (tx) => {
      const [max] = await tx<{ max: number | null }[]>`
        select max(numero) as max from crm.moduli_versioni where modulo_id = ${moduloId}
      `;
      const prossimo = (max!.max ?? 0) + 1;
      const [v] = await tx<{ id: string; numero: number }[]>`
        insert into crm.moduli_versioni (
          modulo_id, numero, campi,
          consenso_privacy_testo, consenso_privacy_versione,
          consenso_marketing_testo, consenso_marketing_versione,
          richiede_maggiore_14, pubblicata_il
        ) values (
          ${moduloId}, ${prossimo}, ${sql.json(body.campi as never)},
          ${body.consenso_privacy_testo!}, ${body.consenso_privacy_versione!},
          ${body.consenso_marketing_testo ?? null},
          ${body.consenso_marketing_versione ?? null},
          ${body.richiede_maggiore_14 ?? false}, null
        )
        returning id, numero
      `;
      await tx`
        insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
        values (${guard.membro.id}, 'versione', ${v!.id}, 'creata',
                ${sql.json({ modulo_id: moduloId, numero: prossimo })})
      `;
      return v!;
    });
    return c.json(
      { ok: true, id: nuovaVersione.id, numero: nuovaVersione.numero },
      201,
      corsHeadersConsole(origin),
    );
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "23503") {
      return c.json(
        { ok: false, error: "modulo non trovato" },
        404,
        corsHeadersConsole(origin),
      );
    }
    console.error("post versione error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.post("/v1/moduli/:id/pubblica", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const moduloId = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as {
      versione_id?: string;
    } | null;
    if (!body || !body.versione_id) {
      return c.json(
        { ok: false, error: "versione_id obbligatorio" },
        400,
        corsHeadersConsole(origin),
      );
    }
    const [versione] = await sql<
      { id: string; modulo_id: string; richiede_maggiore_14: boolean }[]
    >`
      select id, modulo_id, richiede_maggiore_14
      from crm.moduli_versioni
      where id = ${body.versione_id}
    `;
    if (!versione || versione.modulo_id !== moduloId) {
      return c.json(
        { ok: false, error: "versione non appartiene al modulo" },
        404,
        corsHeadersConsole(origin),
      );
    }
    if (
      versione.richiede_maggiore_14 &&
      !guard.membro.ruoli.includes("approvatore")
    ) {
      return c.json(
        {
          ok: false,
          error:
            "serve il ruolo 'approvatore' per pubblicare moduli con flusso minori",
        },
        403,
        corsHeadersConsole(origin),
      );
    }
    await sql.begin(async (tx) => {
      await tx`
        update crm.moduli_versioni
        set pubblicata_il = coalesce(pubblicata_il, now())
        where id = ${versione.id} and pubblicata_il is null
      `;
      await tx`
        update crm.moduli
        set versione_attiva_id = ${versione.id}, stato = 'pubblicato'
        where id = ${moduloId}
      `;
      await tx`
        insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
        values (${guard.membro.id}, 'modulo', ${moduloId}, 'pubblicato',
                ${sql.json({ versione_id: versione.id })})
      `;
    });
    return c.json(
      { ok: true, id: versione.id },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("post pubblica error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.post("/v1/moduli/:id/chiavi", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const moduloId = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as {
      ambiente?: string;
      domini_ammessi?: string[];
    } | null;
    if (!body || (body.ambiente !== "test" && body.ambiente !== "live")) {
      return c.json(
        { ok: false, error: "ambiente deve essere 'test' o 'live'" },
        400,
        corsHeadersConsole(origin),
      );
    }
    const valore = genChiaveValore(body.ambiente);
    try {
      const [chiave] = await sql<{ id: string }[]>`
        insert into crm.chiavi (modulo_id, ambiente, valore, domini_ammessi, stato)
        values (${moduloId}, ${body.ambiente}, ${valore},
                ${body.domini_ammessi ?? []}, 'attiva')
        returning id
      `;
      await logEvento(sql, guard.membro.id, "chiave", chiave!.id, "creata", {
        modulo_id: moduloId,
        ambiente: body.ambiente,
      });
      return c.json(
        { ok: true, id: chiave!.id, valore },
        201,
        corsHeadersConsole(origin),
      );
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "23503") {
        return c.json(
          { ok: false, error: "modulo non trovato" },
          404,
          corsHeadersConsole(origin),
        );
      }
      throw err;
    }
  } catch (err) {
    console.error("post chiave error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.patch("/v1/chiavi/:id", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const id = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as {
      domini_ammessi?: string[];
      revoca?: boolean;
      motivo_revoca?: string;
    } | null;
    if (!body) {
      return c.json(
        { ok: false, error: "payload non JSON" },
        400,
        corsHeadersConsole(origin),
      );
    }

    const esito = await sql.begin(async (tx) => {
      const [vecchio] = await tx<{ stato: string; modulo_id: string }[]>`
        select stato, modulo_id from crm.chiavi where id = ${id}
      `;
      if (!vecchio) return null;
      let aggiornato = false;
      if (body.revoca === true && vecchio.stato !== "revocata") {
        await tx`
          update crm.chiavi
          set stato='revocata', revocata_il=now(), motivo_revoca=${body.motivo_revoca ?? null}
          where id = ${id}
        `;
        await tx`
          insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
          values (${guard.membro.id}, 'chiave', ${id}, 'revocata',
                  ${sql.json({ motivo: body.motivo_revoca ?? null })})
        `;
        aggiornato = true;
      }
      if (body.domini_ammessi !== undefined) {
        await tx`
          update crm.chiavi set domini_ammessi = ${body.domini_ammessi!} where id = ${id}
        `;
        await tx`
          insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
          values (${guard.membro.id}, 'chiave', ${id}, 'domini_aggiornati',
                  ${sql.json({ domini_ammessi: body.domini_ammessi })})
        `;
        aggiornato = true;
      }
      return { aggiornato };
    });

    if (esito === null) {
      return c.json(
        { ok: false, error: "chiave non trovata" },
        404,
        corsHeadersConsole(origin),
      );
    }
    if (!esito.aggiornato) {
      return c.json(
        { ok: false, error: "niente da aggiornare" },
        400,
        corsHeadersConsole(origin),
      );
    }
    return c.json({ ok: true, id }, 200, corsHeadersConsole(origin));
  } catch (err) {
    console.error("patch chiave error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Kit integrazione: invio e storico (stub mail; Resend in Fase 5 prod)
// ---------------------------------------------------------------------------

function componiCorpoKit(opts: {
  nome_destinatario?: string;
  modulo_nome: string;
  sito_nome: string;
  chiave: string;
  consenso_versione: string;
}): { oggetto: string; corpo: string } {
  const saluto = opts.nome_destinatario ? `Ciao ${opts.nome_destinatario},` : "Ciao,";
  return {
    oggetto: `Kit integrazione CRM: modulo "${opts.modulo_nome}" (${opts.sito_nome})`,
    corpo: [
      saluto,
      "",
      `trovi qui sotto il kit per integrare il modulo "${opts.modulo_nome}" nel sito ${opts.sito_nome}.`,
      "",
      "Endpoint:          POST https://<api-del-crm>/v1/submit",
      `Chiave di test:    ${opts.chiave}`,
      `ID versione:       ${opts.consenso_versione}`,
      "",
      "Snippet JS: vedi docs/riferimento/snippet-landing.md.",
      "",
      "La chiave sopra e' sola scrittura e vive in chiaro nel codice del sito,",
      "non e' un segreto. La chiave di produzione (pub_live_...) ti arrivera' quando",
      "il modulo sara' testato e pronto a essere pubblicato.",
      "",
      "Buon lavoro,",
      "Edoomark",
    ].join("\n"),
  };
}

app.post("/v1/moduli/:id/invia-kit", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const moduloId = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as {
      email_destinatario?: string;
      nome_destinatario?: string;
    } | null;
    if (!body || !body.email_destinatario) {
      return c.json(
        { ok: false, error: "email_destinatario obbligatorio" },
        400,
        corsHeadersConsole(origin),
      );
    }

    // Risolve modulo + sito + chiave test attiva + versione
    const [info] = await sql<
      {
        modulo_nome: string;
        sito_nome: string;
        versione_id: string | null;
        consenso_versione: string | null;
        chiave_id: string | null;
        chiave_valore: string | null;
      }[]
    >`
      select m.nome as modulo_nome, s.nome as sito_nome,
             v.id as versione_id, v.consenso_privacy_versione as consenso_versione,
             k.id as chiave_id, k.valore as chiave_valore
      from crm.moduli m
      join crm.siti s on s.id = m.sito_id
      left join crm.moduli_versioni v on v.id = m.versione_attiva_id
      left join lateral (
        select id, valore from crm.chiavi
        where modulo_id = m.id and ambiente='test' and stato='attiva'
        order by creato_il desc limit 1
      ) k on true
      where m.id = ${moduloId} and m.eliminato_il is null
      limit 1
    `;
    if (!info) {
      return c.json(
        { ok: false, error: "modulo non trovato" },
        404,
        corsHeadersConsole(origin),
      );
    }
    if (!info.chiave_valore || !info.consenso_versione) {
      return c.json(
        {
          ok: false,
          error:
            "il modulo non ha una chiave test attiva o una versione attiva: crealo prima",
        },
        409,
        corsHeadersConsole(origin),
      );
    }

    const { oggetto, corpo } = componiCorpoKit({
      ...(body.nome_destinatario !== undefined
        ? { nome_destinatario: body.nome_destinatario }
        : {}),
      modulo_nome: info.modulo_nome,
      sito_nome: info.sito_nome,
      chiave: info.chiave_valore!,
      consenso_versione: info.consenso_versione!,
    });

    // STUB: fase 5 prod → Resend. Per ora logga e segna 'simulato'.
    console.log(
      "[kit-stub] invio simulato a " +
        body.email_destinatario +
        " — oggetto: " +
        oggetto,
    );

    const [kit] = await sql.begin(async (tx) => {
      const r = await tx<{ id: string }[]>`
        insert into crm.kit_inviati (
          modulo_id, versione_id, chiave_id,
          email_destinatario, nome_destinatario,
          oggetto, corpo, esito
        ) values (
          ${moduloId}, ${info.versione_id}, ${info.chiave_id},
          ${body.email_destinatario!}, ${body.nome_destinatario ?? null},
          ${oggetto}, ${corpo}, 'simulato'
        )
        returning id
      `;
      await tx`
        insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
        values (${guard.membro.id}, 'kit', ${r[0]!.id}, 'inviato_simulato',
                ${sql.json({
                  modulo_id: moduloId,
                  email_destinatario: body.email_destinatario,
                })})
      `;
      return [r[0]!];
    });

    return c.json(
      { ok: true, id: kit!.id, esito: "simulato" },
      201,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("post invia-kit error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.get("/v1/moduli/:id/kit", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const moduloId = c.req.param("id");
    const righe = await sql<
      {
        id: string;
        email_destinatario: string;
        nome_destinatario: string | null;
        oggetto: string;
        esito: string;
        creato_il: Date;
      }[]
    >`
      select id, email_destinatario, nome_destinatario, oggetto, esito, creato_il
      from crm.kit_inviati
      where modulo_id = ${moduloId}
      order by creato_il desc
      limit 50
    `;
    return c.json(
      {
        ok: true,
        kit: righe.map((r) => ({
          id: r.id,
          email_destinatario: r.email_destinatario,
          nome_destinatario: r.nome_destinatario,
          oggetto: r.oggetto,
          esito: r.esito,
          creato_il: r.creato_il.toISOString(),
        })),
      },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get kit error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Policy privacy — gestione versioni (D5 opzione A, DECISIONI 2026-10-26)
// ---------------------------------------------------------------------------

const NOMI_POLICY = ["privacy", "termini"] as const;
type NomePolicy = (typeof NOMI_POLICY)[number];

// Endpoint pubblico: nessun auth. Serve a mostrare la policy sulla landing.
app.options("/v1/policy/:nome", (c) => {
  return new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": c.req.header("Origin") || "*",
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Max-Age": "86400",
      "Vary": "Origin",
    },
  });
});

app.get("/v1/policy/:nome", async (c) => {
  const origin = c.req.header("Origin") || "";
  const nome = c.req.param("nome");
  if (!(NOMI_POLICY as readonly string[]).includes(nome)) {
    return c.json(
      { ok: false, error: "policy non trovata" },
      404,
      corsHeaders(origin),
    );
  }
  const sql = postgres(c.env.DATABASE_URL, { max: 1, prepare: false });
  try {
    const [row] = await sql<
      {
        numero: number;
        testo: string;
        pubblicata_il: Date;
      }[]
    >`
      select numero, testo, pubblicata_il
      from crm.policy_versioni
      where nome = ${nome} and pubblicata_il is not null
      order by pubblicata_il desc
      limit 1
    `;
    if (!row) {
      return c.json(
        { ok: false, error: "nessuna versione pubblicata" },
        404,
        corsHeaders(origin),
      );
    }
    return c.json(
      {
        ok: true,
        nome,
        numero: row.numero,
        testo: row.testo,
        pubblicata_il: row.pubblicata_il.toISOString(),
      },
      200,
      corsHeaders(origin),
    );
  } catch (err) {
    console.error("get policy error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeaders(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.get("/v1/policies", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const righe = await sql<
      {
        id: string;
        nome: string;
        numero: number;
        testo: string;
        note_modifiche: string | null;
        pubblicata_il: Date | null;
        creato_il: Date;
      }[]
    >`
      select id, nome, numero, testo, note_modifiche, pubblicata_il, creato_il
      from crm.policy_versioni
      order by nome, numero desc
    `;
    return c.json(
      {
        ok: true,
        versioni: righe.map((r) => ({
          id: r.id,
          nome: r.nome,
          numero: r.numero,
          testo: r.testo,
          note_modifiche: r.note_modifiche,
          pubblicata_il: r.pubblicata_il?.toISOString() ?? null,
          creato_il: r.creato_il.toISOString(),
        })),
      },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get policies error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.post("/v1/policies", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const body = (await c.req.json().catch(() => null)) as {
      nome?: string;
      testo?: string;
      note_modifiche?: string;
      pubblica_subito?: boolean;
    } | null;
    if (
      !body ||
      !body.nome ||
      !body.testo ||
      !(NOMI_POLICY as readonly string[]).includes(body.nome)
    ) {
      return c.json(
        { ok: false, error: "nome (privacy|termini) e testo obbligatori" },
        400,
        corsHeadersConsole(origin),
      );
    }
    const nuovaVersione = await sql.begin(async (tx) => {
      const [max] = await tx<{ max: number | null }[]>`
        select max(numero) as max from crm.policy_versioni where nome = ${body.nome!}
      `;
      const prossimo = (max!.max ?? 0) + 1;
      const [row] = await tx<{ id: string; numero: number }[]>`
        insert into crm.policy_versioni (nome, numero, testo, note_modifiche, pubblicata_il)
        values (
          ${body.nome!}, ${prossimo},
          ${body.testo!}, ${body.note_modifiche ?? null},
          ${body.pubblica_subito ? sql`now()` : null}
        )
        returning id, numero
      `;
      await tx`
        insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
        values (${guard.membro.id}, 'policy', ${row!.id},
                ${body.pubblica_subito ? "policy_pubblicata" : "policy_creata"},
                ${sql.json({ nome: body.nome, numero: prossimo })})
      `;
      return row!;
    });
    return c.json(
      { ok: true, id: nuovaVersione.id, numero: nuovaVersione.numero },
      201,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("post policy error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

// ---------------------------------------------------------------------------
// Membri console (gating). user_id null = onboarding pending.
// ---------------------------------------------------------------------------

const RUOLI_VALIDI = ["sviluppo", "marketing", "approvatore"] as const;

app.get("/v1/membri", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const righe = await sql<
      {
        id: string;
        user_id: string | null;
        email: string;
        nome: string | null;
        ruoli: string[];
        stato: string;
        creato_il: Date;
      }[]
    >`
      select id, user_id, email, nome, ruoli, stato, creato_il
      from crm.membri
      where eliminato_il is null
      order by stato, email
    `;
    return c.json(
      {
        ok: true,
        membri: righe.map((r) => ({
          id: r.id,
          user_id: r.user_id,
          email: r.email,
          nome: r.nome,
          ruoli: r.ruoli,
          stato: r.stato,
          creato_il: r.creato_il.toISOString(),
          onboarding_pending: r.user_id === null,
        })),
      },
      200,
      corsHeadersConsole(origin),
    );
  } catch (err) {
    console.error("get membri error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.post("/v1/membri", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const body = (await c.req.json().catch(() => null)) as {
      email?: string;
      nome?: string;
      ruoli?: string[];
    } | null;
    if (!body || !body.email || !Array.isArray(body.ruoli)) {
      return c.json(
        { ok: false, error: "email e ruoli obbligatori" },
        400,
        corsHeadersConsole(origin),
      );
    }
    if (
      body.ruoli.some((r) => !(RUOLI_VALIDI as readonly string[]).includes(r))
    ) {
      return c.json(
        { ok: false, error: "ruoli invalidi" },
        400,
        corsHeadersConsole(origin),
      );
    }
    try {
      const [m] = await sql<{ id: string }[]>`
        insert into crm.membri (user_id, email, nome, ruoli, stato)
        values (null, ${body.email.toLowerCase()}, ${body.nome ?? null}, ${body.ruoli}, 'attivo')
        returning id
      `;
      await logEvento(sql, guard.membro.id, "membro", m!.id, "creato", {
        email: body.email.toLowerCase(),
        ruoli: body.ruoli,
      });
      return c.json(
        { ok: true, id: m!.id },
        201,
        corsHeadersConsole(origin),
      );
    } catch (err: unknown) {
      const code = (err as { code?: string }).code;
      if (code === "23505") {
        return c.json(
          { ok: false, error: "email gia' registrata" },
          409,
          corsHeadersConsole(origin),
        );
      }
      throw err;
    }
  } catch (err) {
    console.error("post membro error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

app.patch("/v1/membri/:id", async (c) => {
  const origin = c.req.header("Origin") || "";
  const guard = await autorizzaConsole(c);
  if (!guard.ok) {
    return c.json(
      { ok: false, error: guard.error },
      guard.status,
      corsHeadersConsole(origin),
    );
  }
  const sql = guard.sql;
  try {
    const id = c.req.param("id");
    const body = (await c.req.json().catch(() => null)) as {
      stato?: string;
      ruoli?: string[];
      nome?: string;
    } | null;
    if (!body) {
      return c.json(
        { ok: false, error: "payload non JSON" },
        400,
        corsHeadersConsole(origin),
      );
    }
    if (
      body.stato !== undefined &&
      body.stato !== "attivo" &&
      body.stato !== "sospeso" &&
      body.stato !== "rimosso"
    ) {
      return c.json(
        { ok: false, error: "stato invalido" },
        400,
        corsHeadersConsole(origin),
      );
    }
    if (
      body.ruoli !== undefined &&
      body.ruoli.some((r) => !(RUOLI_VALIDI as readonly string[]).includes(r))
    ) {
      return c.json(
        { ok: false, error: "ruoli invalidi" },
        400,
        corsHeadersConsole(origin),
      );
    }
    // Policy: non puoi auto-cambiare stato (sospendi te stesso ti farebbe
    // uscire e non potresti riattivarti).
    if (id === guard.membro.id && body.stato && body.stato !== "attivo") {
      return c.json(
        { ok: false, error: "non puoi sospendere/rimuovere te stesso" },
        409,
        corsHeadersConsole(origin),
      );
    }

    const esito = await sql.begin(async (tx) => {
      const [vecchio] = await tx<
        { stato: string; ruoli: string[]; nome: string | null }[]
      >`
        select stato, ruoli, nome from crm.membri where id = ${id} and eliminato_il is null
      `;
      if (!vecchio) return null;

      await tx`
        update crm.membri
        set stato = coalesce(${body.stato ?? null}, stato),
            ruoli = case when ${body.ruoli !== undefined} then ${body.ruoli ?? []}::text[] else ruoli end,
            nome = case when ${body.nome !== undefined} then ${body.nome ?? null} else nome end,
            eliminato_il = case when ${body.stato === "rimosso"} then now() else eliminato_il end
        where id = ${id}
      `;
      if (body.stato && body.stato !== vecchio.stato) {
        await tx`
          insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
          values (${guard.membro.id}, 'membro', ${id}, 'cambio_stato',
                  ${sql.json({ stato_vecchio: vecchio.stato, stato_nuovo: body.stato })})
        `;
      }
      if (
        body.ruoli &&
        JSON.stringify([...body.ruoli].sort()) !==
          JSON.stringify([...vecchio.ruoli].sort())
      ) {
        await tx`
          insert into crm.eventi (membro_id, entita_tipo, entita_id, azione, dati)
          values (${guard.membro.id}, 'membro', ${id}, 'ruoli_aggiornati',
                  ${sql.json({ ruoli_vecchi: vecchio.ruoli, ruoli_nuovi: body.ruoli })})
        `;
      }
      return vecchio;
    });

    if (!esito) {
      return c.json(
        { ok: false, error: "membro non trovato" },
        404,
        corsHeadersConsole(origin),
      );
    }
    return c.json({ ok: true, id }, 200, corsHeadersConsole(origin));
  } catch (err) {
    console.error("patch membro error", err);
    return c.json(
      { ok: false, error: "errore interno" },
      500,
      corsHeadersConsole(origin),
    );
  } finally {
    await sql.end({ timeout: 5 }).catch(() => undefined);
  }
});

export default app;
