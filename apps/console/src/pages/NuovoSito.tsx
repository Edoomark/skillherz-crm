import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiPost } from "../api";

type Props = {
  onCreato: (id: string) => void;
  onAnnulla: () => void;
};

export function NuovoSito({ onCreato, onAnnulla }: Props): JSX.Element {
  const qc = useQueryClient();
  const [clienteId, setClienteId] = useState("");
  const [nome, setNome] = useState("");
  const [scopo, setScopo] = useState("");
  const [dominioLive, setDominioLive] = useState("");
  const [dominioTest, setDominioTest] = useState("");

  const crea = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true; id: string }>("/v1/siti", {
        cliente_id: clienteId,
        nome,
        scopo: scopo || undefined,
        dominio_live: dominioLive || undefined,
        dominio_test: dominioTest || undefined,
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["siti"] });
      onCreato(res.id);
    },
  });

  return (
    <div className="max-w-2xl space-y-4">
      <button
        onClick={onAnnulla}
        className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2"
      >
        ← Annulla
      </button>

      <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <h2 className="text-xl font-semibold">Nuovo sito</h2>
        <p className="text-sm text-slate-500">
          Un sito ospita uno o piu' moduli (landing). Il <code>cliente_id</code>
          per ora va recuperato da{" "}
          <code>select id from crm.clienti</code>: aggiungeremo il selettore
          quando ci saranno piu' clienti.
        </p>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">
            cliente_id (UUID)
          </span>
          <input
            value={clienteId}
            onChange={(e) => setClienteId(e.target.value)}
            placeholder="es. 00000000-0000-0000-0000-000000000000"
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Nome</span>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="es. landingpage.cliente.it"
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">
            Scopo (opzionale)
          </span>
          <textarea
            value={scopo}
            onChange={(e) => setScopo(e.target.value)}
            rows={2}
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">
              Dominio test
            </span>
            <input
              value={dominioTest}
              onChange={(e) => setDominioTest(e.target.value)}
              placeholder="localhost"
              className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">
              Dominio live
            </span>
            <input
              value={dominioLive}
              onChange={(e) => setDominioLive(e.target.value)}
              placeholder="landingpage.cliente.it"
              className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </label>
        </div>

        {crea.error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
            {crea.error instanceof Error ? crea.error.message : "errore"}
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={() => crea.mutate()}
            disabled={crea.isPending || !nome || !clienteId}
            className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            {crea.isPending ? "Creo..." : "Crea sito"}
          </button>
          <button
            onClick={onAnnulla}
            className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50"
          >
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
}
