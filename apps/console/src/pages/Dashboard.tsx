import { useState } from "react";
import { supabase } from "../supabase";
import type { Membro } from "../api";
import { Contatti } from "./Contatti";
import { SchedaContatto } from "./SchedaContatto";
import { Moduli } from "./Moduli";
import { DettaglioModulo } from "./DettaglioModulo";
import { Policy } from "./Policy";
import { Membri } from "./Membri";
import { Clienti } from "./Clienti";
import { NuovoSito } from "./NuovoSito";

type Vista =
  | { tipo: "contatti" }
  | { tipo: "contatto"; id: string }
  | { tipo: "moduli" }
  | { tipo: "modulo"; id: string }
  | { tipo: "nuovo-sito" }
  | { tipo: "clienti" }
  | { tipo: "policy" }
  | { tipo: "membri" };

export function Dashboard({ membro }: { membro: Membro }): JSX.Element {
  const [vista, setVista] = useState<Vista>({ tipo: "contatti" });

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
            onClick={() => setVista({ tipo: "contatti" })}
            className={
              "text-sm px-2 py-1 rounded " +
              (vista.tipo === "contatti" || vista.tipo === "contatto"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Contatti
          </button>
          <button
            onClick={() => setVista({ tipo: "moduli" })}
            className={
              "text-sm px-2 py-1 rounded " +
              (vista.tipo === "moduli" || vista.tipo === "modulo"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Moduli
          </button>
          <button
            onClick={() => setVista({ tipo: "clienti" })}
            className={
              "text-sm px-2 py-1 rounded " +
              (vista.tipo === "clienti"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Clienti
          </button>
          <button
            onClick={() => setVista({ tipo: "policy" })}
            className={
              "text-sm px-2 py-1 rounded " +
              (vista.tipo === "policy"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Policy
          </button>
          <button
            onClick={() => setVista({ tipo: "membri" })}
            className={
              "text-sm px-2 py-1 rounded " +
              (vista.tipo === "membri"
                ? "bg-slate-900 text-white"
                : "text-slate-600 hover:text-slate-900")
            }
          >
            Membri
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
          {vista.tipo === "contatti" && (
            <Contatti
              onApriContatto={(id) => setVista({ tipo: "contatto", id })}
            />
          )}
          {vista.tipo === "contatto" && (
            <SchedaContatto
              invioId={vista.id}
              onIndietro={() => setVista({ tipo: "contatti" })}
            />
          )}
          {vista.tipo === "moduli" && (
            <Moduli
              onApriModulo={(id) => setVista({ tipo: "modulo", id })}
              onNuovoSito={() => setVista({ tipo: "nuovo-sito" })}
            />
          )}
          {vista.tipo === "nuovo-sito" && (
            <NuovoSito
              onCreato={() => setVista({ tipo: "moduli" })}
              onAnnulla={() => setVista({ tipo: "moduli" })}
            />
          )}
          {vista.tipo === "modulo" && (
            <DettaglioModulo
              moduloId={vista.id}
              onIndietro={() => setVista({ tipo: "moduli" })}
            />
          )}
          {vista.tipo === "clienti" && <Clienti />}
          {vista.tipo === "policy" && <Policy />}
          {vista.tipo === "membri" && <Membri me={membro} />}
        </div>
      </main>
    </div>
  );
}
