import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, type RispostaClienti } from "../api";

type Props = {
  onCreato: (id: string) => void;
  onAnnulla: () => void;
};

export function NuovoSito({ onCreato, onAnnulla }: Props): JSX.Element {
  const qc = useQueryClient();
  const clientiQ = useQuery({
    queryKey: ["clienti"],
    queryFn: async () => apiGet<RispostaClienti>("/v1/clienti"),
  });
  const [clienteId, setClienteId] = useState("");
  const [mostraNuovoCliente, setMostraNuovoCliente] = useState(false);
  const [nuovoNome, setNuovoNome] = useState("");
  const [nuovoRuolo, setNuovoRuolo] = useState<"titolare" | "responsabile">(
    "responsabile",
  );

  const [nome, setNome] = useState("");
  const [scopo, setScopo] = useState("");
  const [dominioLive, setDominioLive] = useState("");
  const [dominioTest, setDominioTest] = useState("");

  const creaCliente = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true; id: string }>("/v1/clienti", {
        nome: nuovoNome,
        ruolo_privacy: nuovoRuolo,
      }),
    onSuccess: (res) => {
      void qc.invalidateQueries({ queryKey: ["clienti"] });
      setClienteId(res.id);
      setMostraNuovoCliente(false);
      setNuovoNome("");
    },
  });

  const creaSito = useMutation({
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

  const clienti = clientiQ.data?.clienti ?? [];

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
          Un sito ospita uno o piu' moduli (landing). Scegli il cliente di cui
          e' commissionato; se non e' ancora in elenco crealo qui sotto.
        </p>

        <div className="space-y-2">
          <label className="block">
            <span className="text-sm font-medium text-slate-700">Cliente</span>
            {clientiQ.isLoading ? (
              <div className="text-xs text-slate-500 mt-1">
                Caricamento clienti...
              </div>
            ) : (
              <select
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">— seleziona —</option>
                {clienti.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} ({c.ruolo_privacy})
                  </option>
                ))}
              </select>
            )}
          </label>
          <button
            onClick={() => setMostraNuovoCliente((v) => !v)}
            className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-2"
          >
            {mostraNuovoCliente
              ? "annulla nuovo cliente"
              : "+ crea un nuovo cliente"}
          </button>
        </div>

        {mostraNuovoCliente && (
          <div className="border border-dashed border-slate-300 rounded-md p-3 space-y-3 bg-slate-50">
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Nome cliente
              </span>
              <input
                value={nuovoNome}
                onChange={(e) => setNuovoNome(e.target.value)}
                placeholder="es. Uniacque"
                className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-700">
                Ruolo privacy
              </span>
              <select
                value={nuovoRuolo}
                onChange={(e) =>
                  setNuovoRuolo(e.target.value as "titolare" | "responsabile")
                }
                className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-1.5 text-sm"
              >
                <option value="responsabile">responsabile</option>
                <option value="titolare">titolare</option>
              </select>
            </label>
            {creaCliente.error && (
              <div className="text-xs text-red-700">
                {creaCliente.error instanceof Error
                  ? creaCliente.error.message
                  : "errore"}
              </div>
            )}
            <button
              onClick={() => creaCliente.mutate()}
              disabled={creaCliente.isPending || !nuovoNome.trim()}
              className="bg-slate-900 text-white rounded-md px-3 py-1.5 text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
            >
              {creaCliente.isPending ? "Creo..." : "Crea e seleziona"}
            </button>
          </div>
        )}

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Nome sito</span>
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

        {creaSito.error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2">
            {creaSito.error instanceof Error ? creaSito.error.message : "errore"}
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={() => creaSito.mutate()}
            disabled={creaSito.isPending || !nome || !clienteId}
            className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            {creaSito.isPending ? "Creo..." : "Crea sito"}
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
