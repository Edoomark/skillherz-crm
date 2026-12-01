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
    return <div className="text-sm text-brand-muted">Caricamento…</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  const clienti = q.data?.clienti ?? [];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="sh-card p-6 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="sh-section-label">Anagrafica</div>
          <h2 className="text-2xl font-extrabold tracking-tight mt-0.5">
            <span className="sh-grad-text">Clienti</span>
          </h2>
          <p className="text-sm text-brand-muted mt-2 leading-relaxed">
            Chi commissiona un sito.{" "}
            <code className="px-1.5 py-0.5 rounded bg-brand-bg text-brand-purple text-[11px]">
              titolare
            </code>{" "}
            = proprietario dei dati (es. Edoomark per le landing SkillHerz).{" "}
            <code className="px-1.5 py-0.5 rounded bg-brand-bg text-brand-purple text-[11px]">
              responsabile
            </code>{" "}
            = Edoomark eroga il servizio su dati di cui il cliente è titolare.
          </p>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="sh-btn-primary px-4 py-2 text-sm shrink-0"
        >
          {mostraForm ? "chiudi" : "+ nuovo cliente"}
        </button>
      </div>

      {mostraForm && <FormNuovoCliente onFatto={() => setMostraForm(false)} />}

      <div className="sh-card overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-brand-bg text-left text-[11px] font-bold uppercase tracking-wider text-brand-muted">
            <tr>
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Ruolo privacy</th>
              <th className="px-4 py-3">Siti</th>
              <th className="px-4 py-3">Accordo</th>
              <th className="px-4 py-3">Creato</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-brand-border/70">
            {clienti.map((c) => (
              <RigaCliente key={c.id} cliente={c} />
            ))}
            {clienti.length === 0 && (
              <tr>
                <td
                  className="px-4 py-6 text-sm text-brand-muted text-center"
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
    <tr className="sh-row">
      <td className="px-4 py-3 font-semibold text-brand-text">
        {cliente.nome}
      </td>
      <td className="px-4 py-3">
        <span
          className={
            "text-[11px] px-2 py-0.5 rounded-full font-semibold tracking-wide " +
            (cliente.ruolo_privacy === "titolare"
              ? "sh-badge-blue"
              : "sh-badge-purple")
          }
        >
          {cliente.ruolo_privacy}
        </span>
      </td>
      <td className="px-4 py-3 text-brand-text font-medium">
        {cliente.totale_siti}
      </td>
      <td className="px-4 py-3 text-brand-muted text-xs">
        {cliente.riferimento_accordo ?? "—"}
      </td>
      <td className="px-4 py-3 text-brand-muted text-xs">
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
    <div className="sh-card p-6 space-y-4">
      <div className="sh-section-label">Nuovo cliente</div>

      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Nome
        </span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="es. Uniacque"
          className="sh-input w-full px-3.5 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Ruolo privacy
        </span>
        <select
          value={ruoloPrivacy}
          onChange={(e) =>
            setRuoloPrivacy(e.target.value as "titolare" | "responsabile")
          }
          className="sh-input w-full px-3.5 py-2 text-sm"
        >
          <option value="responsabile">
            responsabile del trattamento (default clienti terzi)
          </option>
          <option value="titolare">titolare (es. Edoomark)</option>
        </select>
      </label>

      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Riferimento accordo (opzionale)
        </span>
        <input
          value={riferimentoAccordo}
          onChange={(e) => setRiferimentoAccordo(e.target.value)}
          placeholder="es. DPA-2026-001"
          className="sh-input w-full px-3.5 py-2 text-sm"
        />
      </label>

      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Note (opzionale)
        </span>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          className="sh-input w-full px-3.5 py-2 text-sm"
        />
      </label>

      {crea.error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-brand-sm px-3 py-2">
          {crea.error instanceof Error ? crea.error.message : "errore"}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => crea.mutate()}
          disabled={crea.isPending || !nome.trim()}
          className="sh-btn-primary px-4 py-2 text-sm"
        >
          {crea.isPending ? "Creo…" : "Crea cliente"}
        </button>
        <button onClick={onFatto} className="sh-btn-ghost px-4 py-2 text-sm">
          Annulla
        </button>
      </div>
    </div>
  );
}
