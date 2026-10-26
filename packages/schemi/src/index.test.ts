// Test di `SchemaPayloadInvio` e `separaDatiSpecifici`. Nessuna fetch, nessun DB:
// qui ci interessa solo il contratto Zod + il taglio dei campi noti.
//
// Perche' testare questi: la coercizione `"si" | "sì" | "no" | "" → boolean` e'
// la logica che oggi fa la differenza tra "consenso dato" e "consenso rifiutato"
// — un bug qui si vede solo dopo che l'invio e' gia' in `crm.invii`.
// `separaDatiSpecifici` e' l'unico punto che decide cosa finisce in colonna
// tipizzata e cosa in `dati_specifici jsonb`: romperlo = perdere campi silenziosamente.

import { describe, expect, it } from "vitest";
import {
  CAMPI_NOTI,
  SchemaConsensoSiNo,
  SchemaPayloadInvio,
  separaDatiSpecifici,
} from "./index";

describe("SchemaConsensoSiNo", () => {
  it("mappa 'si' e 'sì' a true", () => {
    expect(SchemaConsensoSiNo.parse("si")).toBe(true);
    expect(SchemaConsensoSiNo.parse("sì")).toBe(true);
  });

  it("mappa 'no' e '' a false", () => {
    expect(SchemaConsensoSiNo.parse("no")).toBe(false);
    expect(SchemaConsensoSiNo.parse("")).toBe(false);
  });

  it("rifiuta altri valori (anche 'SI' maiuscolo o 'yes')", () => {
    expect(() => SchemaConsensoSiNo.parse("SI")).toThrow();
    expect(() => SchemaConsensoSiNo.parse("yes")).toThrow();
    expect(() => SchemaConsensoSiNo.parse(true)).toThrow();
  });
});

describe("SchemaPayloadInvio", () => {
  const payloadMinimo = {
    consenso_privacy: "si",
    consenso_versione: "v1-orient-20261026",
  };

  it("accetta il payload minimo e trasforma i consensi in boolean", () => {
    const r = SchemaPayloadInvio.parse(payloadMinimo);
    expect(r.consenso_privacy).toBe(true);
    expect(r.consenso_versione).toBe("v1-orient-20261026");
  });

  it("rifiuta se manca `consenso_versione`", () => {
    const r = SchemaPayloadInvio.safeParse({ consenso_privacy: "si" });
    expect(r.success).toBe(false);
  });

  it("normalizza email in lowercase e trim", () => {
    const r = SchemaPayloadInvio.parse({
      ...payloadMinimo,
      email: "  Test@Example.COM ",
    });
    expect(r.email).toBe("test@example.com");
  });

  it("rifiuta email non valide", () => {
    const r = SchemaPayloadInvio.safeParse({
      ...payloadMinimo,
      email: "non-una-email",
    });
    expect(r.success).toBe(false);
  });

  it("coerce `secondi` da stringa a numero", () => {
    const r = SchemaPayloadInvio.parse({ ...payloadMinimo, secondi: "42" });
    expect(r.secondi).toBe(42);
  });

  it("passa attraverso campi non elencati (passthrough)", () => {
    const r = SchemaPayloadInvio.parse({
      ...payloadMinimo,
      azienda: "Acme",
      ruolo: "CTO",
    });
    expect((r as Record<string, unknown>).azienda).toBe("Acme");
    expect((r as Record<string, unknown>).ruolo).toBe("CTO");
  });

  it("accetta honeypot `sito_web` vuoto o assente", () => {
    expect(
      SchemaPayloadInvio.parse({ ...payloadMinimo, sito_web: "" }).sito_web,
    ).toBe("");
    expect(SchemaPayloadInvio.parse(payloadMinimo).sito_web).toBeUndefined();
  });
});

describe("separaDatiSpecifici", () => {
  it("mantiene i campi noti fuori e sposta solo gli altri", () => {
    const specifici = separaDatiSpecifici({
      email: "a@b.it",
      nome: "Mario",
      azienda: "Acme",
      ruolo: "CTO",
      dipendenti: 42,
    });
    expect(specifici).toEqual({ azienda: "Acme", ruolo: "CTO", dipendenti: 42 });
  });

  it("scarta valori undefined, null e stringa vuota", () => {
    const specifici = separaDatiSpecifici({
      azienda: "Acme",
      ruolo: null,
      note: undefined,
      extra: "",
    });
    expect(specifici).toEqual({ azienda: "Acme" });
  });

  it("ritorna {} se tutti i campi sono noti", () => {
    const specifici = separaDatiSpecifici({
      email: "a@b.it",
      consenso_privacy: true,
      consenso_versione: "v1",
    });
    expect(specifici).toEqual({});
  });

  it("include tutti i campi del contratto in CAMPI_NOTI", () => {
    // Difesa contro il drift: se aggiungo un campo in SchemaPayloadInvio ma
    // dimentico CAMPI_NOTI, questo test non lo coglie direttamente — ma almeno
    // documenta la lista attesa oggi.
    expect(CAMPI_NOTI.has("consenso_privacy")).toBe(true);
    expect(CAMPI_NOTI.has("sito_web")).toBe(true);
    expect(CAMPI_NOTI.has("emailGenitore")).toBe(true);
    expect(CAMPI_NOTI.has("utm_campaign")).toBe(true);
    expect(CAMPI_NOTI.has("azienda")).toBe(false);
  });
});
