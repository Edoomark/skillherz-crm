import { useQuery } from "@tanstack/react-query";
import {
  apiGet,
  type ChiaveModulo,
  type RispostaDettaglioModulo,
  type VersioneModulo,
} from "../api";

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

      <section className="bg-white border border-slate-200 rounded-md p-5">
        <h3 className="font-medium">Versioni ({versioni.length})</h3>
        <ul className="mt-3 space-y-3">
          {versioni.map((v) => (
            <VersioneRow key={v.id} versione={v} />
          ))}
        </ul>
      </section>

      <section className="bg-white border border-slate-200 rounded-md p-5">
        <h3 className="font-medium">Chiavi ({chiavi.length})</h3>
        <ul className="mt-3 space-y-2">
          {chiavi.map((k) => (
            <ChiaveRow key={k.id} chiave={k} />
          ))}
        </ul>
      </section>
    </div>
  );
}

function VersioneRow({ versione }: { versione: VersioneModulo }): JSX.Element {
  return (
    <li className="border border-slate-200 rounded-md p-4">
      <div className="flex items-start justify-between">
        <div>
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
      </div>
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

function ChiaveRow({ chiave }: { chiave: ChiaveModulo }): JSX.Element {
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
      <button
        onClick={() => void navigator.clipboard.writeText(chiave.valore)}
        className="text-xs text-slate-600 hover:text-slate-900 underline underline-offset-2"
      >
        copia
      </button>
    </li>
  );
}
