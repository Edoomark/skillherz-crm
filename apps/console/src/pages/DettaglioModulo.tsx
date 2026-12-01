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
    return <div className="text-sm text-brand-muted">Caricamento…</div>;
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
        className="text-sm font-semibold text-brand-muted hover:text-brand-purple transition-colors"
      >
        ← Torna ai moduli
      </button>

      <div className="sh-card p-6 relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full opacity-10 blur-2xl sh-grad-bg"
        />
        <div className="sh-section-label">Modulo</div>
        <h2 className="text-2xl font-extrabold tracking-tight mt-1">
          {modulo.nome}
        </h2>
        <div className="text-sm text-brand-muted mt-1">
          {modulo.cliente_nome} · {modulo.sito_nome}
          <span className="mx-2 text-brand-light">·</span>
          <span className="sh-badge-purple px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
            {modulo.stato}
          </span>
        </div>
        {modulo.descrizione && (
          <p className="mt-4 text-sm text-brand-text leading-relaxed">
            {modulo.descrizione}
          </p>
        )}
        <div className="mt-4 inline-flex items-baseline gap-2">
          <span className="text-3xl font-extrabold sh-grad-text leading-none">
            {statistiche.totale_invii}
          </span>
          <span className="text-xs font-semibold uppercase tracking-wider text-brand-muted">
            invii totali
          </span>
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
      // Lazy-load: jsPDF è ~300 KB, non lo carichiamo finché non serve.
      const { generaKitPdf } = await import("./kit-pdf");
      await generaKitPdf({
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
    <section className="sh-card p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <div className="sh-section-label">Integrazione sviluppatore</div>
          <h3 className="text-lg font-bold mt-0.5">Kit integrazione</h3>
        </div>
        <button
          onClick={() => setMostraPicker((v) => !v)}
          disabled={!puoScaricare}
          className="sh-btn-primary px-4 py-2.5 text-sm disabled:cursor-not-allowed"
        >
          {mostraPicker ? "Chiudi" : "↓ Scarica kit PDF"}
        </button>
      </div>

      {!puoScaricare && (
        <div className="mt-4 text-xs text-brand-muted">
          {!versioneAttiva
            ? "Prima pubblica una versione, poi potrai generare il kit."
            : "Prima crea almeno una chiave attiva, poi potrai generare il kit."}
        </div>
      )}

      {mostraPicker && puoScaricare && (
        <div className="mt-4 rounded-brand sh-grad-soft border border-brand-border p-5 space-y-3">
          <p className="text-xs text-brand-text leading-relaxed">
            Il PDF SkillHerz contiene endpoint, chiave, campi attesi, snippet
            copia-incolla per HTML puro e un{" "}
            <strong>prompt pronto per Claude</strong> (o altro AI assistant) che
            lo sviluppatore del sito può incollare per ottenere l'integrazione
            nel proprio codice.
          </p>
          <label className="block">
            <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
              Chiave da includere nel kit
            </span>
            <select
              value={chiaveId}
              onChange={(e) => setChiaveId(e.target.value)}
              className="sh-input w-full px-3.5 py-2 text-sm"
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
              className="sh-btn-primary px-4 py-2 text-sm"
            >
              {scaricamentoInCorso ? "Preparazione…" : "Scarica PDF"}
            </button>
          </div>
        </div>
      )}

      {kit.length > 0 && (
        <>
          <div className="mt-6 sh-section-label">
            Storico invii kit (legacy)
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
  const esitoClass =
    kit.esito === "simulato"
      ? "bg-slate-100 text-slate-600 border border-slate-200"
      : kit.esito === "inviato"
        ? "sh-badge-green"
        : "bg-red-100 text-red-800 border border-red-200";
  return (
    <li className="flex items-center justify-between rounded-brand-sm border border-brand-border p-3 text-sm bg-white">
      <div className="min-w-0">
        <div className="font-semibold text-brand-text">
          {kit.nome_destinatario || kit.email_destinatario}
        </div>
        {kit.nome_destinatario && (
          <div className="text-xs text-brand-muted">
            {kit.email_destinatario}
          </div>
        )}
        <div className="text-xs text-brand-light mt-0.5">
          {new Date(kit.creato_il).toLocaleString("it-IT")}
        </div>
      </div>
      <span
        className={
          "text-[11px] px-2.5 py-0.5 rounded-full font-semibold tracking-wide " +
          esitoClass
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
    <section className="sh-card p-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="sh-section-label">Schema e consenso</div>
          <h3 className="text-lg font-bold mt-0.5">
            Versioni{" "}
            <span className="text-brand-muted font-semibold">
              ({versioni.length})
            </span>
          </h3>
        </div>
        <button
          onClick={() => setMostraForm((v) => !v)}
          className="sh-btn-ghost px-3.5 py-1.5 text-xs"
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
      <ul className="mt-4 space-y-3">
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
    <li className="border border-brand-border rounded-brand p-4 bg-white">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-bold text-brand-text">v{versione.numero}</span>
            {versione.attiva && (
              <span className="sh-badge-green px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                attiva
              </span>
            )}
            {versione.richiede_maggiore_14 && (
              <span className="sh-badge-pink px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider">
                flusso minori
              </span>
            )}
          </div>
          <div className="text-xs text-brand-muted mt-1">
            {versione.pubblicata_il
              ? `pubblicata ${new Date(versione.pubblicata_il).toLocaleDateString("it-IT")}`
              : "bozza"}{" "}
            · consenso{" "}
            <code className="px-1.5 py-0.5 rounded bg-brand-bg text-brand-purple text-[11px]">
              {versione.consenso_privacy_versione}
            </code>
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
            className="sh-btn-primary px-3.5 py-1.5 text-xs shrink-0"
          >
            {pubblica.isPending ? "…" : "pubblica"}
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
          <div className="sh-section-label mb-1.5">Campi</div>
          <div className="flex flex-wrap gap-1.5">
            {versione.campi.map((c) => (
              <span
                key={c.nome}
                className="text-[11px] bg-brand-bg text-brand-text px-2 py-0.5 rounded-full border border-brand-border font-medium"
                title={c.tipo}
              >
                {c.nome}
                {c.obbligatorio && (
                  <span className="text-brand-pink">*</span>
                )}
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
    <div className="mt-4 rounded-brand sh-grad-soft border border-brand-border p-5 space-y-4">
      <div>
        <div className="sh-section-label mb-2">Campi</div>
        <div className="space-y-2">
          {campi.map((c, i) => (
            <div key={i} className="flex gap-2 items-center flex-wrap">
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
                className="sh-input px-3 py-1.5 text-sm flex-1 min-w-[140px]"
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
                className="sh-input px-2.5 py-1.5 text-sm"
              >
                <option value="text">text</option>
                <option value="email">email</option>
                <option value="tel">tel</option>
                <option value="number">number</option>
              </select>
              <label className="text-xs text-brand-text flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={c.obbligatorio}
                  onChange={(e) =>
                    setCampi((v) =>
                      v.map((x, j) =>
                        j === i
                          ? { ...x, obbligatorio: e.target.checked }
                          : x,
                      ),
                    )
                  }
                  className="accent-brand-purple"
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
            className="text-xs font-semibold text-brand-purple hover:underline"
          >
            + aggiungi campo
          </button>
        </div>
      </div>

      <label className="block">
        <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
          Testo consenso privacy
        </span>
        <textarea
          value={testo}
          onChange={(e) => setTesto(e.target.value)}
          rows={3}
          placeholder="testo mostrato all'utente al momento dell'invio"
          className="sh-input w-full px-3.5 py-2 text-sm"
        />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="block">
          <span className="block text-[11px] font-semibold tracking-wide uppercase text-brand-muted mb-1">
            ID versione consenso
          </span>
          <input
            value={versioneConsenso}
            onChange={(e) => setVersioneConsenso(e.target.value)}
            placeholder="es. v1-nomemodulo-20261026"
            className="sh-input w-full px-3.5 py-2 text-sm"
          />
        </label>
        <label className="flex items-center gap-2 pt-6">
          <input
            type="checkbox"
            checked={richiedeMaggiore14}
            onChange={(e) => setRichiedeMaggiore14(e.target.checked)}
            className="accent-brand-purple"
          />
          <span className="text-sm text-brand-text">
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
          className="sh-btn-primary px-4 py-2 text-sm"
        >
          {crea.isPending ? "Creo…" : "Crea versione"}
        </button>
        <button onClick={onFatto} className="sh-btn-ghost px-4 py-2 text-sm">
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
    <section className="sh-card p-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <div className="sh-section-label">API</div>
          <h3 className="text-lg font-bold mt-0.5">
            Chiavi{" "}
            <span className="text-brand-muted font-semibold">
              ({chiavi.length})
            </span>
          </h3>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => creaChiave.mutate("test")}
            disabled={creaChiave.isPending}
            className="sh-btn-ghost px-3.5 py-1.5 text-xs"
          >
            + chiave test
          </button>
          <button
            onClick={() => {
              if (
                confirm(
                  "Generare una chiave LIVE? Vive in chiaro nelle landing di produzione.",
                )
              )
                creaChiave.mutate("live");
            }}
            disabled={creaChiave.isPending}
            className="sh-btn-primary px-3.5 py-1.5 text-xs"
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
      <ul className="mt-4 space-y-2">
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

  const ambienteClass =
    chiave.ambiente === "live"
      ? "sh-badge-pink"
      : "sh-badge-blue";
  const statoClass =
    chiave.stato === "attiva"
      ? "sh-badge-green"
      : "bg-slate-200 text-slate-600 border border-slate-300";

  return (
    <li className="flex items-center justify-between gap-3 border border-brand-border rounded-brand-sm p-3.5 text-sm bg-white hover:border-brand-border-active transition-colors">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={
              "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full " +
              ambienteClass
            }
          >
            {chiave.ambiente}
          </span>
          <span
            className={
              "text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full " +
              statoClass
            }
          >
            {chiave.stato}
          </span>
          <code className="font-mono text-xs text-brand-text truncate">
            {chiave.valore}
          </code>
        </div>
        {chiave.domini_ammessi.length > 0 && (
          <div className="mt-1 text-xs text-brand-muted">
            domini: {chiave.domini_ammessi.join(", ")}
          </div>
        )}
        {chiave.motivo_revoca && (
          <div className="mt-1 text-xs text-red-700">
            revocata: {chiave.motivo_revoca}
          </div>
        )}
      </div>
      <div className="flex gap-3 shrink-0">
        <button
          onClick={() => void navigator.clipboard.writeText(chiave.valore)}
          className="text-xs font-semibold text-brand-purple hover:underline"
        >
          copia
        </button>
        {chiave.stato === "attiva" && (
          <button
            onClick={() => revoca.mutate()}
            disabled={revoca.isPending}
            className="text-xs font-semibold text-red-700 hover:underline disabled:opacity-50"
          >
            revoca
          </button>
        )}
      </div>
    </li>
  );
}
