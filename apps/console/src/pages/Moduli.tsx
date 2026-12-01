import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiGet,
  apiPost,
  type RispostaSiti,
  type ModuloSito,
  type Sito,
} from "../api";

type Props = {
  onApriModulo: (id: string) => void;
  onNuovoSito: () => void;
};

export function Moduli({ onApriModulo, onNuovoSito }: Props): JSX.Element {
  const q = useQuery({
    queryKey: ["siti"],
    queryFn: async () => apiGet<RispostaSiti>("/v1/siti"),
  });

  if (q.isLoading)
    return <div className="text-sm text-brand-muted">Caricamento…</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  if (!q.data) return <></>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="sh-section-label">Siti e form</div>
          <h2 className="text-2xl font-extrabold tracking-tight">
            <span className="sh-grad-text">Moduli</span>
          </h2>
        </div>
        <button onClick={onNuovoSito} className="sh-btn-primary px-4 py-2.5 text-sm">
          + nuovo sito
        </button>
      </div>
      {q.data.siti.map((s) => (
        <SitoCard key={s.id} sito={s} onApriModulo={onApriModulo} />
      ))}
      {q.data.siti.length === 0 && (
        <div className="text-sm text-brand-muted sh-card p-8 text-center">
          Nessun sito. Clicca “+ nuovo sito” per iniziare.
        </div>
      )}
    </div>
  );
}

function SitoCard({
  sito,
  onApriModulo,
}: {
  sito: Sito;
  onApriModulo: (id: string) => void;
}): JSX.Element {
  const [mostraForm, setMostraForm] = useState(false);
  return (
    <div className="sh-card overflow-hidden">
      <div className="px-5 py-4 border-b border-brand-border flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-bold text-brand-text truncate">{sito.nome}</h3>
            <BadgeStatoSito stato={sito.stato} />
          </div>
          <div className="text-xs text-brand-muted mt-0.5">
            {sito.cliente_nome}
            {sito.dominio_live && ` · ${sito.dominio_live}`}
          </div>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="sh-btn-ghost px-3 py-1.5 text-xs whitespace-nowrap"
        >
          {mostraForm ? "chiudi" : "+ modulo"}
        </button>
      </div>
      {mostraForm && (
        <FormNuovoModulo
          sitoId={sito.id}
          onFatto={() => setMostraForm(false)}
        />
      )}
      {sito.moduli.length === 0 ? (
        <div className="p-5 text-sm text-brand-muted">
          Nessun modulo in questo sito.
        </div>
      ) : (
        <ul className="divide-y divide-brand-border/70">
          {sito.moduli.map((m) => (
            <li
              key={m.id}
              className="sh-row px-5 py-3.5 flex items-center justify-between cursor-pointer"
              onClick={() => onApriModulo(m.id)}
            >
              <div className="min-w-0">
                <div className="font-semibold text-brand-text truncate">
                  {m.nome}
                </div>
                <div className="text-xs text-brand-muted mt-1 flex flex-wrap items-center gap-2">
                  <BadgeStatoModulo stato={m.stato} />
                  {m.versione_attiva_numero !== null ? (
                    <span>versione attiva v{m.versione_attiva_numero}</span>
                  ) : (
                    <span className="text-amber-700">
                      nessuna versione attiva
                    </span>
                  )}
                  {m.richiede_maggiore_14 && (
                    <span className="sh-badge-pink px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                      flusso minori
                    </span>
                  )}
                </div>
              </div>
              <span className="text-brand-light text-lg">›</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function FormNuovoModulo({
  sitoId,
  onFatto,
}: {
  sitoId: string;
  onFatto: () => void;
}): JSX.Element {
  const qc = useQueryClient();
  const [nome, setNome] = useState("");
  const [descrizione, setDescrizione] = useState("");
  const crea = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true; id: string }>("/v1/siti/" + sitoId + "/moduli", {
        nome,
        descrizione: descrizione || undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["siti"] });
      onFatto();
    },
  });
  return (
    <div className="p-5 border-b border-brand-border sh-grad-soft space-y-3">
      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Nome modulo
        </span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="es. iscrizione-newsletter"
          className="sh-input w-full px-3.5 py-2 text-sm"
        />
      </label>
      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Descrizione (opzionale)
        </span>
        <input
          value={descrizione}
          onChange={(e) => setDescrizione(e.target.value)}
          className="sh-input w-full px-3.5 py-2 text-sm"
        />
      </label>
      {crea.error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
          {crea.error instanceof Error ? crea.error.message : "errore"}
        </div>
      )}
      <div className="flex gap-2">
        <button
          onClick={() => crea.mutate()}
          disabled={crea.isPending || !nome}
          className="sh-btn-primary px-4 py-2 text-sm"
        >
          {crea.isPending ? "Creo…" : "Crea modulo"}
        </button>
        <button onClick={onFatto} className="sh-btn-ghost px-4 py-2 text-sm">
          Annulla
        </button>
      </div>
    </div>
  );
}

function BadgeStatoModulo({ stato }: { stato: ModuloSito["stato"] }): JSX.Element {
  const classi =
    stato === "pubblicato"
      ? "sh-badge-green"
      : stato === "archiviato"
        ? "bg-slate-200 text-slate-700 border border-slate-300"
        : "sh-badge-purple";
  return (
    <span
      className={
        "px-2 py-0.5 rounded-full text-[11px] font-semibold tracking-wide " +
        classi
      }
    >
      {stato}
    </span>
  );
}

function BadgeStatoSito({
  stato,
}: {
  stato: Sito["stato"];
}): JSX.Element {
  const classi =
    stato === "live" || stato === "pubblicato"
      ? "sh-badge-green"
      : stato === "archiviato"
        ? "bg-slate-200 text-slate-700 border border-slate-300"
        : "sh-badge-blue";
  return (
    <span
      className={
        "px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider " +
        classi
      }
    >
      {stato}
    </span>
  );
}
