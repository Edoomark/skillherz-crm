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
    return <div className="text-sm text-slate-500">Caricamento...</div>;
  if (q.error)
    return (
      <div className="text-sm text-red-700">
        {q.error instanceof Error ? q.error.message : "errore"}
      </div>
    );
  const versioni = q.data?.versioni ?? [];

  return (
    <div className="max-w-4xl space-y-6">
      <div className="bg-white border border-slate-200 rounded-md p-5">
        <h2 className="text-xl font-semibold">Policy</h2>
        <p className="text-sm text-slate-500 mt-1">
          Pagine di informativa gestite dal CRM (D5 opzione A). I cookie
          restano su Iubenda.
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
    <section className="bg-white border border-slate-200 rounded-md p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-medium capitalize">{nome}</h3>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2"
        >
          {mostraForm ? "chiudi" : "+ nuova versione"}
        </button>
      </div>

      {pubblicata ? (
        <div className="mt-3 text-sm text-slate-600">
          Pubblica attiva: <strong>v{pubblicata.numero}</strong> dal{" "}
          {new Date(pubblicata.pubblicata_il!).toLocaleDateString("it-IT")}
        </div>
      ) : (
        <div className="mt-3 text-sm text-amber-700">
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
        <ul className="mt-4 space-y-2">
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
    <li className="border border-slate-200 rounded-md p-3">
      <div className="flex items-center justify-between">
        <div className="text-sm">
          <span className="font-medium">v{versione.numero}</span>
          {versione.pubblicata_il ? (
            <span className="ml-2 text-xs bg-green-100 text-green-800 px-1.5 py-0.5 rounded">
              pubblicata{" "}
              {new Date(versione.pubblicata_il).toLocaleDateString("it-IT")}
            </span>
          ) : (
            <span className="ml-2 text-xs bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
              bozza
            </span>
          )}
        </div>
        <button
          onClick={() => setEspanso((v) => !v)}
          className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-2"
        >
          {espanso ? "nascondi" : "mostra testo"}
        </button>
      </div>
      {versione.note_modifiche && (
        <div className="mt-1 text-xs text-slate-500">
          Note: {versione.note_modifiche}
        </div>
      )}
      {espanso && (
        <pre className="mt-2 text-xs bg-slate-50 border border-slate-200 rounded p-3 whitespace-pre-wrap">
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
    <div className="mt-4 border border-slate-200 rounded-md p-4 bg-slate-50 space-y-4">
      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          Testo (markdown)
        </span>
        <textarea
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          rows={10}
          placeholder="scrivi la policy..."
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm font-mono"
        />
      </label>

      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          Note modifiche (opzionale)
        </span>
        <input
          value={noteModifiche}
          onChange={(e) => setNoteModifiche(e.target.value)}
          placeholder="es. aggiornato il periodo di conservazione a 24 mesi"
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </label>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={pubblicaSubito}
          onChange={(e) => setPubblicaSubito(e.target.checked)}
        />
        <span className="text-sm text-slate-700">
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
          className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {crea.isPending ? "Creo..." : pubblicaSubito ? "Crea e pubblica" : "Crea bozza"}
        </button>
        <button
          onClick={onFatto}
          className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm hover:bg-slate-50"
        >
          Annulla
        </button>
      </div>
    </div>
  );
}
