import { useState, type FormEvent } from "react";
import { supabase } from "../supabase";

export function Login(): JSX.Element {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errore, setErrore] = useState<string | null>(null);
  const [inCorso, setInCorso] = useState(false);

  async function submit(e: FormEvent): Promise<void> {
    e.preventDefault();
    setErrore(null);
    setInCorso(true);
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });
    setInCorso(false);
    if (error) {
      setErrore(error.message);
    }
    // Se login OK, il listener onAuthStateChange in App.tsx cambia schermata.
  }

  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <form
        onSubmit={submit}
        className="w-full max-w-sm bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4"
      >
        <div>
          <h1 className="text-xl font-semibold">Console CRM</h1>
          <p className="text-sm text-slate-500">Edoomark - accesso operatori</p>
        </div>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Email</span>
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-slate-500"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Password</span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:border-slate-500"
          />
        </label>

        {errore && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {errore}
          </div>
        )}

        <button
          type="submit"
          disabled={inCorso}
          className="w-full bg-slate-900 text-white rounded-md px-3 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {inCorso ? "Accesso in corso..." : "Entra"}
        </button>
      </form>
    </div>
  );
}
