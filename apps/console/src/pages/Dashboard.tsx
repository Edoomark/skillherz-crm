import { useState } from "react";
import { supabase } from "../supabase";
import type { Membro } from "../api";
import { Contatti } from "./Contatti";
import { SchedaContatto } from "./SchedaContatto";

type Vista = { tipo: "lista" } | { tipo: "scheda"; id: string };

export function Dashboard({ membro }: { membro: Membro }): JSX.Element {
  const [vista, setVista] = useState<Vista>({ tipo: "lista" });

  async function logout(): Promise<void> {
    await supabase.auth.signOut();
  }

  return (
    <div className="min-h-full flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-6">
          <div>
            <div className="text-sm font-semibold">Console CRM</div>
            <div className="text-xs text-slate-500">Edoomark</div>
          </div>
          <button
            onClick={() => setVista({ tipo: "lista" })}
            className={
              "text-sm px-2 py-1 rounded " +
              (vista.tipo === "lista"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Contatti
          </button>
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

      <main className="flex-1 p-6 bg-slate-50">
        <div className="max-w-6xl mx-auto">
          {vista.tipo === "lista" ? (
            <Contatti
              onApriContatto={(id) => setVista({ tipo: "scheda", id })}
            />
          ) : (
            <SchedaContatto
              invioId={vista.id}
              onIndietro={() => setVista({ tipo: "lista" })}
            />
          )}
        </div>
      </main>
    </div>
  );
}
