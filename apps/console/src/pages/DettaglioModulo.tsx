import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  apiGet,
  apiPatch,
  apiPost,
  type CampoVersione,
  type ChiaveModulo,
  type KitInviato,
  type RispostaDettaglioModulo,
  type RispostaKit,
  type VersioneModulo,
} from "../api";
const API_BASE = import.meta.env.VITE_API_URL ?? "";

type Props = {
  moduloId: string;
  onIndietro: () => void;
};

export function DettaglioModulo({ moduloId, onIndietro }: Props): JSX.Element {
  const q = useQuery({
    queryKey: ["modulo", moduloId],
    queryFn: async () =>
      apiGet<RispostaDettaglioModulo>("/v1/moduli/" + moduloId),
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

  const { modulo, versioni, chiavi, statistiche } = q.data;

  return (
    <div className="max-w-4xl space-y-6">
      <button
        onClick={onIndietro}
        className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2"
      >
        ← Torna ai moduli
      </button>

      <div className="bg-white border border-slate-200 rounded-md p-5">
        <h2 className="text-xl font-semibold">{modulo.nome}</h2>
        <div className="text-sm text-slate-500 mt-1">
          {modulo.cliente_nome} • {modulo.sito_nome} • stato {modulo.stato}
        </div>
        {modulo.descrizione && (
          <p className="mt-3 text-sm text-slate-700">{modulo.descrizione}</p>
        )}
        <div className="mt-3 text-xs text-slate-500">
          {statistiche.totale_invii} invii totali ricevuti
        </div>
      </div>

      <SezioneVersioni moduloId={moduloId} versioni={versioni} />
      <SezioneChiavi moduloId={moduloId} chiavi={chiavi} />
      <SezioneKit
        moduloId={moduloId}
        modulo={modulo}
        versioni={versioni}
        chiavi={chiavi}
      />
    </div>
  );
}

function SezioneKit({
  moduloId,
  modulo,
  versioni,
  chiavi,
}: {
  moduloId: string;
  modulo: RispostaDettaglioModulo["modulo"];
  versioni: VersioneModulo[];
  chiavi: ChiaveModulo[];
}): JSX.Element {
  const q = useQuery({
    queryKey: ["kit", moduloId],
    queryFn: async () => apiGet<RispostaKit>("/v1/moduli/" + moduloId + "/kit"),
  });
  const [mostraPicker, setMostraPicker] = useState(false);
  const [chiaveId, setChiaveId] = useState("");

  const chiaviAttive = chiavi.filter((c) => c.stato === "attiva");
  const versioneAttiva = versioni.find((v) => v.attiva) ?? null;

  const [scaricamentoInCorso, setScaricamentoInCorso] = useState(false);
  async function scarica(): Promise<void> {
    const chiave = chiaviAttive.find((c) => c.id === chiaveId);
    if (!chiave || !versioneAttiva) return;
    setScaricamentoInCorso(true);
    try {
      // Lazy-load: jsPDF e' ~300 KB, non lo carichiamo finche' non serve.
      const { generaKitPdf } = await import("./kit-pdf");
      generaKitPdf({
        modulo_nome: modulo.nome,
        sito_nome: modulo.sito_nome,
        cliente_nome: modulo.cliente_nome,
        endpoint: (API_BASE || window.location.origin) + "/v1/submit",
        chiave: chiave.valore,
        ambiente: chiave.ambiente,
        consenso_versione: versioneAttiva.consenso_privacy_versione,
        campi_specifici: versioneAttiva.campi,
        richiede_maggiore_14: versioneAttiva.richiede_maggiore_14,
      });
    } finally {
      setScaricamentoInCorso(false);
    }
  }

  const kit = q.data?.kit ?? [];
  const puoScaricare = versioneAttiva && chiaviAttive.length > 0;

  return (
    <section className="bg-white border border-slate-200 rounded-md p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Kit integrazione</h3>
        <button
          onClick={() => setMostraPicker((v) => !v)}
          disabled={!puoScaricare}
          className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2 disabled:opacity-50 disabled:no-underline"
        >
          {mostraPicker ? "chiudi" : "↓ scarica kit PDF"}
        </button>
      </div>

      {!puoScaricare && (
        <div className="mt-3 text-xs text-slate-500">
          {!versioneAttiva
            ? "Prima pubblica una versione, poi potrai generare il kit."
            : "Prima crea almeno una chiave attiva, poi potrai generare il kit."}
        </div>
      )}

      {mostraPicker && puoScaricare && (
        <div className="mt-3 border border-slate-200 rounded-md p-4 bg-slate-50 space-y-3">
          <p className="text-xs text-slate-600">
            Il PDF contiene endpoint, chiave, campi attesi, snippet
            copia-incolla per HTML puro e un <strong>prompt pronto per Claude</strong>{" "}
            (o altro AI assistant) che lo sviluppatore del sito puo' incollare
            per ottenere l'integrazione nel proprio codice.
          </p>
          <label className="block">
            <span className="text-sm font-medium text-slate-700">
              Chiave da includere nel kit
            </span>
            <select
              value={chiaveId}
              onChange={(e) => setChiaveId(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">— seleziona —</option>
              {chiaviAttive.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.ambiente} · {c.valore.slice(0, 14)}…
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-2">
            <button
              onClick={() => void scarica()}
              disabled={!chiaveId || scaricamentoInCorso}
              className="bg-slate-900 text-white rounded-md px-3 py-1.5 text-sm hover:bg-slate-800 disabled:opacity-50"
            >
              {scaricamentoInCorso ? "Preparazione..." : "Scarica PDF"}
            </button>
          </div>
        </div>
      )}

      {kit.length > 0 && (
        <>
          <div className="mt-4 text-xs font-medium text-slate-500">
            Storico invii kit (via email, legacy — oggi stub)
          </div>
          <ul className="mt-2 space-y-2 text-sm">
            {kit.map((k) => (
              <KitRow key={k.id} kit={k} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function KitRow({ kit }: { kit: KitInviato }): JSX.Element {
  return (
    <li className="flex items-center justify-between border border-slate-200 rounded-md p-2 text-sm">
      <div className="min-w-0">
        <div className="font-medium">
          {kit.nome_destinatario || kit.email_destinatario}
        </div>
        {kit.nome_destinatario && (
          <div className="text-xs text-slate-500">{kit.email_destinatario}</div>
        )}
        <div className="text-xs text-slate-500 mt-0.5">
          {new Date(kit.creato_il).toLocaleString("it-IT")}
        </div>
      </div>
      <span
        className={
          "text-xs px-1.5 py-0.5 rounded font-medium " +
          (kit.esito === "simulato"
            ? "bg-slate-100 text-slate-600"
            : kit.esito === "inviato"
              ? "bg-green-100 text-green-800"
              : "bg-red-100 text-red-800")
        }
      >
        {kit.esito}
      </span>
    </li>
  );
}

function SezioneVersioni({
  moduloId,
  versioni,
}: {
  moduloId: string;
  versioni: VersioneModulo[];
}): JSX.Element {
  const [mostraForm, setMostraForm] = useState(false);
  return (
    <section className="bg-white border border-slate-200 rounded-md p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Versioni ({versioni.length})</h3>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2"
        >
          {mostraForm ? "chiudi" : "+ nuova versione"}
        </button>
      </div>
      {mostraForm && (
        <FormNuovaVersione
          moduloId={moduloId}
          onFatto={() => setMostraForm(false)}
        />
      )}
      <ul className="mt-3 space-y-3">
        {versioni.map((v) => (
          <VersioneRow key={v.id} moduloId={moduloId} versione={v} />
        ))}
      </ul>
    </section>
  );
}

function VersioneRow({
  moduloId,
  versione,
}: {
  moduloId: string;
  versione: VersioneModulo;
}): JSX.Element {
  const qc = useQueryClient();
  const pubblica = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true }>("/v1/moduli/" + moduloId + "/pubblica", {
        versione_id: versione.id,
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["modulo", moduloId] }),
  });

  return (
    <li className="border border-slate-200 rounded-md p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="font-medium">
            v{versione.numero}
            {versione.attiva && (
              <span className="ml-2 text-xs bg-green-100 text-green-800 px-1.5 py-0.5 rounded">
                attiva
              </span>
            )}
            {versione.richiede_maggiore_14 && (
              <span className="ml-2 text-xs bg-amber-100 text-amber-800 px-1.5 py-0.5 rounded">
                flusso minori
              </span>
            )}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {versione.pubblicata_il
              ? `pubblicata ${new Date(versione.pubblicata_il).toLocaleDateString("it-IT")}`
              : "bozza"}{" "}
            • consenso <code>{versione.consenso_privacy_versione}</code>
          </div>
        </div>
        {!versione.attiva && (
          <button
            onClick={() => {
              const conferma = versione.richiede_maggiore_14
                ? confirm(
                    "Questo modulo richiede il flusso minori. Serve il ruolo 'approvatore'. Pubblicare?",
                  )
                : true;
              if (conferma) pubblica.mutate();
            }}
            disabled={pubblica.isPending}
            className="text-sm bg-slate-900 text-white rounded-md px-3 py-1 hover:bg-slate-800 disabled:opacity-50 shrink-0"
          >
            {pubblica.isPending ? "..." : "pubblica"}
          </button>
        )}
      </div>
      {pubblica.error && (
        <div className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
          {pubblica.error instanceof Error ? pubblica.error.message : "errore"}
        </div>
      )}
      {versione.campi.length > 0 && (
        <div className="mt-3">
          <div className="text-xs uppercase tracking-wide text-slate-500 mb-1">
            Campi
          </div>
          <div className="flex flex-wrap gap-1">
            {versione.campi.map((c) => (
              <span
                key={c.nome}
                className="text-xs bg-slate-100 text-slate-700 px-2 py-0.5 rounded"
                title={c.tipo}
              >
                {c.nome}
                {c.obbligatorio && " *"}
              </span>
            ))}
          </div>
        </div>
      )}
    </li>
  );
}

function FormNuovaVersione({
  moduloId,
  onFatto,
}: {
  moduloId: string;
  onFatto: () => void;
}): JSX.Element {
  const qc = useQueryClient();
  const [campi, setCampi] = useState<CampoVersione[]>([
    { nome: "nome", tipo: "text", obbligatorio: true },
    { nome: "email", tipo: "email", obbligatorio: true },
  ]);
  const [testo, setTesto] = useState("");
  const [versioneConsenso, setVersioneConsenso] = useState("");
  const [richiedeMaggiore14, setRichiedeMaggiore14] = useState(false);

  const crea = useMutation({
    mutationFn: async () =>
      apiPost<{ ok: true; numero: number }>(
        "/v1/moduli/" + moduloId + "/versioni",
        {
          campi,
          consenso_privacy_testo: testo,
          consenso_privacy_versione: versioneConsenso,
          richiede_maggiore_14: richiedeMaggiore14,
        },
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["modulo", moduloId] });
      onFatto();
    },
  });

  return (
    <div className="mt-4 border border-slate-200 rounded-md p-4 bg-slate-50 space-y-4">
      <div>
        <div className="text-sm font-medium text-slate-700">Campi</div>
        <div className="mt-2 space-y-2">
          {campi.map((c, i) => (
            <div key={i} className="flex gap-2 items-center">
              <input
                value={c.nome}
                onChange={(e) =>
                  setCampi((v) =>
                    v.map((x, j) =>
                      j === i ? { ...x, nome: e.target.value } : x,
                    ),
                  )
                }
                placeholder="nome"
                className="rounded border border-slate-300 px-2 py-1 text-sm flex-1"
              />
              <select
                value={c.tipo}
                onChange={(e) =>
                  setCampi((v) =>
                    v.map((x, j) =>
                      j === i ? { ...x, tipo: e.target.value } : x,
                    ),
                  )
                }
                className="rounded border border-slate-300 px-2 py-1 text-sm"
              >
                <option value="text">text</option>
                <option value="email">email</option>
                <option value="tel">tel</option>
                <option value="number">number</option>
              </select>
              <label className="text-xs text-slate-700 flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={c.obbligatorio}
                  onChange={(e) =>
                    setCampi((v) =>
                      v.map((x, j) =>
                        j === i ? { ...x, obbligatorio: e.target.checked } : x,
                      ),
                    )
                  }
                />
                obbl.
              </label>
              <button
                onClick={() => setCampi((v) => v.filter((_, j) => j !== i))}
                className="text-xs text-red-700 hover:underline"
              >
                rimuovi
              </button>
            </div>
          ))}
          <button
            onClick={() =>
              setCampi((v) => [
                ...v,
                { nome: "", tipo: "text", obbligatorio: false },
              ])
            }
            className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-2"
          >
            + aggiungi campo
          </button>
        </div>
      </div>

      <label className="block">
        <span className="text-sm font-medium text-slate-700">
          Testo consenso privacy
        </span>
        <textarea
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          rows={3}
          placeholder="testo mostrato all'utente al momento dell'invio"
          className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
        />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="text-sm font-medium text-slate-700">
            ID versione consenso
          </span>
          <input
            value={versioneConsenso}
            onChange={(e) => setVersioneConsenso(e.target.value)}
            placeholder="es. v1-nomemodulo-20261026"
            className="mt-1 w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm"
          />
        </label>
        <label className="flex items-center gap-2 pt-6">
          <input
            type="checkbox"
            checked={richiedeMaggiore14}
            onChange={(e) => setRichiedeMaggiore14(e.target.checked)}
          />
          <span className="text-sm text-slate-700">
            Attiva flusso minori (richiede approvatore per pubblicare)
          </span>
        </label>
      </div>

      {crea.error && (
        <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
          {crea.error instanceof Error ? crea.error.message : "errore"}
        </div>
      )}

      <div className="flex gap-2">
        <button
          onClick={() => crea.mutate()}
          disabled={
            crea.isPending ||
            !testo ||
            !versioneConsenso ||
            campi.some((c) => c.nome.trim() === "")
          }
          className="bg-slate-900 text-white rounded-md px-4 py-2 text-sm font-medium hover:bg-slate-800 disabled:opacity-50"
        >
          {crea.isPending ? "Creo..." : "Crea versione"}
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

function SezioneChiavi({
  moduloId,
  chiavi,
}: {
  moduloId: string;
  chiavi: ChiaveModulo[];
}): JSX.Element {
  const qc = useQueryClient();
  const creaChiave = useMutation({
    mutationFn: async (ambiente: "test" | "live") =>
      apiPost<{ ok: true; valore: string }>(
        "/v1/moduli/" + moduloId + "/chiavi",
        { ambiente },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["modulo", moduloId] }),
  });

  return (
    <section className="bg-white border border-slate-200 rounded-md p-5">
      <div className="flex items-center justify-between">
        <h3 className="font-medium">Chiavi ({chiavi.length})</h3>
        <div className="flex gap-2">
          <button
            onClick={() => creaChiave.mutate("test")}
            disabled={creaChiave.isPending}
            className="text-sm bg-blue-600 text-white rounded-md px-3 py-1 hover:bg-blue-700 disabled:opacity-50"
          >
            + chiave test
          </button>
          <button
            onClick={() => {
              if (confirm("Generare una chiave LIVE? Vive in chiaro nelle landing di produzione."))
                creaChiave.mutate("live");
            }}
            disabled={creaChiave.isPending}
            className="text-sm bg-red-600 text-white rounded-md px-3 py-1 hover:bg-red-700 disabled:opacity-50"
          >
            + chiave live
          </button>
        </div>
      </div>
      {creaChiave.error && (
        <div className="mt-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
          {creaChiave.error instanceof Error
            ? creaChiave.error.message
            : "errore"}
        </div>
      )}
      <ul className="mt-3 space-y-2">
        {chiavi.map((k) => (
          <ChiaveRow key={k.id} moduloId={moduloId} chiave={k} />
        ))}
      </ul>
    </section>
  );
}

function ChiaveRow({
  moduloId,
  chiave,
}: {
  moduloId: string;
  chiave: ChiaveModulo;
}): JSX.Element {
  const qc = useQueryClient();
  const revoca = useMutation({
    mutationFn: async () => {
      const motivo = prompt("Motivo della revoca?") ?? "";
      return apiPatch<{ ok: true }>("/v1/chiavi/" + chiave.id, {
        revoca: true,
        motivo_revoca: motivo,
      });
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["modulo", moduloId] }),
  });

  return (
    <li className="flex items-center justify-between gap-3 border border-slate-200 rounded-md p-3 text-sm">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span
            className={
              "text-xs px-1.5 py-0.5 rounded font-medium " +
              (chiave.ambiente === "live"
                ? "bg-red-100 text-red-800"
                : "bg-blue-100 text-blue-800")
            }
          >
            {chiave.ambiente}
          </span>
          <span
            className={
              "text-xs px-1.5 py-0.5 rounded font-medium " +
              (chiave.stato === "attiva"
                ? "bg-green-100 text-green-800"
                : "bg-slate-200 text-slate-600")
            }
          >
            {chiave.stato}
          </span>
          <code className="font-mono text-xs text-slate-700 truncate">
            {chiave.valore}
          </code>
        </div>
        {chiave.domini_ammessi.length > 0 && (
          <div className="mt-1 text-xs text-slate-500">
            domini: {chiave.domini_ammessi.join(", ")}
          </div>
        )}
        {chiave.motivo_revoca && (
          <div className="mt-1 text-xs text-red-700">
            revocata: {chiave.motivo_revoca}
          </div>
        )}
      </div>
      <div className="flex gap-2 shrink-0">
        <button
          onClick={() => void navigator.clipboard.writeText(chiave.valore)}
          className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-2"
        >
          copia
        </button>
        {chiave.stato === "attiva" && (
          <button
            onClick={() => revoca.mutate()}
            disabled={revoca.isPending}
            className="text-xs text-red-700 hover:underline disabled:opacity-50"
          >
            revoca
          </button>
        )}
      </div>
    </li>
  );
}
