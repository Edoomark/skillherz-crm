// Test minimali di `inviaForm`. Verifichiamo quello che e' facile sbagliare
// quando si tocca il file: headers obbligatori, mai-throw per errori HTTP,
// timeout, risposta non JSON. Nessun test fa rete reale: `fetch` e' mockato
// per modulo.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inviaForm } from "./index";

const endpoint = "https://api.example.com/v1/submit";
const chiave = "pub_test_abc123";

function rispostaJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("inviaForm", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("POSTa al endpoint con headers X-CRM-Key, Content-Type text/plain, keepalive", async () => {
    fetchMock.mockResolvedValueOnce(
      rispostaJson({ ok: true, titolo: "Grazie!", messaggio: "ok" }),
    );

    await inviaForm({ email: "test@example.com" }, { endpoint, chiave });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe(endpoint);
    expect(init.method).toBe("POST");
    expect(init.headers["X-CRM-Key"]).toBe(chiave);
    expect(init.headers["Content-Type"]).toBe("text/plain;charset=utf-8");
    expect(init.keepalive).toBe(true);
    expect(JSON.parse(init.body as string)).toEqual({
      email: "test@example.com",
    });
  });

  it("ritorna la risposta ok cosi' come arriva", async () => {
    fetchMock.mockResolvedValueOnce(
      rispostaJson({ ok: true, titolo: "Grazie!", messaggio: "ricevuto" }),
    );

    const r = await inviaForm({}, { endpoint, chiave });

    expect(r).toEqual({ ok: true, titolo: "Grazie!", messaggio: "ricevuto" });
  });

  it("ritorna la risposta errore cosi' come arriva anche con status 4xx", async () => {
    fetchMock.mockResolvedValueOnce(
      rispostaJson({ ok: false, error: "versione del consenso non valida" }, 400),
    );

    const r = await inviaForm({}, { endpoint, chiave });

    expect(r).toEqual({ ok: false, error: "versione del consenso non valida" });
  });

  it("non lancia quando fetch rigetta: ritorna error di rete", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    const r = await inviaForm({}, { endpoint, chiave });

    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("rete non disponibile");
  });

  it("rispetta il timeout e ritorna error 'timeout' quando scade", async () => {
    fetchMock.mockImplementationOnce((_url, init: RequestInit) => {
      return new Promise((_, reject) => {
        init.signal?.addEventListener("abort", () => {
          const e = new Error("aborted");
          e.name = "AbortError";
          reject(e);
        });
      });
    });

    const r = await inviaForm({}, { endpoint, chiave, timeoutMs: 10 });

    expect(r).toEqual({ ok: false, error: "timeout" });
  });

  it("quando la risposta non e' JSON, ritorna error leggibile con lo status", async () => {
    fetchMock.mockResolvedValueOnce(
      new Response("<html>502</html>", { status: 502 }),
    );

    const r = await inviaForm({}, { endpoint, chiave });

    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.error).toContain("non JSON");
      expect(r.error).toContain("502");
    }
  });

  it("quando il JSON ha forma inattesa, ritorna error 'risposta inattesa'", async () => {
    fetchMock.mockResolvedValueOnce(rispostaJson({ foo: "bar" }));

    const r = await inviaForm({}, { endpoint, chiave });

    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain("inattesa");
  });
});
