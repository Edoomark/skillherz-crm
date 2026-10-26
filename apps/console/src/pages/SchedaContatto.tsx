import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiGet,
  apiPatch,
  type ConsensoMinore,
  type EventoInvio,
  type InvioDettaglio,
  type RispostaDettaglioInvio,
  type RispostaEventi,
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

  const q = useQuery({
    queryKey: ["invio", invioId],
    queryFn: async () =>
      apiGet<RispostaDettaglioInvio>("/v1/invii/" + invioId),
  });

  const qEventi = useQuery({
    queryKey: ["invio-eventi", invioId],
    queryFn: async () =>
      apiGet<RispostaEventi>("/v1/invii/" + invioId + "/eventi"),
  });

  const [stato, setStato] = useState<StatoInvio | "">("");
  const [note, setNote] = useState("");

  useEffect(() => {
    if (q.data) {
      setStato(q.data.invio.stato);
      setNote(q.data.invio.note ?? "");
    }
  }, [q.data]);

  const salva = useMutation({
    mutationFn: async (patch: { stato?: StatoInvio; note?: string | null }) =>
      apiPatch<{ ok: true; id: string }>("/v1/invii/" + invioId, patch),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["invii"] });
      void qc.invalidateQueries({ queryKey: ["invio", invioId] });
      void qc.invalidateQueries({ queryKey: ["invio-eventi", invioId] });
    },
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

  const r = q.data.invio;
  const consenso = q.data.consenso;

  return (
    <div className="max-w-4xl space-y-6">
      <button
        onClick={onIndietro}
        className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2"
      >
        ← Torna alla lista
      </button>

      <IntestazioneContatto riga={r} />

      {r.pii_riservate && (
        <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-md px-3 py-2">
          I dati di contatto sono nascosti finche' il genitore non conferma il
          consenso (CONTESTO sez. 2 punto 6). Puoi vedere questa riga ma non
          modificarne lo stato dalla console.
        </div>
      )}

      <SezioneDati riga={r} />
      {Object.keys(r.dati_specifici).length > 0 && (
        <SezioneDatiSpecifici dati={r.dati_specifici} />
      )}
      <SezioneConsensi riga={r} consenso={consenso} />
      <SezioneTracking riga={r} />
      {qEventi.data && qEventi.data.eventi.length > 0 && (
        <SezioneTimeline eventi={qEventi.data.eventi} />
      )}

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
              const patch: { stato?: StatoInvio; note?: string | null } = {};
              if (stato && stato !== r.stato) patch.stato = stato as StatoInvio;
              if (note !== (r.note ?? "")) {
                patch.note = note === "" ? null : note;
              }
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

function IntestazioneContatto({
  riga,
}: {
  riga: InvioDettaglio;
}): JSX.Element {
  const nomeMostrato = riga.pii_riservate
    ? "Contatto riservato"
    : [riga.nome, riga.cognome].filter(Boolean).join(" ") || "Contatto";
  return (
    <div className="bg-white border border-slate-200 rounded-md p-5">
      <h2 className="text-xl font-semibold">{nomeMostrato}</h2>
      <div className="text-sm text-slate-500 mt-1">
        {riga.cliente_nome} • {riga.sito_nome} • modulo{" "}
        <strong>{riga.modulo_nome}</strong>
        {riga.campagna && ` • campagna ${riga.campagna}`}
        {riga.prova && (
          <span className="ml-2 text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
            invio di test
          </span>
        )}
      </div>
    </div>
  );
}

function SezioneDati({ riga }: { riga: InvioDettaglio }): JSX.Element {
  return (
    <div className="bg-white border border-slate-200 rounded-md p-5">
      <h3 className="font-medium">Dati di contatto</h3>
      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <Campo
          etichetta="Email"
          valore={riga.pii_riservate ? "***" : riga.email || "-"}
        />
        <Campo
          etichetta="Telefono"
          valore={riga.pii_riservate ? "***" : riga.telefono || "-"}
        />
        <Campo
          etichetta="Nome"
          valore={riga.pii_riservate ? "***" : riga.nome || "-"}
        />
        <Campo
          etichetta="Cognome"
          valore={riga.pii_riservate ? "***" : riga.cognome || "-"}
        />
        <Campo
          etichetta="Ricevuto"
          valore={new Date(riga.creato_il).toLocaleString("it-IT")}
        />
        <Campo
          etichetta="Aggiornato"
          valore={new Date(riga.aggiornato_il).toLocaleString("it-IT")}
        />
      </dl>
    </div>
  );
}

function SezioneDatiSpecifici({
  dati,
}: {
  dati: Record<string, unknown>;
}): JSX.Element {
  return (
    <div className="bg-white border border-slate-200 rounded-md p-5">
      <h3 className="font-medium">Dati del modulo</h3>
      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {Object.entries(dati).map(([k, v]) => (
          <Campo key={k} etichetta={k} valore={String(v ?? "-")} />
        ))}
      </dl>
    </div>
  );
}

function SezioneConsensi({
  riga,
  consenso,
}: {
  riga: InvioDettaglio;
  consenso: ConsensoMinore | null;
}): JSX.Element {
  return (
    <div className="bg-white border border-slate-200 rounded-md p-5">
      <h3 className="font-medium">Consensi</h3>
      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <Campo
          etichetta="Privacy"
          valore={riga.consenso_privacy ? "si" : "no"}
        />
        <Campo
          etichetta="Marketing"
          valore={
            riga.consenso_marketing === null
              ? "non chiesto"
              : riga.consenso_marketing
                ? "si"
                : "no"
          }
        />
        <Campo etichetta="Versione" valore={riga.consenso_versione} />
        {riga.maggiore_14 !== null && (
          <Campo
            etichetta="Maggiore di 14"
            valore={riga.maggiore_14 ? "si" : "no (minore)"}
          />
        )}
      </dl>

      {consenso && (
        <div className="mt-4 border-t border-slate-200 pt-4">
          <h4 className="text-sm font-medium text-slate-700">
            Consenso del genitore
          </h4>
          <dl className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
            <Campo etichetta="Esito" valore={consenso.esito} />
            <Campo
              etichetta="Email genitore"
              valore={consenso.email_genitore}
            />
            <Campo
              etichetta="Scadenza"
              valore={new Date(consenso.scadenza_il).toLocaleString("it-IT")}
            />
            <Campo
              etichetta="Risposto il"
              valore={
                consenso.risposto_il
                  ? new Date(consenso.risposto_il).toLocaleString("it-IT")
                  : "-"
              }
            />
          </dl>
          {consenso.scaduto && consenso.esito === "in_attesa" && (
            <div className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md px-2 py-1">
              Link scaduto. Serve rigenerarlo per ricontattare il genitore.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function SezioneTracking({ riga }: { riga: InvioDettaglio }): JSX.Element {
  const utm = [riga.utm_source, riga.utm_medium, riga.utm_campaign].filter(
    Boolean,
  );
  if (
    utm.length === 0 &&
    !riga.pagina &&
    !riga.origin &&
    riga.secondi_compilazione === null
  ) {
    return <></>;
  }
  return (
    <div className="bg-white border border-slate-200 rounded-md p-5">
      <h3 className="font-medium">Tracking</h3>
      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {riga.pagina && <Campo etichetta="Pagina" valore={riga.pagina} />}
        {riga.origin && <Campo etichetta="Origin" valore={riga.origin} />}
        {riga.utm_source && (
          <Campo etichetta="UTM source" valore={riga.utm_source} />
        )}
        {riga.utm_medium && (
          <Campo etichetta="UTM medium" valore={riga.utm_medium} />
        )}
        {riga.utm_campaign && (
          <Campo etichetta="UTM campaign" valore={riga.utm_campaign} />
        )}
        {riga.secondi_compilazione !== null && (
          <Campo
            etichetta="Secondi di compilazione"
            valore={String(riga.secondi_compilazione)}
          />
        )}
        {riga.ip && !riga.pii_riservate && (
          <Campo etichetta="IP" valore={riga.ip} />
        )}
      </dl>
    </div>
  );
}

function SezioneTimeline({
  eventi,
}: {
  eventi: EventoInvio[];
}): JSX.Element {
  return (
    <div className="bg-white border border-slate-200 rounded-md p-5">
      <h3 className="font-medium">Cronologia</h3>
      <ol className="mt-3 space-y-3">
        {eventi.map((e) => (
          <li key={e.id} className="flex gap-3 text-sm">
            <div className="flex-shrink-0 w-32 text-xs text-slate-500">
              {new Date(e.creato_il).toLocaleString("it-IT")}
            </div>
            <div className="flex-1">
              <div className="font-medium text-slate-900">
                {descriviAzione(e.azione, e.dati)}
              </div>
              <div className="text-xs text-slate-500">
                {e.membro_nome || e.membro_email || "sistema"}
              </div>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function descriviAzione(
  azione: string,
  dati: Record<string, unknown>,
): string {
  if (azione === "cambio_stato") {
    return `Stato ${dati.stato_vecchio} → ${dati.stato_nuovo}`;
  }
  if (azione === "nota_aggiornata") {
    const nota = String(dati.note ?? "");
    if (nota === "") return "Nota rimossa";
    return "Nota: " + (nota.length > 80 ? nota.slice(0, 80) + "..." : nota);
  }
  return azione;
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
      <dd className="mt-0.5 text-slate-900 break-words">{valore}</dd>
    </div>
  );
}
