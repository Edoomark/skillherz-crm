-- ============================================================================
-- `crm.eventi` — audit append-only
-- ============================================================================
-- Trace di chi ha fatto cosa nella console: cambi stato invii, pubblicazione
-- moduli, creazione chiavi, aggiunta membri. Immutabile (REGOLE.md #6: niente
-- modifiche manuali al DB; qui estendiamo: niente modifiche agli eventi).
--
-- Non e' una tabella "operativa" (nessun flusso applicativo legge gli eventi
-- per prendere decisioni): serve a persone che vogliono capire "quando e'
-- successo X e chi l'ha fatto". La console la mostra come timeline sul
-- dettaglio invio e sul dettaglio modulo.
--
-- NB: `entita_id` NON ha FK (text libero), cosi' un invio cancellato soft
-- lascia comunque le sue righe di audit valide. Il tipo e' nei metadati
-- `entita_tipo`.
-- ============================================================================

-- Nessuna FK su `membro_id`: un audit storico deve sopravvivere al delete del
-- membro. Se un giorno rimuovi un membro dalla console, le righe di eventi
-- conservano il suo id anche se la riga crm.membri non c'e' piu'. Nome/email
-- vengono comunque ricavati via LEFT JOIN quando il membro esiste ancora.
-- Alternative scartate:
--   - FK on delete cascade: cancellerebbe audit (viola l'immutabilita').
--   - FK on delete set null: UPDATE sulla riga eventi, bloccato dal trigger
--     di append-only sotto.

create table crm.eventi (
  id                      uuid primary key default gen_random_uuid(),
  membro_id               uuid,
  entita_tipo             text not null
                           check (entita_tipo in (
                             'invio', 'modulo', 'versione', 'chiave',
                             'membro', 'cliente', 'sito'
                           )),
  entita_id               uuid not null,
  azione                  text not null,
  dati                    jsonb not null default '{}'::jsonb,
  creato_il               timestamptz not null default now()
);

create index idx_eventi_entita on crm.eventi(entita_tipo, entita_id, creato_il desc);
create index idx_eventi_membro on crm.eventi(membro_id, creato_il desc)
  where membro_id is not null;
create index idx_eventi_azione on crm.eventi(azione, creato_il desc);

comment on table crm.eventi is
  'Audit append-only degli eventi generati dalla console. Immutabile: nessun UPDATE/DELETE ammesso.';
comment on column crm.eventi.membro_id is
  'Chi ha scatenato l''evento. NULL per eventi di sistema (es. cron scadenza).';
comment on column crm.eventi.dati is
  'Metadati specifici dell''evento, es. {"stato_vecchio":"nuovo","stato_nuovo":"contattato"}. Mai dati sensibili.';

create or replace function crm.vieta_modifica_eventi()
returns trigger
language plpgsql
as $$
begin
  raise exception 'crm.eventi e'' append-only: nessun UPDATE/DELETE ammesso.';
end;
$$;

create trigger trg_eventi_immutabile
  before update or delete on crm.eventi
  for each row execute function crm.vieta_modifica_eventi();

-- GRANT per crm_api: solo INSERT + SELECT. L'API chiama INSERT dai suoi
-- handler console; SELECT serve alla futura timeline.
grant select, insert on crm.eventi to crm_api;
