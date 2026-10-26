// SDK CRM — da attaccare alle landing e ai siti dei clienti.
//
// Obiettivo: fornire `inviaForm(payload, opts)` che POSTa a `/v1/submit`
// dell'API CRM usando una chiave pubblica sola scrittura. Deve girare nel
// browser (fetch nativo), su Cloudflare Workers, in Node >= 20.
//
// Zero dipendenze di runtime. Non importa Zod ne' `@skillherz-crm/schemi`:
// la validazione dei campi la fa l'API, lato SDK accettiamo qualunque oggetto
// serializzabile. Il bundle target per le landing resta < 2 KB.
//
// Fase 1 (convivenza con Apps Script, vedi docs/riferimento/convivenza-landing.md):
// l'SDK NON gestisce il feedback utente — e' *fire-and-forget*. La landing
// continua a mostrare la risposta del vecchio endpoint. Se il CRM e' giu',
// lento, o risponde errore, l'utente non se ne accorge: logghiamo in
// `console.warn` per il controllo di coincidenza dati.

export const versionePacchetto = "0.0.1";

/** Payload libero: lo valida l'API, non l'SDK. */
export type PayloadInvio = Record<string, unknown>;

export type OpzioniInvio = {
  /** URL completo dell'endpoint, es. `https://api.crm.edoomark.com/v1/submit`. */
  endpoint: string;
  /** Chiave pubblica `pub_live_...` o `pub_test_...` dal kit di integrazione. */
  chiave: string;
  /** Timeout di rete in millisecondi. Default 8000. */
  timeoutMs?: number;
};

export type RispostaOk = {
  ok: true;
  titolo: string;
  messaggio: string;
};

export type RispostaErrore = {
  ok: false;
  error: string;
};

export type RispostaInvio = RispostaOk | RispostaErrore;

/**
 * Invia il payload al CRM. Non lancia mai: in caso di errore di rete, timeout,
 * risposta non JSON o status HTTP != 2xx, ritorna `{ok: false, error}` cosi'
 * che la landing possa ignorare il risultato senza try/catch.
 *
 * Usa `Content-Type: text/plain;charset=utf-8` per evitare la preflight CORS
 * (stesso trucco del vecchio Apps Script). `keepalive: true` permette alla
 * richiesta di sopravvivere alla navigazione via dalla pagina.
 */
export async function inviaForm(
  payload: PayloadInvio,
  opts: OpzioniInvio,
): Promise<RispostaInvio> {
  const timeoutMs = opts.timeoutMs ?? 8000;

  let corpo: string;
  try {
    corpo = JSON.stringify(payload);
  } catch (err) {
    return {
      ok: false,
      error: "payload non serializzabile: " + descriviErrore(err),
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let risposta: Response;
  try {
    risposta = await fetch(opts.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "text/plain;charset=utf-8",
        "X-CRM-Key": opts.chiave,
      },
      body: corpo,
      keepalive: true,
      signal: controller.signal,
      credentials: "omit",
      mode: "cors",
    });
  } catch (err) {
    clearTimeout(timer);
    const nome = (err as { name?: string } | null)?.name;
    if (nome === "AbortError") {
      return { ok: false, error: "timeout" };
    }
    return { ok: false, error: "rete non disponibile: " + descriviErrore(err) };
  }
  clearTimeout(timer);

  let json: unknown;
  try {
    json = await risposta.json();
  } catch {
    return {
      ok: false,
      error: "risposta non JSON (status " + risposta.status + ")",
    };
  }

  if (eRispostaValida(json)) {
    return json;
  }

  return {
    ok: false,
    error: "risposta inattesa (status " + risposta.status + ")",
  };
}

function eRispostaValida(x: unknown): x is RispostaInvio {
  if (typeof x !== "object" || x === null) return false;
  const obj = x as Record<string, unknown>;
  if (obj.ok === true) {
    return typeof obj.titolo === "string" && typeof obj.messaggio === "string";
  }
  if (obj.ok === false) {
    return typeof obj.error === "string";
  }
  return false;
}

function descriviErrore(err: unknown): string {
  if (err instanceof Error) return err.message;
  return String(err);
}
