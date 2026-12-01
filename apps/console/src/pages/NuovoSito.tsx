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
        className="text-sm font-semibold text-brand-muted hover:text-brand-purple transition-colors"
      >
        ← Annulla
      </button>

      <div className="sh-card p-6 space-y-4">
        <div>
          <div className="sh-section-label">Setup</div>
          <h2 className="text-2xl font-extrabold tracking-tight mt-0.5">
            Nuovo <span className="sh-grad-text">sito</span>
          </h2>
          <p className="text-sm text-brand-muted mt-2">
            Un sito ospita uno o più moduli (landing). Scegli il cliente di cui
            è commissionato; se non è ancora in elenco crealo qui sotto.
          </p>
        </div>

        <div className="space-y-2">
          <label className="block">
            <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
              Cliente
            </span>
            {clientiQ.isLoading ? (
              <div className="text-xs text-brand-muted mt-1">
                Caricamento clienti…
              </div>
            ) : (
              <select
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                className="sh-input w-full px-3.5 py-2 text-sm"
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
            className="text-xs font-semibold text-brand-purple hover:underline"
          >
            {mostraNuovoCliente
              ? "annulla nuovo cliente"
              : "+ crea un nuovo cliente"}
          </button>
        </div>

        {mostraNuovoCliente && (
          <div className="rounded-brand-sm sh-grad-soft border border-brand-border p-4 space-y-3">
            <label className="block">
              <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
                Nome cliente
              </span>
              <input
                value={nuovoNome}
                onChange={(e) => setNuovoNome(e.target.value)}
                placeholder="es. Uniacque"
                className="sh-input w-full px-3.5 py-1.5 text-sm"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
                Ruolo privacy
              </span>
              <select
                value={nuovoRuolo}
                onChange={(e) =>
                  setNuovoRuolo(e.target.value as "titolare" | "responsabile")
                }
                className="sh-input w-full px-3.5 py-1.5 text-sm"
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
              className="sh-btn-primary px-3.5 py-1.5 text-xs"
            >
              {creaCliente.isPending ? "Creo…" : "Crea e seleziona"}
            </button>
          </div>
        )}

        <label className="block">
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Nome sito
          </span>
          <input
            value={nome}
            onChange={(e) => setNome(e.target.value)}
            placeholder="es. landingpage.cliente.it"
            className="sh-input w-full px-3.5 py-2 text-sm"
          />
        </label>

        <label className="block">
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Scopo (opzionale)
          </span>
          <textarea
            value={scopo}
            onChange={(e) => setScopo(e.target.value)}
            rows={2}
            className="sh-input w-full px-3.5 py-2 text-sm"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
              Dominio test
            </span>
            <input
              value={dominioTest}
              onChange={(e) => setDominioTest(e.target.value)}
              placeholder="localhost"
              className="sh-input w-full px-3.5 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
              Dominio live
            </span>
            <input
              value={dominioLive}
              onChange={(e) => setDominioLive(e.target.value)}
              placeholder="landingpage.cliente.it"
              className="sh-input w-full px-3.5 py-2 text-sm"
            />
          </label>
        </div>

        {creaSito.error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-brand-sm px-3 py-2">
            {creaSito.error instanceof Error ? creaSito.error.message : "errore"}
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={() => creaSito.mutate()}
            disabled={creaSito.isPending || !nome || !clienteId}
            className="sh-btn-primary px-4 py-2 text-sm"
          >
            {creaSito.isPending ? "Creo…" : "Crea sito"}
          </button>
          <button onClick={onAnnulla} className="sh-btn-ghost px-4 py-2 text-sm">
            Annulla
          </button>
        </div>
      </div>
    </div>
  );
}
