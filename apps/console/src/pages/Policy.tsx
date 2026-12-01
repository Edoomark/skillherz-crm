import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiGet,
  apiPost,
  type PolicyVersione,
  type RispostaPolicies,
} from "../api";

const NOMI: Array<"privacy" | "termini"> = ["privacy", "termini"];

export function Policy(): JSX.Element {
  const q = useQuery({
    queryKey: ["policies"],
    queryFn: async () => apiGet<RispostaPolicies>("/v1/policies"),
  });

  if (q.isLoading)
    return <div className="text-sm text-brand-muted">Caricamento…</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  const versioni = q.data?.versioni ?? [];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="sh-card p-6">
        <div className="sh-section-label">Informative</div>
        <h2 className="text-2xl font-extrabold tracking-tight mt-0.5">
          <span className="sh-grad-text">Policy</span>
        </h2>
        <p className="text-sm text-brand-muted mt-2 leading-relaxed">
          Pagine di informativa gestite dal CRM (D5 opzione A). I cookie restano
          su Iubenda.
        </p>
      </div>

      {NOMI.map((nome) => (
        <GruppoPolicy
          key={nome}
          nome={nome}
          versioni={versioni.filter((v) => v.nome === nome)}
        />
      ))}
    </div>
  );
}

function GruppoPolicy({
  nome,
  versioni,
}: {
  nome: "privacy" | "termini";
  versioni: PolicyVersione[];
}): JSX.Element {
  const [mostraForm, setMostraForm] = useState(false);
  const pubblicata = versioni.find((v) => v.pubblicata_il !== null);
  return (
    <section className="sh-card p-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="sh-section-label">Policy</div>
          <h3 className="text-lg font-bold capitalize mt-0.5">{nome}</h3>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="sh-btn-ghost px-3.5 py-1.5 text-xs"
        >
          {mostraForm ? "chiudi" : "+ nuova versione"}
        </button>
      </div>

      {pubblicata ? (
        <div className="mt-4 text-sm text-brand-text">
          Pubblica attiva:{" "}
          <strong>v{pubblicata.numero}</strong> dal{" "}
          {new Date(pubblicata.pubblicata_il!).toLocaleDateString("it-IT")}
        </div>
      ) : (
        <div className="mt-4 text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-brand-sm px-3 py-2">
          Nessuna versione pubblica. Il GET pubblico ritorna 404 per ora.
        </div>
      )}

      {mostraForm && (
        <FormNuovaVersionePolicy
          nome={nome}
          onFatto={() => setMostraForm(false)}
        />
      )}

      {versioni.length > 0 && (
        <ul className="mt-5 space-y-2">
          {versioni.map((v) => (
            <PolicyRow key={v.id} versione={v} />
          ))}
        </ul>
      )}
    </section>
  );
}

function PolicyRow({ versione }: { versione: PolicyVersione }): JSX.Element {
  const [espanso, setEspanso] = useState(false);
  return (
    <li className="border border-brand-border rounded-brand p-4 bg-white">
      <div className="flex items-center justify-between gap-3">
        <div className="text-sm">
          <span className="font-bold text-brand-text">v{versione.numero}</span>
          {versione.pubblicata_il ? (
            <span className="ml-2 sh-badge-green text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
              pubblicata{" "}
              {new Date(versione.pubblicata_il).toLocaleDateString("it-IT")}
            </span>
          ) : (
            <span className="ml-2 sh-badge-purple text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full">
              bozza
            </span>
          )}
        </div>
        <button
          onClick={() => setEspanso((v) => !v)}
          className="text-xs font-semibold text-brand-purple hover:underline"
        >
          {espanso ? "nascondi" : "mostra testo"}
        </button>
      </div>
      {versione.note_modifiche && (
        <div className="mt-1.5 text-xs text-brand-muted">
          Note: {versione.note_modifiche}
        </div>
      )}
      {espanso && (
        <pre className="mt-3 text-xs bg-brand-bg border border-brand-border rounded-brand-sm p-3 whitespace-pre-wrap font-mono text-brand-text">
          {versione.testo}
        </pre>
      )}
    </li>
  );
}

function FormNuovaVersionePolicy({
  nome,
  onFatto,
}: {
  nome: "privacy" | "termini";
  onFatto: () => void;
}): JSX.Element {
  const qc = useQueryClient();
  const [testo, setTesto] = useState("");
  const [noteModifiche, setNoteModifiche] = useState("");
  const [pubblicaSubito, setPubblicaSubito] = useState(false);

  const crea = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true; numero: number }>("/v1/policies", {
        nome,
        testo,
        note_modifiche: noteModifiche || undefined,
        pubblica_subito: pubblicaSubito,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["policies"] });
      onFatto();
    },
  });

  return (
    <div className="mt-4 rounded-brand sh-grad-soft border border-brand-border p-5 space-y-4">
      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Testo (markdown)
        </span>
        <textarea
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          rows={10}
          placeholder="scrivi la policy…"
          className="sh-input w-full px-3.5 py-2 text-sm font-mono"
        />
      </label>

      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Note modifiche (opzionale)
        </span>
        <input
          value={noteModifiche}
          onChange={(e) => setNoteModifiche(e.target.value)}
          placeholder="es. aggiornato il periodo di conservazione a 24 mesi"
          className="sh-input w-full px-3.5 py-2 text-sm"
        />
      </label>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={pubblicaSubito}
          onChange={(e) => setPubblicaSubito(e.target.checked)}
          className="accent-brand-purple"
        />
        <span className="text-sm text-brand-text">
          Pubblica subito (altrimenti resta bozza)
        </span>
      </label>

      {crea.error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
          {crea.error instanceof Error ? crea.error.message : "errore"}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => crea.mutate()}
          disabled={crea.isPending || !testo}
          className="sh-btn-primary px-4 py-2 text-sm"
        >
          {crea.isPending
            ? "Creo…"
            : pubblicaSubito
              ? "Crea e pubblica"
              : "Crea bozza"}
        </button>
        <button onClick={onFatto} className="sh-btn-ghost px-4 py-2 text-sm">
          Annulla
        </button>
      </div>
    </div>
  );
}
