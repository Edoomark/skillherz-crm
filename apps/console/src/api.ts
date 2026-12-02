import { supabase } from "./supabase";

const BASE = import.meta.env.VITE_API_URL ?? "";

async function headers(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token
    ? { "Content-Type": "application/json", Authorization: "Bearer " + token }
    : { "Content-Type": "application/json" };
}

export async function apiGet<T>(path: string): Promise<T> {
  const r = await fetch(BASE + path, { headers: await headers() });
  if (!r.ok) {
    const errBody = (await r.json().catch(() => ({ error: "errore" }))) as {
      error?: string;
    };
    throw new ApiError(r.status, errBody.error ?? "errore");
  }
  return (await r.json()) as T;
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(BASE + path, {
    method: "PATCH",
    headers: await headers(),
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const errBody = (await r.json().catch(() => ({ error: "errore" }))) as {
      error?: string;
    };
    throw new ApiError(r.status, errBody.error ?? "errore");
  }
  return (await r.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const r = await fetch(BASE + path, {
    method: "POST",
    headers: await headers(),
    body: JSON.stringify(body),
  });
  if (!r.ok) {
    const errBody = (await r.json().catch(() => ({ error: "errore" }))) as {
      error?: string;
    };
    throw new ApiError(r.status, errBody.error ?? "errore");
  }
  return (await r.json()) as T;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export type Membro = {
  ok: true;
  id: string;
  email: string;
  nome: string | null;
  ruoli: string[];
};

export type StatoInvio =
  | "nuovo"
  | "contattato"
  | "archiviato"
  | "spam"
  | "in_attesa_consenso"
  | "consenso_rifiutato";

export type RigaInvio = {
  id: string;
  creato_il: string;
  stato: StatoInvio;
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
  pii_riservate: boolean;
  dati_specifici: Record<string, unknown>;
};

export type RispostaListaInvii = {
  ok: true;
  righe: RigaInvio[];
  totale: number;
  limit: number;
  offset: number;
};

export type InvioDettaglio = {
  id: string;
  creato_il: string;
  aggiornato_il: string;
  stato: StatoInvio;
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
  pii_riservate: boolean;
};

export type ConsensoMinore = {
  esito: "in_attesa" | "accettato" | "rifiutato" | "scaduto";
  scadenza_il: string;
  risposto_il: string | null;
  email_genitore: string;
  scaduto: boolean;
};

export type RispostaDettaglioInvio = {
  ok: true;
  invio: InvioDettaglio;
  consenso: ConsensoMinore | null;
};

export type EventoInvio = {
  id: string;
  creato_il: string;
  azione: string;
  dati: Record<string, unknown>;
  membro_nome: string | null;
  membro_email: string | null;
};

export type RispostaEventi = {
  ok: true;
  eventi: EventoInvio[];
};

export type ModuloSito = {
  id: string;
  nome: string;
  stato: "bozza" | "pubblicato" | "archiviato";
  versione_attiva_numero: number | null;
  richiede_maggiore_14: boolean;
};

export type Sito = {
  id: string;
  nome: string;
  stato: string;
  dominio_live: string | null;
  cliente_id: string;
  cliente_nome: string;
  moduli: ModuloSito[];
};

export type RispostaSiti = { ok: true; siti: Sito[] };

export type CampoVersione = {
  nome: string;
  tipo: string;
  obbligatorio: boolean;
};

export type VersioneModulo = {
  id: string;
  numero: number;
  campi: CampoVersione[];
  consenso_privacy_testo: string;
  consenso_privacy_versione: string;
  consenso_marketing_testo: string | null;
  consenso_marketing_versione: string | null;
  richiede_maggiore_14: boolean;
  pubblicata_il: string | null;
  creato_il: string;
  attiva: boolean;
};

export type ChiaveModulo = {
  id: string;
  ambiente: "test" | "live";
  valore: string;
  domini_ammessi: string[];
  stato: "attiva" | "revocata";
  revocata_il: string | null;
  motivo_revoca: string | null;
  creato_il: string;
};

export type RispostaDettaglioModulo = {
  ok: true;
  modulo: {
    id: string;
    nome: string;
    descrizione: string | null;
    stato: string;
    versione_attiva_id: string | null;
    sito_id: string;
    sito_nome: string;
    cliente_id: string;
    cliente_nome: string;
  };
  versioni: VersioneModulo[];
  chiavi: ChiaveModulo[];
  statistiche: { totale_invii: number };
};

export type PolicyVersione = {
  id: string;
  nome: "privacy" | "termini";
  numero: number;
  testo: string;
  note_modifiche: string | null;
  pubblicata_il: string | null;
  creato_il: string;
};

export type RispostaPolicies = { ok: true; versioni: PolicyVersione[] };

export type Cliente = {
  id: string;
  nome: string;
  ruolo_privacy: "titolare" | "responsabile";
  riferimento_accordo: string | null;
  note: string | null;
  creato_il: string;
  totale_siti: number;
};

export type RispostaClienti = { ok: true; clienti: Cliente[] };

export type MembroRow = {
  id: string;
  user_id: string | null;
  email: string;
  nome: string | null;
  ruoli: string[];
  stato: "attivo" | "sospeso" | "rimosso";
  creato_il: string;
  onboarding_pending: boolean;
};

export type RispostaMembri = { ok: true; membri: MembroRow[] };

export type KitInviato = {
  id: string;
  email_destinatario: string;
  nome_destinatario: string | null;
  oggetto: string;
  esito: "simulato" | "inviato" | "errore";
  creato_il: string;
};

export type RispostaKit = { ok: true; kit: KitInviato[] };
