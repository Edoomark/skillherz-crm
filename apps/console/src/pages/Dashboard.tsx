import { supabase } from "../supabase";
import type { Membro } from "../api";

export function Dashboard({ membro }: { membro: Membro }): JSX.Element {
  async function logout(): Promise<void> {
    await supabase.auth.signOut();
  }

  return (
    <div className="min-h-full flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold">Console CRM</div>
          <div className="text-xs text-slate-500">Edoomark</div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className="text-sm font-medium">
              {membro.nome ?? membro.email}
            </div>
            <div className="text-xs text-slate-500">
              {membro.ruoli.length > 0 ? membro.ruoli.join(" + ") : "nessun ruolo"}
            </div>
          </div>
          <button
            onClick={logout}
            className="text-sm text-slate-600 hover:text-slate-900 underline underline-offset-2"
          >
            Esci
          </button>
        </div>
      </header>

      <main className="flex-1 p-6">
        <div className="max-w-4xl mx-auto">
          <h1 className="text-2xl font-semibold">Benvenuto</h1>
          <p className="text-sm text-slate-500 mt-1">
            La console e' agli inizi: qui arriveranno la lista contatti, la
            scheda per aggiornare stato e note, e la gestione dei moduli.
          </p>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="bg-white rounded-lg border border-slate-200 p-4">
              <h2 className="font-medium">Prossimo: lista contatti</h2>
              <p className="text-sm text-slate-500 mt-1">
                Tabella filtrabile sui campi di <code>crm.invii</code>.
                Riprodurra' la UI del gestionale campagne attuale.
              </p>
            </section>
            <section className="bg-white rounded-lg border border-slate-200 p-4">
              <h2 className="font-medium">Poi: scheda contatto</h2>
              <p className="text-sm text-slate-500 mt-1">
                Edit di <code>stato</code> e <code>note</code>, vista dei consensi
                e della provenienza.
              </p>
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
