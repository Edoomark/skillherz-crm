// Scadenza dei consensi minori — equivalente locale del cron settimanale.
//
// Fa quello che il Cron Worker fara' in produzione (Fase 5 — bloccata da D1/D7
// per il deploy). Qui gira a mano in locale, cosi' possiamo esercitarlo contro
// dati di test prima che il deploy sia disponibile.
//
// Due step:
//   1. Marca `scaduto` i consensi `in_attesa` con `scadenza_il <= now()`.
//      Il trigger `trg_consensi_minori_propaga_stato` propaga a
//      `crm.invii.stato = 'consenso_rifiutato'`.
//   2. Soft-delete + nullify PII per gli invii di minori rifiutati/scaduti
//      da piu' di 30 giorni (REGOLE.md #12). Il valore 30gg e' hardcoded qui:
//      quando il cron andra' in prod, parametrizzare da env.
//
// Idempotente: puoi lanciarlo quante volte vuoi.
// NON tocca produzione: connessione hardcoded al Postgres locale (54532).

import postgres from "postgres";

const DATABASE_URL =
  "postgresql://postgres:postgres@127.0.0.1:54532/postgres";

async function main(): Promise<void> {
  const sql = postgres(DATABASE_URL, { max: 1, prepare: false });
  try {
    // Step 1: scaduti
    const scaduti = await sql<{ id: string; invio_id: string }[]>`
      update crm.consensi_minori
      set esito = 'scaduto'
      where esito = 'in_attesa'
        and scadenza_il <= now()
        and eliminato_il is null
      returning id, invio_id
    `;
    console.log("step 1: scaduti marcati =", scaduti.length);

    // Step 2: soft-delete + nullify PII per invii minori con esito negativo
    // da piu' di 30 giorni. Prendiamo come riferimento `risposto_il` per
    // rifiutato/scaduto, con fallback a `aggiornato_il`. La riga di
    // crm.invii viene aggiornata, non DELETE: audit resta.
    const nullificati = await sql<{ id: string }[]>`
      with target as (
        select cm.invio_id as id
        from crm.consensi_minori cm
        where cm.esito in ('rifiutato','scaduto')
          and coalesce(cm.risposto_il, cm.aggiornato_il) <= now() - interval '30 days'
          and cm.eliminato_il is null
      )
      update crm.invii i
      set email = null,
          nome = null,
          cognome = null,
          telefono = null,
          email_genitore = null,
          dati_specifici = '{}'::jsonb,
          note = coalesce(note || E'\n', '') || '[PII nullificata il ' || now()::date || ' per scadenza consenso minore]'
      from target
      where i.id = target.id
        and i.email is not null  -- idempotenza: non ri-nullificare
      returning i.id
    `;
    console.log("step 2: PII nullificate =", nullificati.length);

    // Marca eliminato_il sulle righe consensi gestite (soft-delete)
    const chiusi = await sql<{ id: string }[]>`
      update crm.consensi_minori
      set eliminato_il = now()
      where esito in ('rifiutato','scaduto')
        and coalesce(risposto_il, aggiornato_il) <= now() - interval '30 days'
        and eliminato_il is null
      returning id
    `;
    console.log("step 3: consensi soft-deleted =", chiusi.length);
  } finally {
    await sql.end({ timeout: 5 });
  }
}

main().catch((err) => {
  console.error("Scadenza fallita:", err);
  process.exit(1);
});
