import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { apiGet, type RigaInvio, type RispostaListaInvii, type StatoInvio } from "../api";

const STATI: Array<StatoInvio | "tutti"> = [
  "tutti",
  "nuovo",
  "contattato",
  "archiviato",
  "spam",
  "in_attesa_consenso",
  "consenso_rifiutato",
];

type Props = {
  onApriContatto: (id: string) => void;
};

export function Contatti({ onApriContatto }: Props): JSX.Element {
  const [stato, setStato] = useState<StatoInvio | "tutti">("nuovo");
  const [q, setQ] = useState("");
  const [limit] = useState(50);
  const [offset, setOffset] = useState(0);

  const query = useQuery({
    queryKey: ["invii", { stato, q, limit, offset }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (stato !== "tutti") params.set("stato", stato);
      if (q.trim()) params.set("q", q.trim());
      params.set("limit", String(limit));
      params.set("offset", String(offset));
      return apiGet<RispostaListaInvii>("/v1/invii?" + params.toString());
    },
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Stato
          </label>
          <select
            value={stato}
            onChange={(e) => {
              setStato(e.target.value as StatoInvio | "tutti");
              setOffset(0);
            }}
            className="rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm"
          >
            {STATI.map((s) => (
              <option key={s} value={s}>
                {s === "tutti" ? "tutti gli stati" : s}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">
            Cerca (email, nome, campagna)
          </label>
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOffset(0);
            }}
            placeholder="scrivi per filtrare..."
            className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm"
          />
        </div>
        <button
          onClick={() => query.refetch()}
          className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-50"
        >
          Aggiorna
        </button>
      </div>

      {query.isLoading && (
        <div className="text-sm text-slate-500">Caricamento...</div>
      )}
      {query.error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
          {query.error instanceof Error ? query.error.message : "errore"}
        </div>
      )}
      {query.data && (
        <>
          <div className="text-xs text-slate-500">
            {query.data.totale} risultat{query.data.totale === 1 ? "o" : "i"}
            {query.data.totale > query.data.righe.length &&
              ` (mostro ${query.data.righe.length})`}
          </div>
          <TabellaContatti
            righe={query.data.righe}
            onApriContatto={onApriContatto}
          />
          <Paginazione
            totale={query.data.totale}
            limit={limit}
            offset={offset}
            onCambia={setOffset}
          />
        </>
      )}
    </div>
  );
}

function TabellaContatti({
  righe,
  onApriContatto,
}: {
  righe: RigaInvio[];
  onApriContatto: (id: string) => void;
}): JSX.Element {
  if (righe.length === 0) {
    return (
      <div className="text-sm text-slate-500 bg-white border border-slate-200 rounded-md p-6 text-center">
        Nessun contatto trovato con questi filtri.
      </div>
    );
  }
  return (
    <div className="bg-white border border-slate-200 rounded-md overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
          <tr>
            <th className="px-3 py-2">Data</th>
            <th className="px-3 py-2">Nome</th>
            <th className="px-3 py-2">Email</th>
            <th className="px-3 py-2">Modulo</th>
            <th className="px-3 py-2">Campagna</th>
            <th className="px-3 py-2">Stato</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {righe.map((r) => (
            <tr
              key={r.id}
              className="hover:bg-slate-50 cursor-pointer"
              onClick={() => onApriContatto(r.id)}
            >
              <td className="px-3 py-2 text-slate-500 whitespace-nowrap">
                {formatData(r.creato_il)}
              </td>
              <td className="px-3 py-2">
                {r.pii_riservate ? (
                  <span className="text-slate-400 italic">
                    riservato (consenso pending)
                  </span>
                ) : (
                  [r.nome, r.cognome].filter(Boolean).join(" ") || "-"
                )}
              </td>
              <td className="px-3 py-2">
                {r.pii_riservate ? (
                  <span className="text-slate-400">***</span>
                ) : (
                  r.email || "-"
                )}
              </td>
              <td className="px-3 py-2 text-slate-600">
                {r.modulo_nome}
                {r.prova && (
                  <span className="ml-1 text-xs bg-amber-100 text-amber-800 px-1 rounded">
                    test
                  </span>
                )}
              </td>
              <td className="px-3 py-2 text-slate-600">{r.campagna || "-"}</td>
              <td className="px-3 py-2">
                <BadgeStato stato={r.stato} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BadgeStato({ stato }: { stato: StatoInvio }): JSX.Element {
  const colori: Record<StatoInvio, string> = {
    nuovo: "bg-blue-100 text-blue-800",
    contattato: "bg-green-100 text-green-800",
    archiviato: "bg-slate-200 text-slate-700",
    spam: "bg-red-100 text-red-800",
    in_attesa_consenso: "bg-amber-100 text-amber-800",
    consenso_rifiutato: "bg-slate-100 text-slate-500",
  };
  return (
    <span className={"px-2 py-0.5 rounded text-xs font-medium " + colori[stato]}>
      {stato}
    </span>
  );
}

function Paginazione({
  totale,
  limit,
  offset,
  onCambia,
}: {
  totale: number;
  limit: number;
  offset: number;
  onCambia: (nuovoOffset: number) => void;
}): JSX.Element | null {
  if (totale <= limit) return null;
  const paginaCorrente = Math.floor(offset / limit) + 1;
  const paginaTotale = Math.ceil(totale / limit);
  return (
    <div className="flex items-center justify-between text-sm">
      <div className="text-slate-500">
        Pagina {paginaCorrente} di {paginaTotale}
      </div>
      <div className="flex gap-2">
        <button
          disabled={offset === 0}
          onClick={() => onCambia(Math.max(0, offset - limit))}
          className="rounded-md border border-slate-300 bg-white px-3 py-1 disabled:opacity-40"
        >
          Precedente
        </button>
        <button
          disabled={offset + limit >= totale}
          onClick={() => onCambia(offset + limit)}
          className="rounded-md border border-slate-300 bg-white px-3 py-1 disabled:opacity-40"
        >
          Successiva
        </button>
      </div>
    </div>
  );
}

function formatData(iso: string): string {
  const d = new Date(iso);
  return (
    d.toLocaleDateString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      year: "2-digit",
    }) +
    " " +
    d.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })
  );
}
