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
