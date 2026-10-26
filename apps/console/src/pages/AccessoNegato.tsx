import { supabase } from "../supabase";

export function AccessoNegato({ email }: { email: string }): JSX.Element {
  async function logout(): Promise<void> {
    await supabase.auth.signOut();
  }

  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <div className="w-full max-w-sm bg-white rounded-lg shadow-sm border border-slate-200 p-6 space-y-4">
        <div>
          <h1 className="text-xl font-semibold">Accesso non autorizzato</h1>
          <p className="text-sm text-slate-500 mt-2">
            L'utente <strong>{email}</strong> e' autenticato, ma non e' presente
            tra i membri attivi della console CRM.
          </p>
          <p className="text-sm text-slate-500 mt-2">
            Chiedi a chi gestisce il CRM di aggiungerti a <code>crm.membri</code>.
          </p>
        </div>
        <button
          onClick={logout}
          className="w-full bg-slate-200 text-slate-900 rounded-md px-3 py-2 text-sm font-medium hover:bg-slate-300"
        >
          Esci
        </button>
      </div>
    </div>
  );
}
