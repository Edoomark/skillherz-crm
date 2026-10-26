-- ============================================================================
-- `crm.policy_versioni` — testi di informativa versionati
-- ============================================================================
-- D5 chiusa (DECISIONI 2026-10-26): le pagine di policy privacy le gestisce
-- il CRM come contenuto versionato. Il banner cookie resta su Iubenda.
--
-- Modello:
--   - `nome` = chiave logica ('privacy', eventualmente 'termini' in futuro).
--     Non 'cookie': quello resta su Iubenda per scelta esplicita.
--   - `numero` incrementale per nome: come moduli_versioni.
--   - `pubblicata_il` NULL = bozza. NOT NULL = pubblicata, visibile al pubblico.
--   - Immutabile dopo l'INSERT: come moduli_versioni, forward-only.
--
-- Nessun GRANT di UPDATE/DELETE a crm_api: l'API scrive solo INSERT nuove
-- versioni. La "modifica" si fa inserendo una nuova riga con numero successivo.
-- ============================================================================

create table crm.policy_versioni (
  id                      uuid primary key default gen_random_uuid(),
  nome                    text not null
                           check (nome in ('privacy', 'termini')),
  numero                  int not null,
  testo                   text not null,
  note_modifiche          text,
  pubblicata_il           timestamptz,
  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  unique (nome, numero)
);

create index idx_policy_pubblicate on crm.policy_versioni(nome, pubblicata_il desc)
  where pubblicata_il is not null;

create trigger trg_policy_versioni_audit
  before insert on crm.policy_versioni
  for each row execute function crm.set_audit_creato();

create or replace function crm.vieta_modifica_policy()
returns trigger
language plpgsql
as $$
begin
  raise exception 'crm.policy_versioni e'' immutabile: crea una nuova versione invece di modificare.';
end;
$$;

create trigger trg_policy_versioni_immutabile
  before update or delete on crm.policy_versioni
  for each row execute function crm.vieta_modifica_policy();

comment on table crm.policy_versioni is
  'Policy privacy versionate. Pubblicate dalla console, lette dal pubblico via GET /v1/policy/:nome.';
comment on column crm.policy_versioni.pubblicata_il is
  'NULL = bozza; NOT NULL = pubblica. Non si "ripubblica": per aggiornare, crea una nuova versione con numero successivo.';

grant select, insert on crm.policy_versioni to crm_api;
