import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiGet,
  apiPatch,
  type RispostaListaInvii,
  type RigaInvio,
  type StatoInvio,
} from "../api";

const STATI_MODIFICABILI: StatoInvio[] = [
  "nuovo",
  "contattato",
  "archiviato",
  "spam",
  "consenso_rifiutato",
];

type Props = {
  invioId: string;
  onIndietro: () => void;
};

export function SchedaContatto({ invioId, onIndietro }: Props): JSX.Element {
  const qc = useQueryClient();

  // Riusiamo il GET lista con un filtro per prendere l'unica riga che ci serve.
  // Quando ci sara' un endpoint `GET /v1/invii/:id` dedicato (con `dati_specifici`
  // e consensi), si sposta qui.
  const q = useQuery({
    queryKey: ["invio", invioId],
    queryFn: async () =>
      apiGet<RispostaListaInvii>("/v1/invii?limit=200"),
    select: (data) => data.righe.find((r) => r.id === invioId) ?? null,
  });

  const [stato, setStato] = useState<StatoInvio | "">("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (q.data) {
      setStato(q.data.stato);
    }
  }, [q.data]);

  const salva = useMutation({
    mutationFn: async (patch: { stato?: StatoInvio; note?: string }) =>
      apiPatch<{ ok: true; id: string }>("/v1/invii/" + invioId, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["invii"] });
      void qc.invalidateQueries({ queryKey: ["invio", invioId] });
    },
  });

  if (q.isLoading) return <div className="text-sm text-slate-500">Caricamento...</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  if (!q.data) {
    return (
      <div className="text-sm text-slate-500">
        Contatto non trovato.{" "}
        <button className="underline" onClick={onIndietro}>
          Torna alla lista
        </button>
      </div>
    );
  }

  const r: RigaInvio = q.data;

  return (
    <div className="max-w-3xl space-y-6">
      <button
        onClick={onIndietro}
        className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2"
      >
        ← Torna alla lista
      </button>

      <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <div>
          <h2 className="text-lg font-semibold">
            {r.pii_riservate
              ? "Contatto riservato"
              : [r.nome, r.cognome].filter(Boolean).join(" ") || "Contatto"}
          </h2>
          <div className="text-sm text-slate-500">
            {r.modulo_nome} • {r.sito_nome}
            {r.campagna && ` • campagna ${r.campagna}`}
          </div>
        </div>

        {r.pii_riservate && (
          <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
            I dati di contatto sono nascosti finche' il genitore non conferma il
            consenso. Puoi vedere questa riga ma non modificarne lo stato.
          </div>
        )}

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
          <Campo
            etichetta="Email"
            valore={r.pii_riservate ? "***" : r.email || "-"}
          />
          <Campo
            etichetta="Telefono"
            valore={r.pii_riservate ? "***" : r.telefono || "-"}
          />
          <Campo etichetta="Ricevuto" valore={new Date(r.creato_il).toLocaleString("it-IT")} />
          <Campo
            etichetta="Tipo invio"
            valore={r.prova ? "test" : "produzione"}
          />
          {r.maggiore_14 !== null && (
            <Campo
              etichetta="Maggiore di 14"
              valore={r.maggiore_14 ? "si" : "no (minore)"}
            />
          )}
        </dl>
      </div>

      <div className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
        <h3 className="font-medium">Aggiornamento</h3>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Stato</span>
          <select
            value={stato}
            onChange={(e) => setStato(e.target.value as StatoInvio)}
            disabled={r.pii_riservate}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50 disabled:text-slate-400"
          >
            {!STATI_MODIFICABILI.includes(stato as StatoInvio) && stato && (
              <option value={stato}>{stato}</option>
            )}
            {STATI_MODIFICABILI.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-sm font-medium text-slate-700">Note</span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="aggiungi una nota (es. ricontattato il ...)"
            rows={4}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>

        {salva.error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
            {salva.error instanceof Error ? salva.error.message : "errore"}
          </div>
        )}
        {salva.isSuccess && (
          <div className="text-sm text-green-800 bg-green-50 border border-green-200 rounded-md px-3 py-2">
            Aggiornato.
          </div>
        )}

        <div className="flex gap-2">
          <button
            onClick={() => {
              const patch: { stato?: StatoInvio; note?: string } = {};
              if (stato && stato !== r.stato) patch.stato = stato as StatoInvio;
              if (note) patch.note = note;
              if (Object.keys(patch).length > 0) salva.mutate(patch);
            }}
            disabled={salva.isPending || r.pii_riservate}
            className="rounded-md bg-slate-900 text-white px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
          >
            {salva.isPending ? "Salvo..." : "Salva"}
          </button>
        </div>
      </div>
    </div>
  );
}

function Campo({
  etichetta,
  valore,
}: {
  etichetta: string;
  valore: string;
}): JSX.Element {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-slate-500">
        {etichetta}
      </dt>
      <dd className="mt-0.5 text-slate-900">{valore}</dd>
    </div>
  );
}
