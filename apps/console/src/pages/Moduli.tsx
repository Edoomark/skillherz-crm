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
    return <div className="text-sm text-slate-500">Caricamento...</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  if (!q.data) return <></>;

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          onClick={onNuovoSito}
          className="text-sm rounded-md border border-slate-300 bg-white px-3 py-1.5 hover:bg-slate-50"
        >
          + nuovo sito
        </button>
      </div>
      {q.data.siti.map((s) => (
        <SitoCard key={s.id} sito={s} onApriModulo={onApriModulo} />
      ))}
      {q.data.siti.length === 0 && (
        <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-md p-6 text-center">
          Nessun sito. Clicca "+ nuovo sito" per iniziare.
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
    <div className="bg-white border border-slate-200 rounded-md">
      <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h3 className="font-medium">{sito.nome}</h3>
          <div className="text-xs text-slate-500">
            {sito.cliente_nome} • stato {sito.stato}
            {sito.dominio_live && ` • ${sito.dominio_live}`}
          </div>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-2"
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
        <div className="p-5 text-sm text-slate-500">
          Nessun modulo in questo sito.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {sito.moduli.map((m) => (
            <li
              key={m.id}
              className="px-5 py-3 flex items-center justify-between hover:bg-slate-50 cursor-pointer"
              onClick={() => onApriModulo(m.id)}
            >
              <div>
                <div className="font-medium text-slate-900">{m.nome}</div>
                <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                  <BadgeStatoModulo stato={m.stato} />
                  {m.versione_attiva_numero !== null ? (
                    <span>versione attiva v{m.versione_attiva_numero}</span>
                  ) : (
                    <span className="text-amber-700">nessuna versione attiva</span>
                  )}
                  {m.richiede_maggiore_14 && (
                    <span className="text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                      flusso minori
                    </span>
                  )}
                </div>
              </div>
              <span className="text-xs text-slate-400">→</span>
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
    <div className="p-4 border-b border-slate-200 bg-slate-50 space-y-3">
      <label className="block">
        <span className="text-sm font-medium text-slate-700">Nome modulo</span>
        <input
          value={nome}
          onChange={(e) => setNome(e.target.value)}
          placeholder="es. iscrizione-newsletter"
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </label>
      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          Descrizione (opzionale)
        </span>
        <input
          value={descrizione}
          onChange={(e) => setDescrizione(e.target.value)}
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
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
          className="bg-slate-900 text-white rounded-md px-3 py-1.5 text-sm hover:bg-slate-800 disabled:opacity-50"
        >
          {crea.isPending ? "Creo..." : "Crea modulo"}
        </button>
        <button
          onClick={onFatto}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
        >
          Annulla
        </button>
      </div>
    </div>
  );
}

function BadgeStatoModulo({ stato }: { stato: ModuloSito["stato"] }): JSX.Element {
  const classi =
    stato === "pubblicato"
      ? "bg-green-100 text-green-800"
      : stato === "archiviato"
        ? "bg-slate-200 text-slate-700"
        : "bg-slate-100 text-slate-600";
  return (
    <span className={"px-1.5 py-0.5 rounded text-xs font-medium " + classi}>
      {stato}
    </span>
  );
}
