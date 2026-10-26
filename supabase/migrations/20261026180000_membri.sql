-- ============================================================================
-- `crm.membri` — chi puo' accedere alla console CRM
-- ============================================================================
-- D3 chiusa (vedi DECISIONI.md 2026-10-26): usiamo Supabase Auth condiviso
-- con il gestionale. L'autorizzazione a entrare nella console passa per questa
-- tabella: se c'e' una riga con `user_id = auth.uid()` → entri; altrimenti no.
--
-- Nessuna FK verso `auth.users`: `user_id` e' solo `uuid unique`. Perche':
--   - CONTESTO sez. 2 regola 1: niente integrazioni/FK cross-schema oltre
--     quelle inevitabili. `auth` e' condiviso con tutte le app Supabase ma
--     prefereriamo trattare `user_id` come un identificatore opaco qui.
--   - Semplifica il deploy: la fondamenta non deve dare GRANT su auth a crm_api.
--   - La console verifica l'esistenza via `supabase.auth.getUser()` lato client/API,
--     quindi l'integrita' applicativa e' garantita a monte.
--
-- Ruoli (CONTESTO sez. 5): `sviluppo` | `marketing` | `approvatore`. Un membro
-- puo' avere piu' ruoli (array text[]), coerente con il resto del CRM.
-- `approvatore` serve per pubblicare moduli con minori (fase 5+).
-- ============================================================================

create table crm.membri (
  id                      uuid primary key default gen_random_uuid(),
  user_id                 uuid not null unique,
  email                   text not null unique,
  nome                    text,
  ruoli                   text[] not null default '{}'
                           check (
                             ruoli <@ array['sviluppo','marketing','approvatore']::text[]
                           ),
  stato                   text not null default 'attivo'
                           check (stato in ('attivo','sospeso','rimosso')),
  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  aggiornato_il           timestamptz not null default now(),
  aggiornato_da           uuid,
  eliminato_il            timestamptz
);

create index idx_membri_user   on crm.membri(user_id) where eliminato_il is null;
create index idx_membri_email  on crm.membri(email)   where eliminato_il is null;

create trigger trg_membri_audit
  before insert or update on crm.membri
  for each row execute function crm.set_audit_fields();

comment on table crm.membri is
  'Operatori autorizzati alla console CRM. user_id punta ad auth.users (Supabase Auth condiviso con il gestionale). Senza riga qui, un utente auth NON entra nella console.';

comment on column crm.membri.ruoli is
  'Array di ruoli. Un membro puo'' avere piu'' ruoli (es. sviluppo+approvatore). `approvatore` e'' richiesto per pubblicare moduli con richiede_maggiore_14=true.';


-- GRANT per crm_api --------------------------------------------------------
-- L'API Hono NON scrive mai crm.membri: la lista membri si gestisce dalla
-- console con un ruolo DB separato (`crm_console`, in arrivo con Fase 6).
-- `crm_api` deve pero' SELECT per: verificare che un operatore e' autorizzato
-- prima di accettare richieste firmate con il suo JWT (quando ci sara').
-- Per adesso lasciamo solo SELECT.

grant select on crm.membri to crm_api;
