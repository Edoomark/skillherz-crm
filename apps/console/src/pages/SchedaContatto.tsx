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
    return <div className="text-sm text-brand-muted">Caricamento…</div>;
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
        className="text-sm font-semibold text-brand-muted hover:text-brand-purple transition-colors"
      >
        ← Torna alla lista
      </button>

      <IntestazioneContatto riga={r} />

      {r.pii_riservate && (
        <div className="text-sm text-amber-800 bg-amber-50 border border-amber-200 rounded-brand px-4 py-3">
          I dati di contatto sono nascosti finché il genitore non conferma il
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

      <div className="sh-card p-6 space-y-4">
        <div>
          <div className="sh-section-label">Operatore</div>
          <h3 className="text-lg font-bold mt-0.5">Aggiornamento</h3>
        </div>

        <label className="block">
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Stato
          </span>
          <select
            value={stato}
            onChange={(e) => setStato(e.target.value as StatoInvio)}
            disabled={r.pii_riservate}
            className="sh-input w-full px-3.5 py-2 text-sm disabled:bg-brand-bg disabled:text-brand-light"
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
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            Note
          </span>
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="aggiungi una nota (es. ricontattato il …)"
            rows={4}
            className="sh-input w-full px-3.5 py-2 text-sm"
          />
        </label>

        {salva.error && (
          <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-brand-sm px-3 py-2">
            {salva.error instanceof Error ? salva.error.message : "errore"}
          </div>
        )}
        {salva.isSuccess && (
          <div className="text-sm text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-brand-sm px-3 py-2">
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
            className="sh-btn-primary px-4 py-2 text-sm"
          >
            {salva.isPending ? "Salvo…" : "Salva"}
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
    <div className="sh-card p-6 relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full opacity-10 blur-2xl sh-grad-bg"
      />
      <div className="sh-section-label">Contatto</div>
      <h2 className="text-2xl font-extrabold tracking-tight mt-1">
        {nomeMostrato}
      </h2>
      <div className="text-sm text-brand-muted mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span>{riga.cliente_nome}</span>
        <span className="text-brand-light">·</span>
        <span>{riga.sito_nome}</span>
        <span className="text-brand-light">·</span>
        <span>
          modulo <strong className="text-brand-text">{riga.modulo_nome}</strong>
        </span>
        {riga.campagna && (
          <>
            <span className="text-brand-light">·</span>
            <span>campagna {riga.campagna}</span>
          </>
        )}
        {riga.prova && (
          <span className="sh-badge-pink ml-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
            invio di test
          </span>
        )}
      </div>
    </div>
  );
}

function SezioneDati({ riga }: { riga: InvioDettaglio }): JSX.Element {
  return (
    <div className="sh-card p-6">
      <div className="sh-section-label">Dati di contatto</div>
      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <Campo
          etichetta="Email"
          valore={riga.pii_riservate ? "***" : riga.email || "—"}
        />
        <Campo
          etichetta="Telefono"
          valore={riga.pii_riservate ? "***" : riga.telefono || "—"}
        />
        <Campo
          etichetta="Nome"
          valore={riga.pii_riservate ? "***" : riga.nome || "—"}
        />
        <Campo
          etichetta="Cognome"
          valore={riga.pii_riservate ? "***" : riga.cognome || "—"}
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
    <div className="sh-card p-6">
      <div className="sh-section-label">Dati del modulo</div>
      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        {Object.entries(dati).map(([k, v]) => (
          <Campo key={k} etichetta={k} valore={String(v ?? "—")} />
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
    <div className="sh-card p-6">
      <div className="sh-section-label">Consensi</div>
      <dl className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <Campo
          etichetta="Privacy"
          valore={riga.consenso_privacy ? "sì" : "no"}
        />
        <Campo
          etichetta="Marketing"
          valore={
            riga.consenso_marketing === null
              ? "non chiesto"
              : riga.consenso_marketing
                ? "sì"
                : "no"
          }
        />
        <Campo etichetta="Versione" valore={riga.consenso_versione} />
        {riga.maggiore_14 !== null && (
          <Campo
            etichetta="Maggiore di 14"
            valore={riga.maggiore_14 ? "sì" : "no (minore)"}
          />
        )}
      </dl>

      {consenso && (
        <div className="mt-5 border-t border-brand-border pt-5">
          <div className="sh-section-label">Consenso del genitore</div>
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
                  : "—"
              }
            />
          </dl>
          {consenso.scaduto && consenso.esito === "in_attesa" && (
            <div className="mt-3 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-brand-sm px-3 py-2">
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
    <div className="sh-card p-6">
      <div className="sh-section-label">Tracking</div>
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
    <div className="sh-card p-6">
      <div className="sh-section-label">Cronologia</div>
      <ol className="mt-4 space-y-3 relative">
        {eventi.map((e, i) => (
          <li key={e.id} className="flex gap-4 text-sm relative">
            <div className="flex-shrink-0 w-32 text-xs text-brand-muted pt-1">
              {new Date(e.creato_il).toLocaleString("it-IT")}
            </div>
            <div className="relative flex-shrink-0">
              <span className="inline-block w-2.5 h-2.5 rounded-full sh-grad-bg mt-2" />
              {i < eventi.length - 1 && (
                <span className="absolute left-1/2 top-5 bottom-[-12px] w-px -translate-x-1/2 bg-brand-border" />
              )}
            </div>
            <div className="flex-1">
              <div className="font-semibold text-brand-text">
                {descriviAzione(e.azione, e.dati)}
              </div>
              <div className="text-xs text-brand-muted">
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
    return "Nota: " + (nota.length > 80 ? nota.slice(0, 80) + "…" : nota);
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
      <dt className="text-[11px] font-bold uppercase tracking-wider text-brand-muted">
        {etichetta}
      </dt>
      <dd className="mt-0.5 text-brand-text break-words">{valore}</dd>
    </div>
  );
}
