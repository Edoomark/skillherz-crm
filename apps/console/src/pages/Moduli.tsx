import { useQuery } from "@tanstack/react-query";
import { apiGet, type RispostaSiti, type ModuloSito, type Sito } from "../api";

type Props = {
  onApriModulo: (id: string) => void;
};

export function Moduli({ onApriModulo }: Props): JSX.Element {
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
      {q.data.siti.map((s) => (
        <SitoCard key={s.id} sito={s} onApriModulo={onApriModulo} />
      ))}
      {q.data.siti.length === 0 && (
        <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-md p-6 text-center">
          Nessun sito. Crea il primo dalla sezione builder (Fase 7).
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
      </div>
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
