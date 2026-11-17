import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiGet,
  apiPost,
  type Cliente,
  type RispostaClienti,
} from "../api";

export function Clienti(): JSX.Element {
  const q = useQuery({
    queryKey: ["clienti"],
    queryFn: async () => apiGet<RispostaClienti>("/v1/clienti"),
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
  const clienti = q.data?.clienti ?? [];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-md p-5 flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Clienti</h2>
          <p className="text-sm text-slate-500 mt-1">
            Chi commissiona un sito. <code>titolare</code> = proprietario dei
            dati (es. Edoomark per le landing Skillherz).{" "}
            <code>responsabile</code> = Edoomark eroga il servizio su dati di
            cui il cliente e' titolare (default per siti di clienti terzi).
          </p>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
        >
          {mostraForm ? "chiudi" : "+ nuovo cliente"}
        </button>
      </div>

      {mostraForm && <FormNuovoCliente onFatto={() => setMostraForm(false)} />}

      <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
            <tr>
              <th className="px-3 py-2">Nome</th>
              <th className="px-3 py-2">Ruolo privacy</th>
              <th className="px-3 py-2">Siti</th>
              <th className="px-3 py-2">Accordo</th>
              <th className="px-3 py-2">Creato</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {clienti.map((c) => (
              <RigaCliente key={c.id} cliente={c} />
            ))}
            {clienti.length === 0 && (
              <tr>
                <td
                  className="px-3 py-4 text-sm text-slate-500"
                  colSpan={5}
                >
                  Nessun cliente ancora. Il primo va creato prima di qualunque
                  sito.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function RigaCliente({ cliente }: { cliente: Cliente }): JSX.Element {
  return (
    <tr>
      <td className="px-3 py-2 font-medium">{cliente.nome}</td>
      <td className="px-3 py-2">
        <span
          className={
            "text-xs px-1.5 py-0.5 rounded " +
            (cliente.ruolo_privacy === "titolare"
              ? "bg-blue-100 text-blue-800"
              : "bg-amber-100 text-amber-800")
          }
        >
          {cliente.ruolo_privacy}
        </span>
      </td>
      <td className="px-3 py-2 text-slate-600">{cliente.totale_siti}</td>
      <td className="px-3 py-2 text-slate-500 text-xs">
        {cliente.riferimento_accordo ?? "—"}
      </td>
      <td className="px-3 py-2 text-slate-500 text-xs">
        {new Date(cliente.creato_il).toLocaleDateString()}
      </td>
    </tr>
  );
}

function FormNuovoCliente({
  onFatto,
}: {
  onFatto: () => void;
}): JSX.Element {
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [ruoloPrivacy, setRuoloPrivacy] = useState<
    "titolare" | "responsabile"
  >("responsabile");
  const [riferimentoAccordo, setRiferimentoAccordo] = useState("");
  const [note, setNote] = useState("");

  const crea = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true; id: string }>("/v1/clienti", {
        nome,
        ruolo_privacy: ruoloPrivacy,
        riferimento_accordo: riferimentoAccordo || undefined,
        note: note || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["clienti"] });
      void qc.invalidateQueries({ queryKey: ["siti"] });
      onFatto();
    },
  });

  return (
    <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
      <h3 className="text-sm font-semibold">Nuovo cliente</h3>

      <label className="block">
        <span className="text-sm font-medium text-slate-700">Nome</span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="es. Uniacque"
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          Ruolo privacy
        </span>
        <select
          value={ruoloPrivacy}
          onChange={(e) =>
            setRuoloPrivacy(e.target.value as "titolare" | "responsabile")
          }
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
        >
          <option value="responsabile">
            responsabile del trattamento (default clienti terzi)
          </option>
          <option value="titolare">titolare (es. Edoomark)</option>
        </select>
      </label>

      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          Riferimento accordo (opzionale)
        </span>
        <input
          value={riferimentoAccordo}
          onChange={(e) => setRiferimentoAccordo(e.target.value)}
          placeholder="es. DPA-2026-001"
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          Note (opzionale)
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </label>

      {crea.error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
          {crea.error instanceof Error ? crea.error.message : "errore"}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => crea.mutate()}
          disabled={crea.isPending || !nome.trim()}
          className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {crea.isPending ? "Creo..." : "Crea cliente"}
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
