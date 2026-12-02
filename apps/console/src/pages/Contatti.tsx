import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  apiGet,
  type RigaInvio,
  type RispostaListaInvii,
  type RispostaSiti,
  type Sito,
  type StatoInvio,
} from "../api";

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
  const [sitoId, setSitoId] = useState("");
  const [moduloId, setModuloId] = useState("");
  const [q, setQ] = useState("");
  const [limit] = useState(50);
  const [offset, setOffset] = useState(0);

  const sitiQuery = useQuery({
    queryKey: ["siti"],
    queryFn: () => apiGet<RispostaSiti>("/v1/siti"),
    staleTime: 5 * 60 * 1000,
  });

  const moduliFiltrati = useMemo(() => {
    if (!sitiQuery.data) return [];
    if (!sitoId) {
      return sitiQuery.data.siti.flatMap((s: Sito) =>
        s.moduli.map((m) => ({ ...m, sito_nome: s.nome })),
      );
    }
    const sito = sitiQuery.data.siti.find((s: Sito) => s.id === sitoId);
    return sito ? sito.moduli.map((m) => ({ ...m, sito_nome: sito.nome })) : [];
  }, [sitiQuery.data, sitoId]);

  const query = useQuery({
    queryKey: ["invii", { stato, sitoId, moduloId, q, limit, offset }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (stato !== "tutti") params.set("stato", stato);
      if (sitoId) params.set("sito_id", sitoId);
      if (moduloId) params.set("modulo_id", moduloId);
      if (q.trim()) params.set("q", q.trim());
      params.set("limit", String(limit));
      params.set("offset", String(offset));
      return apiGet<RispostaListaInvii>("/v1/invii?" + params.toString());
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <div className="sh-section-label">Inbox</div>
          <h2 className="text-2xl font-extrabold tracking-tight">
            <span className="sh-grad-text">Contatti</span>
          </h2>
        </div>
      </div>

      <div className="sh-card p-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Stato
          </label>
          <select
            value={stato}
            onChange={(e) => {
              setStato(e.target.value as StatoInvio | "tutti");
              setOffset(0);
            }}
            className="sh-input px-2.5 py-2 text-sm"
          >
            {STATI.map((s) => (
              <option key={s} value={s}>
                {s === "tutti" ? "tutti gli stati" : s}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Sito
          </label>
          <select
            value={sitoId}
            onChange={(e) => {
              setSitoId(e.target.value);
              setModuloId("");
              setOffset(0);
            }}
            className="sh-input px-2.5 py-2 text-sm"
          >
            <option value="">tutti i siti</option>
            {sitiQuery.data?.siti.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Modulo
          </label>
          <select
            value={moduloId}
            onChange={(e) => {
              setModuloId(e.target.value);
              setOffset(0);
            }}
            className="sh-input px-2.5 py-2 text-sm"
          >
            <option value="">tutti i moduli</option>
            {moduliFiltrati.map((m) => (
              <option key={m.id} value={m.id}>
                {sitoId ? m.nome : `${m.sito_nome} — ${m.nome}`}
              </option>
            ))}
          </select>
        </div>
        <div className="flex-1 min-w-[220px]">
          <label className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Cerca (email, nome, campagna)
          </label>
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setOffset(0);
            }}
            placeholder="scrivi per filtrare…"
            className="sh-input w-full px-3.5 py-2 text-sm"
          />
        </div>
        <button
          onClick={() => query.refetch()}
          className="sh-btn-ghost px-4 py-2 text-sm"
        >
          Aggiorna
        </button>
      </div>

      {query.isLoading && (
        <div className="text-sm text-brand-muted">Caricamento…</div>
      )}
      {query.error && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-brand-sm px-3 py-2">
          {query.error instanceof Error ? query.error.message : "errore"}
        </div>
      )}
      {query.data && (
        <>
          <div className="text-xs text-brand-muted">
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
      <div className="text-sm text-brand-muted sh-card p-8 text-center">
        Nessun contatto trovato con questi filtri.
      </div>
    );
  }
  return (
    <div className="sh-card overflow-hidden">
      <table className="w-full text-sm">
        <thead className="bg-brand-bg text-left text-[11px] font-bold uppercase tracking-wider text-brand-muted">
          <tr>
            <th className="px-4 py-3">Data</th>
            <th className="px-4 py-3">Nome</th>
            <th className="px-4 py-3">Email</th>
            <th className="px-4 py-3">Sito</th>
            <th className="px-4 py-3">Modulo</th>
            <th className="px-4 py-3">Campagna</th>
            <th className="px-4 py-3">Stato</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-brand-border/70">
          {righe.map((r) => (
            <tr
              key={r.id}
              className="sh-row cursor-pointer"
              onClick={() => onApriContatto(r.id)}
            >
              <td className="px-4 py-3 text-brand-muted whitespace-nowrap">
                {formatData(r.creato_il)}
              </td>
              <td className="px-4 py-3 text-brand-text font-medium">
                {r.pii_riservate ? (
                  <span className="text-brand-light italic">
                    riservato (consenso pending)
                  </span>
                ) : (
                  [r.nome, r.cognome].filter(Boolean).join(" ") || "—"
                )}
              </td>
              <td className="px-4 py-3 text-brand-text">
                {r.pii_riservate ? (
                  <span className="text-brand-light">***</span>
                ) : (
                  r.email || "—"
                )}
              </td>
              <td className="px-4 py-3 text-brand-muted">{r.sito_nome}</td>
              <td className="px-4 py-3 text-brand-muted">
                {r.modulo_nome}
                {r.prova && (
                  <span className="sh-badge-pink ml-2 px-1.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                    test
                  </span>
                )}
              </td>
              <td className="px-4 py-3 text-brand-muted">{r.campagna || "—"}</td>
              <td className="px-4 py-3">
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
    nuovo: "sh-badge-blue",
    contattato: "sh-badge-green",
    archiviato: "bg-slate-200 text-slate-700 border border-slate-300",
    spam: "bg-red-100 text-red-700 border border-red-200",
    in_attesa_consenso: "bg-amber-100 text-amber-800 border border-amber-200",
    consenso_rifiutato:
      "bg-slate-100 text-slate-500 border border-slate-200",
  };
  return (
    <span
      className={
        "px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide " +
        colori[stato]
      }
    >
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
      <div className="text-brand-muted">
        Pagina {paginaCorrente} di {paginaTotale}
      </div>
      <div className="flex gap-2">
        <button
          disabled={offset === 0}
          onClick={() => onCambia(Math.max(0, offset - limit))}
          className="sh-btn-ghost px-4 py-1.5 text-sm"
        >
          Precedente
        </button>
        <button
          disabled={offset + limit >= totale}
          onClick={() => onCambia(offset + limit)}
          className="sh-btn-ghost px-4 py-1.5 text-sm"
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
