-- ============================================================================
-- `crm.kit_inviati` — tracciamento invii del kit integrazione agli sviluppatori
-- ============================================================================
-- Il kit contiene: snippet landing, chiave `pub_test_...` del modulo, link alla
-- doc. NON contiene segreti (CONTESTO sez. 2 punto 5). Lo spediamo per email
-- allo sviluppatore terzo o interno che integra il sito.
--
-- La tabella tiene traccia di chi ha ricevuto cosa quando: utile per capire
-- dopo un giro se il kit e' stato recapitato, se bisogna ritrasmetterlo, chi
-- lo ha ricevuto per quale versione del modulo.
--
-- Fase 5 produzione: integreremo Resend per l'invio reale. In locale e per
-- adesso l'API fa stub: logga su console + inserisce riga qui.
-- ============================================================================

create table crm.kit_inviati (
  id                      uuid primary key default gen_random_uuid(),
  modulo_id               uuid not null references crm.moduli(id) on delete restrict,
  versione_id             uuid references crm.moduli_versioni(id) on delete set null,
  chiave_id               uuid references crm.chiavi(id) on delete set null,
  email_destinatario      text not null,
  nome_destinatario       text,
  oggetto                 text not null,
  corpo                   text not null,
  esito                   text not null default 'simulato'
                           check (esito in ('simulato', 'inviato', 'errore')),
  provider_message_id     text,
  errore                  text,
  creato_il               timestamptz not null default now(),
  creato_da               uuid
);

create index idx_kit_inviati_modulo on crm.kit_inviati(modulo_id, creato_il desc);
create index idx_kit_inviati_destinatario on crm.kit_inviati(lower(email_destinatario));

create trigger trg_kit_inviati_audit
  before insert on crm.kit_inviati
  for each row execute function crm.set_audit_creato();

comment on table crm.kit_inviati is
  'Audit di ogni invio del kit integrazione. Esito simulato finche'' non c''e'' il provider mail collegato (Fase 5 prod).';

grant select, insert on crm.kit_inviati to crm_api;

-- Estende crm.eventi.entita_tipo per includere 'kit'.
alter table crm.eventi drop constraint if exists eventi_entita_tipo_check;
alter table crm.eventi add constraint eventi_entita_tipo_check
  check (entita_tipo in (
    'invio', 'modulo', 'versione', 'chiave',
    'membro', 'cliente', 'sito', 'policy', 'kit'
  ));
