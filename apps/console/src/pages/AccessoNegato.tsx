import { supabase } from "../supabase";

export function AccessoNegato({ email }: { email: string }): JSX.Element {
  async function logout(): Promise<void> {
    await supabase.auth.signOut();
  }

  return (
    <div className="min-h-full flex items-center justify-center p-6">
      <div className="w-full max-w-md sh-card p-7 space-y-5">
        <div className="sh-section-label">Accesso non autorizzato</div>
        <h1 className="text-2xl font-extrabold tracking-tight">
          Non sei ancora <span className="sh-grad-text">tra i membri</span>
        </h1>
        <p className="text-sm text-brand-muted leading-relaxed">
          L'utente <strong className="text-brand-text">{email}</strong> è
          autenticato ma non è presente tra i membri attivi della console CRM.
        </p>
        <p className="text-sm text-brand-muted leading-relaxed">
          Chiedi a chi gestisce il CRM di aggiungerti a{" "}
          <code className="px-1.5 py-0.5 rounded bg-brand-bg text-brand-purple text-[12px]">
            crm.membri
          </code>
          .
        </p>
        <button
          onClick={logout}
          className="sh-btn-ghost w-full px-4 py-2.5 text-sm"
        >
          Esci
        </button>
      </div>
    </div>
  );
}
