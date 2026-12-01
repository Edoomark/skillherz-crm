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
    <div className="min-h-full relative overflow-hidden flex items-center justify-center p-6">
      {/* Blob decorativi brand */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full opacity-25 blur-3xl sh-grad-bg"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -bottom-40 -right-40 w-[560px] h-[560px] rounded-full opacity-25 blur-3xl sh-grad-bg"
      />

      <form
        onSubmit={submit}
        className="relative w-full max-w-md sh-card p-8 space-y-5"
        style={{ boxShadow: "var(--shadow-lg)" }}
      >
        <div className="space-y-2">
          <div className="sh-section-label">CRM · Console operatori</div>
          <h1 className="text-3xl font-extrabold tracking-tight leading-tight">
            <span className="sh-grad-text">SkillHerz</span>
          </h1>
          <p className="text-sm text-brand-muted">
            Accesso riservato al team Edoomark.
          </p>
        </div>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold tracking-wide text-brand-muted uppercase">
            Email
          </span>
          <input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="sh-input w-full px-3.5 py-2.5 text-sm"
            placeholder="nome@edoomark.com"
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold tracking-wide text-brand-muted uppercase">
            Password
          </span>
          <input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="sh-input w-full px-3.5 py-2.5 text-sm"
            placeholder="••••••••"
          />
        </label>

        {errore && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-brand-sm px-3 py-2">
            {errore}
          </div>
        )}

        <button
          type="submit"
          disabled={inCorso}
          className="sh-btn-primary w-full px-4 py-3 text-sm"
        >
          {inCorso ? "Accesso in corso…" : "Entra"}
        </button>

        <div className="pt-2 text-center text-[11px] tracking-wide text-brand-light">
          © Edoomark · SkillHerz CRM
        </div>
      </form>
    </div>
  );
}
