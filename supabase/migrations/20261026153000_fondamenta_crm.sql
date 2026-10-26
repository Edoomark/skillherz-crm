-- ============================================================================
-- Fondamenta schema `crm`
-- ============================================================================
-- Crea lo schema `crm` separato da `public` (gestionale), il ruolo Postgres
-- `crm_api` con permessi solo su `crm.*` (CONTESTO-CRM.md sez. 2 punto 3: mai
-- service_role nel codice CRM), e la funzione di audit replicata dal gestionale
-- (public.set_audit_fields → crm.set_audit_fields) per uniformita' convenzioni.
--
-- NESSUNA tabella di dominio in questa migrazione: `clienti`, `siti`, `moduli`,
-- `moduli_versioni`, `chiavi`, `invii`, ecc. arrivano in migrazioni separate,
-- una volta approvato lo schema riga per riga.
--
-- Idempotente: puo' essere riapplicata senza effetti collaterali.
-- Applicabile SOLO al Postgres locale del dev stack CRM (porte 5453x) finche'
-- la decisione aperta su "strumento di migrazione proprio" (CONTESTO-CRM.md
-- sez. 9) non e' chiusa. Nessuna applicazione in produzione.
-- ============================================================================

-- 1. Schema -------------------------------------------------------------------

create schema if not exists crm;

comment on schema crm is
  'Schema dedicato al CRM. Separato da public (gestionale): nessuna integrazione, nessuna chiave esterna, nessun accesso incrociato (CONTESTO-CRM.md sez. 2 punto 1).';


-- 2. Ruolo di accesso dell''API Hono ------------------------------------------
-- `crm_api` ha LOGIN senza password: la password si imposta FUORI dalle
-- migrazioni (in produzione via Dashboard Supabase, in locale non serve
-- perche' usiamo il superuser). Nessun segreto in questo file.
--
-- Nasce con permessi solo su `crm`. ALTER DEFAULT PRIVILEGES copre le tabelle
-- e le sequenze future (quelle delle migrazioni successive).

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'crm_api') then
    create role crm_api with login nosuperuser nocreatedb nocreaterole;
  end if;
end $$;

grant usage on schema crm to crm_api;
grant select, insert, update, delete on all tables in schema crm to crm_api;
grant usage, select on all sequences in schema crm to crm_api;

alter default privileges in schema crm
  grant select, insert, update, delete on tables to crm_api;
alter default privileges in schema crm
  grant usage, select on sequences to crm_api;

-- Bretelle difensive: nessun accesso a schemi di altri (gestionale, auth).
revoke all on schema public from crm_api;
revoke all on schema auth from crm_api;


-- 3. Audit standard -----------------------------------------------------------
-- Replicato da public.set_audit_fields del gestionale
-- (supabase/migrations/20260807120000_estensioni_funzioni_base.sql del
-- repo skillherz-gestionale). Stessa semantica: creato_* in insert,
-- aggiornato_* ad ogni update, creato_* immutabili dopo l''insert.
--
-- Per gli invii pubblici ricevuti dall''API Hono con il ruolo `crm_api`,
-- auth.uid() restituisce NULL: e' atteso. L''identita' del chiamante sta in
-- crm.invii.chiave_id (la chiave pubblica usata), non in creato_da.

create or replace function crm.set_audit_fields()
returns trigger
language plpgsql
security definer
set search_path = crm, pg_catalog
as $$
begin
  if TG_OP = 'INSERT' then
    new.creato_il := now();
    new.creato_da := auth.uid();
    new.aggiornato_il := now();
    new.aggiornato_da := auth.uid();
  elsif TG_OP = 'UPDATE' then
    new.creato_il := old.creato_il;
    new.creato_da := old.creato_da;
    new.aggiornato_il := now();
    new.aggiornato_da := auth.uid();
  end if;
  return new;
end;
$$;

comment on function crm.set_audit_fields() is
  'Riempie creato_il/da e aggiornato_il/da sulle tabelle di `crm`. Replicato dal gestionale per uniformita'' convenzioni.';
