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

type TabKey = "contatti" | "moduli" | "clienti" | "policy" | "membri";

function tabCorrente(v: Vista): TabKey {
  if (v.tipo === "contatti" || v.tipo === "contatto") return "contatti";
  if (v.tipo === "moduli" || v.tipo === "modulo" || v.tipo === "nuovo-sito") {
    return "moduli";
  }
  return v.tipo as TabKey;
}

function Tab({
  attivo,
  onClick,
  children,
}: {
  attivo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}): JSX.Element {
  const base =
    "text-sm font-semibold px-3.5 py-1.5 rounded-full transition-all duration-200";
  const stile = attivo
    ? "sh-grad-bg text-white shadow-brand"
    : "text-brand-muted hover:text-brand-text hover:bg-white";
  return (
    <button onClick={onClick} className={`${base} ${stile}`}>
      {children}
    </button>
  );
}

export function Dashboard({ membro }: { membro: Membro }): JSX.Element {
  const [vista, setVista] = useState<Vista>({ tipo: "contatti" });
  const corrente = tabCorrente(vista);

  async function logout(): Promise<void> {
    await supabase.auth.signOut();
  }

  return (
    <div className="min-h-full flex flex-col">
      <header className="bg-white/80 backdrop-blur border-b border-brand-border px-6 py-3 flex items-center justify-between gap-4 sticky top-0 z-30">
        <div className="flex items-center gap-5">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden
              className="w-7 h-7 rounded-xl sh-grad-bg shadow-brand"
            />
            <div>
              <div className="text-[13px] font-extrabold tracking-tight leading-tight">
                <span className="sh-grad-text">SkillHerz</span> CRM
              </div>
              <div className="text-[10.5px] font-semibold tracking-widest uppercase text-brand-light">
                Console operatori
              </div>
            </div>
          </div>

          <nav className="flex items-center gap-1 ml-2 bg-brand-bg rounded-full p-1">
            <Tab
              attivo={corrente === "contatti"}
              onClick={() => setVista({ tipo: "contatti" })}
            >
              Contatti
            </Tab>
            <Tab
              attivo={corrente === "moduli"}
              onClick={() => setVista({ tipo: "moduli" })}
            >
              Moduli
            </Tab>
            <Tab
              attivo={corrente === "clienti"}
              onClick={() => setVista({ tipo: "clienti" })}
            >
              Clienti
            </Tab>
            <Tab
              attivo={corrente === "policy"}
              onClick={() => setVista({ tipo: "policy" })}
            >
              Policy
            </Tab>
            <Tab
              attivo={corrente === "membri"}
              onClick={() => setVista({ tipo: "membri" })}
            >
              Membri
            </Tab>
          </nav>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <div className="text-sm font-semibold text-brand-text leading-tight">
              {membro.nome ?? membro.email}
            </div>
            <div className="text-[11px] text-brand-light tracking-wide">
              {membro.ruoli.length > 0
                ? membro.ruoli.join(" · ")
                : "nessun ruolo"}
            </div>
          </div>
          <button
            onClick={logout}
            className="text-xs font-semibold text-brand-muted hover:text-brand-purple transition-colors"
          >
            Esci
          </button>
        </div>
      </header>

      <main className="flex-1 p-6">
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
