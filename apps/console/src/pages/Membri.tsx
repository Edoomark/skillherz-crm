import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiGet,
  apiPatch,
  apiPost,
  type Membro,
  type MembroRow,
  type RispostaMembri,
} from "../api";

const RUOLI = ["sviluppo", "marketing", "approvatore"] as const;

export function Membri({ me }: { me: Membro }): JSX.Element {
  const q = useQuery({
    queryKey: ["membri"],
    queryFn: async () => apiGet<RispostaMembri>("/v1/membri"),
  });
  const [mostraForm, setMostraForm] = useState(false);

  if (q.isLoading)
    return <div className="text-sm text-brand-muted">Caricamento…</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  const membri = q.data?.membri ?? [];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="sh-card p-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="sh-section-label">Accessi console</div>
          <h2 className="text-2xl font-extrabold tracking-tight mt-0.5">
            <span className="sh-grad-text">Membri</span>
          </h2>
          <p className="text-sm text-brand-muted mt-2 leading-relaxed">
            Un utente Supabase Auth entra nella console solo se è qui con stato{" "}
            <code className="px-1.5 py-0.5 rounded bg-brand-bg text-brand-purple text-[11px]">
              attivo
            </code>
            . L'associazione user_id ↔ email avviene al primo login.
          </p>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="sh-btn-primary px-4 py-2 text-sm shrink-0"
        >
          {mostraForm ? "chiudi" : "+ nuovo membro"}
        </button>
      </div>

      {mostraForm && <FormNuovoMembro onFatto={() => setMostraForm(false)} />}

      <div className="sh-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-brand-bg text-left text-[11px] font-bold uppercase tracking-wider text-brand-muted">
            <tr>
              <th className="px-4 py-3">Nome / email</th>
              <th className="px-4 py-3">Ruoli</th>
              <th className="px-4 py-3">Stato</th>
              <th className="px-4 py-3">Onboarding</th>
              <th className="px-4 py-3">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border/70">
            {membri.map((m) => (
              <RigaMembro key={m.id} membro={m} meId={me.id} />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RigaMembro({
  membro,
  meId,
}: {
  membro: MembroRow;
  meId: string;
}): JSX.Element {
  const qc = useQueryClient();
  const sonoIo = membro.id === meId;

  const patch = useMutation({
    mutationFn: async (body: {
      stato?: MembroRow["stato"];
      ruoli?: string[];
    }) => apiPatch<{ ok: true }>("/v1/membri/" + membro.id, body),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["membri"] }),
  });

  const statoClass =
    membro.stato === "attivo"
      ? "sh-badge-green"
      : membro.stato === "sospeso"
        ? "bg-amber-100 text-amber-800 border border-amber-200"
        : "bg-slate-200 text-slate-600 border border-slate-300";

  return (
    <tr>
      <td className="px-4 py-3">
        <div className="font-semibold text-brand-text">
          {membro.nome ?? membro.email}
        </div>
        {membro.nome && (
          <div className="text-xs text-brand-muted">{membro.email}</div>
        )}
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-wrap gap-1.5">
          {RUOLI.map((r) => {
            const presente = membro.ruoli.includes(r);
            return (
              <button
                key={r}
                disabled={sonoIo}
                onClick={() => {
                  const nuovi = presente
                    ? membro.ruoli.filter((x) => x !== r)
                    : [...membro.ruoli, r];
                  patch.mutate({ ruoli: nuovi });
                }}
                className={
                  "text-[11px] px-2 py-0.5 rounded-full font-semibold tracking-wide transition-all " +
                  (presente
                    ? "sh-grad-bg text-white shadow-brand"
                    : "bg-brand-bg text-brand-muted border border-brand-border hover:text-brand-text") +
                  (sonoIo ? " cursor-not-allowed opacity-60" : "")
                }
              >
                {r}
              </button>
            );
          })}
        </div>
      </td>
      <td className="px-4 py-3">
        <span
          className={
            "text-[11px] px-2.5 py-0.5 rounded-full font-semibold tracking-wide " +
            statoClass
          }
        >
          {membro.stato}
        </span>
      </td>
      <td className="px-4 py-3">
        {membro.onboarding_pending ? (
          <span className="text-xs text-amber-700">
            in attesa primo login
          </span>
        ) : (
          <span className="text-xs text-brand-muted">associato</span>
        )}
      </td>
      <td className="px-4 py-3">
        {sonoIo ? (
          <span className="text-xs text-brand-light">tu</span>
        ) : membro.stato === "attivo" ? (
          <button
            onClick={() => patch.mutate({ stato: "sospeso" })}
            disabled={patch.isPending}
            className="text-xs font-semibold text-amber-700 hover:underline disabled:opacity-50"
          >
            sospendi
          </button>
        ) : (
          <button
            onClick={() => patch.mutate({ stato: "attivo" })}
            disabled={patch.isPending}
            className="text-xs font-semibold text-emerald-700 hover:underline disabled:opacity-50"
          >
            riattiva
          </button>
        )}
      </td>
    </tr>
  );
}

function FormNuovoMembro({ onFatto }: { onFatto: () => void }): JSX.Element {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [nome, setNome] = useState("");
  const [ruoli, setRuoli] = useState<string[]>(["sviluppo"]);

  const crea = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true }>("/v1/membri", {
        email,
        nome: nome || undefined,
        ruoli,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["membri"] });
      onFatto();
    },
  });

  return (
    <div className="rounded-brand sh-grad-soft border border-brand-border p-5 space-y-4">
      <div className="sh-section-label">Nuovo membro</div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Email
          </span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="utente@edoomark.com"
            className="sh-input w-full px-3.5 py-2 text-sm"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Nome
          </span>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="opzionale"
            className="sh-input w-full px-3.5 py-2 text-sm"
          />
        </label>
      </div>
      <div>
        <div className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-2">
          Ruoli
        </div>
        <div className="flex flex-wrap gap-3">
          {RUOLI.map((r) => (
            <label
              key={r}
              className="flex items-center gap-1.5 text-sm text-brand-text"
            >
              <input
                type="checkbox"
                checked={ruoli.includes(r)}
                onChange={(e) => {
                  setRuoli((v) =>
                    e.target.checked ? [...v, r] : v.filter((x) => x !== r),
                  );
                }}
                className="accent-brand-purple"
              />
              {r}
            </label>
          ))}
        </div>
      </div>
      {crea.error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
          {crea.error instanceof Error ? crea.error.message : "errore"}
        </div>
      )}
      <div className="flex gap-2">
        <button
          onClick={() => crea.mutate()}
          disabled={crea.isPending || !email}
          className="sh-btn-primary px-4 py-2 text-sm"
        >
          {crea.isPending ? "Creo…" : "Crea"}
        </button>
        <button onClick={onFatto} className="sh-btn-ghost px-4 py-2 text-sm">
          Annulla
        </button>
      </div>
    </div>
  );
}
