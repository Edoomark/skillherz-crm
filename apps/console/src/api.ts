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
};

export type RispostaListaInvii = {
  ok: true;
  righe: RigaInvio[];
  totale: number;
  limit: number;
  offset: number;
};
