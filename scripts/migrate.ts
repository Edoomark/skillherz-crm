// Tool di migrazione proprio del CRM (D1, chiuso 2026-10-26).
//
// Perche' esiste: in produzione il Postgres e' condiviso con il gestionale
// (CONTESTO sez. 9). Il CLI standard `supabase db push` usa la tabella
// `supabase_migrations.schema_migrations` che gia' contiene le 99 migrazioni
// del gestionale: lanciarlo dalla repo del CRM crea confusione (vede 99 righe
// nel DB e 3 file nel repo, pensa a disallineamento, tenta di "sistemare").
//
// Questo tool tiene uno storico PROPRIO in `crm.schema_migrations`, invisibile
// al CLI. Due storici in due tabelle in due schemi: niente collisioni.
//
// Comandi:
//   pnpm migrate:status           — mostra applicate vs pending
//   pnpm migrate:up               — applica le pending (BEGIN per ciascuna)
//   pnpm migrate:mark <filename>  — segna come applicata senza eseguire
//                                   (utile per allineare il locale, che e'
//                                    stato bootstrappato dal CLI Supabase)
//
// Policy: forward-only (coerente con REGOLE #6). Nessun down automatico: un
// cambio sbagliato si corregge con una nuova migrazione, non con un rollback.
//
// Target DB: la env `DATABASE_URL` (prod) o il default locale se non settata.
// Niente credenziali in questo file.

import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import postgres from "postgres";

const DATABASE_URL =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:54532/postgres";

const MIGRATIONS_DIR = resolve(
  new URL(import.meta.url).pathname,
  "..",
  "..",
  "supabase",
  "migrations",
);

async function elencoFile(): Promise<string[]> {
  const entries = await readdir(MIGRATIONS_DIR);
  return entries.filter((e) => e.endsWith(".sql")).sort();
}

async function creaTabellaSchemaMigrations(
  sql: postgres.Sql,
): Promise<void> {
  // Idempotente. Lo schema `crm` viene creato dalla prima migrazione reale,
  // ma qui ci serve ANCHE se non e' ancora stato applicato: lo creiamo noi.
  // Al passaggio della migrazione `fondamenta_crm.sql`, il suo `create schema
  // if not exists crm` non collide.
  await sql`create schema if not exists crm`;
  await sql`
    create table if not exists crm.schema_migrations (
      filename        text primary key,
      applicata_il    timestamptz not null default now(),
      applicata_da    text not null default current_user
    )
  `;
  await sql`
    comment on table crm.schema_migrations is
      'Storico migrazioni del CRM gestite da scripts/migrate.ts. Separato da supabase_migrations.schema_migrations del gestionale (CONTESTO sez. 9).'
  `;
}

async function elencoApplicate(sql: postgres.Sql): Promise<Set<string>> {
  const righe = await sql<{ filename: string }[]>`
    select filename from crm.schema_migrations
  `;
  return new Set(righe.map((r) => r.filename));
}

async function cmdStatus(): Promise<void> {
  const sql = postgres(DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await creaTabellaSchemaMigrations(sql);
    const file = await elencoFile();
    const applicate = await elencoApplicate(sql);

    console.log("Migrazioni CRM:");
    console.log("  cartella: " + MIGRATIONS_DIR);
    console.log("  DB:       " + nascondiPassword(DATABASE_URL));
    console.log("");
    let countOk = 0;
    let countPending = 0;
    for (const f of file) {
      if (applicate.has(f)) {
        console.log("  [OK]      " + f);
        countOk++;
      } else {
        console.log("  [pending] " + f);
        countPending++;
      }
    }
    const orfane = [...applicate].filter((f) => !file.includes(f));
    for (const f of orfane) {
      console.log("  [ORFANA]  " + f + "  (riga in DB ma file assente)");
    }
    console.log("");
    console.log(
      "Totale: " +
        countOk +
        " applicate, " +
        countPending +
        " pending, " +
        orfane.length +
        " orfane.",
    );
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function cmdUp(): Promise<void> {
  const sql = postgres(DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await creaTabellaSchemaMigrations(sql);
    const file = await elencoFile();
    const applicate = await elencoApplicate(sql);

    const pending = file.filter((f) => !applicate.has(f));
    if (pending.length === 0) {
      console.log("Nessuna migrazione pending.");
      return;
    }

    console.log("Da applicare: " + pending.length);
    for (const f of pending) {
      const sqlText = await readFile(join(MIGRATIONS_DIR, f), "utf8");
      console.log("  applicando " + f + " ...");
      await sql.begin(async (tx) => {
        await tx.unsafe(sqlText);
        await tx`
          insert into crm.schema_migrations (filename) values (${f})
        `;
      });
      console.log("    OK");
    }
    console.log("Fatto.");
  } finally {
    await sql.end({ timeout: 5 });
  }
}

async function cmdMark(filename: string): Promise<void> {
  const sql = postgres(DATABASE_URL, { max: 1, prepare: false, onnotice: () => {} });
  try {
    await creaTabellaSchemaMigrations(sql);
    const file = await elencoFile();
    if (!file.includes(filename)) {
      throw new Error(
        "File non trovato in " +
          MIGRATIONS_DIR +
          ": " +
          filename +
          "\nDisponibili:\n  " +
          file.join("\n  "),
      );
    }
    const r = await sql`
      insert into crm.schema_migrations (filename) values (${filename})
      on conflict (filename) do nothing
      returning filename
    `;
    if (r.length === 0) {
      console.log("Gia' marcata: " + filename);
    } else {
      console.log("Marcata applicata (senza eseguire): " + filename);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

function nascondiPassword(url: string): string {
  return url.replace(/\/\/([^:]+):[^@]+@/, "//$1:***@");
}

async function main(): Promise<void> {
  const [comando, arg] = process.argv.slice(2);
  if (comando === "status") {
    await cmdStatus();
  } else if (comando === "up") {
    await cmdUp();
  } else if (comando === "mark") {
    if (!arg) throw new Error("Uso: migrate mark <filename>");
    await cmdMark(arg);
  } else {
    console.log("Uso:");
    console.log("  pnpm migrate:status");
    console.log("  pnpm migrate:up");
    console.log("  pnpm migrate:mark <filename>");
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Migrate fallito:", err instanceof Error ? err.message : err);
  process.exit(1);
});
