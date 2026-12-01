import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "./supabase";
import { apiGet, ApiError, type Membro } from "./api";
import { Login } from "./pages/Login";
import { AccessoNegato } from "./pages/AccessoNegato";
import { Dashboard } from "./pages/Dashboard";

type SessionState =
  | { stato: "caricamento" }
  | { stato: "anonimo" }
  | { stato: "autenticato"; email: string };

export function App(): JSX.Element {
  const [sessione, setSessione] = useState<SessionState>({
    stato: "caricamento",
  });

  useEffect(() => {
    // Sessione iniziale (da localStorage) + listener per login/logout runtime.
    void (async () => {
      const { data } = await supabase.auth.getSession();
      setSessione(
        data.session?.user?.email
          ? { stato: "autenticato", email: data.session.user.email }
          : { stato: "anonimo" },
      );
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_evt, s) => {
      setSessione(
        s?.user?.email
          ? { stato: "autenticato", email: s.user.email }
          : { stato: "anonimo" },
      );
    });
    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  if (sessione.stato === "caricamento") {
    return <SchermataCaricamento />;
  }
  if (sessione.stato === "anonimo") {
    return <Login />;
  }
  return <GuardMembro email={sessione.email} />;
}

function GuardMembro({ email }: { email: string }): JSX.Element {
  // Lato DB `crm` non e' esposto alle API automatiche di Supabase (CONTESTO
  // sez. 2 regola 4): non possiamo fare `supabase.from('membri')`. Chiediamo
  // al nostro Worker (`/v1/me`) di validare il JWT e cercare la riga.
  const q = useQuery({
    queryKey: ["me"],
    queryFn: async () => apiGet<Membro>("/v1/me"),
    retry: (count, err) => {
      // 401/403: niente retry (non diventeranno 200). Altri errori: 1 retry.
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        return false;
      }
      return count < 1;
    },
  });

  if (q.isLoading) return <SchermataCaricamento />;
  if (q.error instanceof ApiError && (q.error.status === 401 || q.error.status === 403)) {
    return <AccessoNegato email={email} />;
  }
  if (q.error || !q.data) {
    return (
      <SchermataErrore
        messaggio={q.error instanceof Error ? q.error.message : "errore"}
      />
    );
  }
  return <Dashboard membro={q.data} />;
}

function SchermataCaricamento(): JSX.Element {
  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="inline-block w-2.5 h-2.5 rounded-full sh-grad-bg animate-pulse"
        />
        <span className="text-sm text-brand-muted tracking-wide">
          Caricamento…
        </span>
      </div>
    </div>
  );
}

function SchermataErrore({ messaggio }: { messaggio: string }): JSX.Element {
  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <div className="max-w-sm text-center sh-card p-7 space-y-3">
        <div className="sh-section-label">Errore di connessione</div>
        <div className="text-sm text-brand-text leading-relaxed">
          {messaggio}
        </div>
        <button
          onClick={() => location.reload()}
          className="sh-btn-ghost w-full px-4 py-2 text-sm mt-2"
        >
          Riprova
        </button>
      </div>
    </div>
  );
}
