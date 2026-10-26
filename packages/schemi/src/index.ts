// Pacchetto `schemi` — definizioni Zod condivise tra API, SDK e console.
// Fonte unica di validazione per il payload degli invii dei form.

import { z } from "zod";

/**
 * Il vecchio sistema (Apps Script) accetta i consensi come stringhe italiane:
 * "si" / "sì" / "no". Per compatibilita' con il payload che oggi arriva dalle
 * landing, lo manteniamo e lo trasformiamo in boolean subito dopo il parsing.
 */
export const SchemaConsensoSiNo = z
  .union([z.literal("si"), z.literal("sì"), z.literal("no"), z.literal("")])
  .transform((v) => v === "si" || v === "sì");

/**
 * Payload JSON che la landing manda al nuovo endpoint `/v1/submit`.
 * I campi noti vengono validati; il resto (azienda, ruolo, classe, citta,
 * interesse, anno, dipendenti, ecc.) passa tramite `passthrough` e verra'
 * separato dall'API in `crm.invii.dati_specifici`.
 *
 * Differenze rispetto al vecchio payload Apps Script:
 *   - `consenso_versione` e' nuovo: identifica il testo di consenso mostrato
 *     all'utente (CONTESTO sez. 2 punto 7). Senza, l'API rifiuta.
 *   - gli altri nomi sono quelli attuali (snake_case e camelCase misti perche'
 *     la landing li usa cosi' oggi: `emailGenitore`, `maggiore14`).
 */
export const SchemaPayloadInvio = z
  .object({
    consenso_privacy: SchemaConsensoSiNo,
    consenso_versione: z.string().min(1, "consenso_versione mancante"),

    // Honeypot: campo nascosto che deve restare vuoto. Se un bot lo compila,
    // l'invio viene marcato spam dall'API — qui non alziamo errore per non
    // dare segnali al bot: la logica sta nel handler.
    sito_web: z.string().optional(),

    // Campi comuni (tutti opzionali: l'obbligatorieta' effettiva dipende dal
    // modulo, che la applica contro `moduli_versioni.campi`).
    nome: z.string().trim().max(200).optional(),
    cognome: z.string().trim().max(200).optional(),
    email: z.string().trim().toLowerCase().email().max(320).optional(),
    telefono: z.string().trim().max(50).optional(),
    consenso_marketing: SchemaConsensoSiNo.optional(),

    // Minori (solo per il modulo `studenti`)
    maggiore14: SchemaConsensoSiNo.optional(),
    emailGenitore: z.string().trim().toLowerCase().email().max(320).optional(),

    // Tracking
    campagna: z.string().trim().max(200).optional(),
    pagina: z.string().trim().max(2000).optional(),
    utm_source: z.string().trim().max(200).optional(),
    utm_medium: z.string().trim().max(200).optional(),
    utm_campaign: z.string().trim().max(200).optional(),

    // Antispam
    secondi: z.coerce.number().int().nonnegative().max(86400).optional(),
  })
  .passthrough();

export type PayloadInvio = z.infer<typeof SchemaPayloadInvio>;

/**
 * I campi "noti" che hanno una colonna dedicata in `crm.invii`. Tutto il resto
 * del payload finisce in `dati_specifici jsonb`.
 */
export const CAMPI_NOTI = new Set<string>([
  "consenso_privacy",
  "consenso_versione",
  "sito_web",
  "nome",
  "cognome",
  "email",
  "telefono",
  "consenso_marketing",
  "maggiore14",
  "emailGenitore",
  "campagna",
  "pagina",
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "secondi",
]);

/**
 * Separa i campi noti da quelli specifici del modulo, restituiti come JSON
 * da salvare in `crm.invii.dati_specifici`.
 */
export function separaDatiSpecifici(
  payload: Record<string, unknown>,
): Record<string, unknown> {
  const specifici: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    if (!CAMPI_NOTI.has(k) && v !== undefined && v !== null && v !== "") {
      specifici[k] = v;
    }
  }
  return specifici;
}
