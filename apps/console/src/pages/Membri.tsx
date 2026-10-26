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
    return <div className="text-sm text-slate-500">Caricamento...</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  const membri = q.data?.membri ?? [];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-md p-5 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Membri console</h2>
          <p className="text-sm text-slate-500 mt-1">
            Un utente Supabase Auth entra nella console solo se e' qui con
            stato <code>attivo</code>. L'associazione user_id ↔ email avviene
            al primo login.
          </p>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
        >
          {mostraForm ? "chiudi" : "+ nuovo membro"}
        </button>
      </div>

      {mostraForm && <FormNuovoMembro onFatto={() => setMostraForm(false)} />}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Nome / email</th>
              <th className="px-3 py-2">Ruoli</th>
              <th className="px-3 py-2">Stato</th>
              <th className="px-3 py-2">Onboarding</th>
              <th className="px-3 py-2">Azioni</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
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

  return (
    <tr>
      <td className="px-3 py-2">
        <div className="font-medium">{membro.nome ?? membro.email}</div>
        {membro.nome && (
          <div className="text-xs text-slate-500">{membro.email}</div>
        )}
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap gap-1">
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
                  "text-xs px-1.5 py-0.5 rounded " +
                  (presente
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-500") +
                  (sonoIo ? " cursor-not-allowed opacity-60" : "")
                }
              >
                {r}
              </button>
            );
          })}
        </div>
      </td>
      <td className="px-3 py-2">
        <span
          className={
            "text-xs px-1.5 py-0.5 rounded font-medium " +
            (membro.stato === "attivo"
              ? "bg-green-100 text-green-800"
              : membro.stato === "sospeso"
                ? "bg-amber-100 text-amber-800"
                : "bg-slate-200 text-slate-600")
          }
        >
          {membro.stato}
        </span>
      </td>
      <td className="px-3 py-2">
        {membro.onboarding_pending ? (
          <span className="text-xs text-amber-700">in attesa primo login</span>
        ) : (
          <span className="text-xs text-slate-500">associato</span>
        )}
      </td>
      <td className="px-3 py-2">
        {sonoIo ? (
          <span className="text-xs text-slate-400">tu</span>
        ) : membro.stato === "attivo" ? (
          <button
            onClick={() => patch.mutate({ stato: "sospeso" })}
            disabled={patch.isPending}
            className="text-xs text-amber-700 hover:underline disabled:opacity-50"
          >
            sospendi
          </button>
        ) : (
          <button
            onClick={() => patch.mutate({ stato: "attivo" })}
            disabled={patch.isPending}
            className="text-xs text-green-700 hover:underline disabled:opacity-50"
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
    <div className="bg-slate-50 border border-slate-200 rounded-md p-4 space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Email</span>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="utente@edoomark.com"
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-slate-700">Nome</span>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="opzionale"
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>
      </div>
      <div>
        <div className="text-sm font-medium text-slate-700">Ruoli</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {RUOLI.map((r) => (
            <label key={r} className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={ruoli.includes(r)}
                onChange={(e) => {
                  setRuoli((v) =>
                    e.target.checked ? [...v, r] : v.filter((x) => x !== r),
                  );
                }}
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
          className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {crea.isPending ? "Creo..." : "Crea"}
        </button>
        <button
          onClick={onFatto}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50"
        >
          Annulla
        </button>
      </div>
    </div>
  );
}
