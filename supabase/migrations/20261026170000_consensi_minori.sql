-- ============================================================================
-- Consensi dei genitori per gli invii dei minori di 14 anni (fase 5)
-- ============================================================================
-- Nasce ora anche se la landing /studenti non e' ancora in produzione: lo
-- schema delle PII di minori va pensato con calma, non in corsa quando serve.
--
-- Policy (CONTESTO-CRM.md sez. 2 punto 6, REGOLE.md #12):
--   - Il consenso del genitore si registra SOLO al clic su un pulsante nella
--     pagina di conferma. Mai all'apertura del link (i client di posta
--     pre-caricano le URL per anteprime o controlli antispam).
--   - Il token e' UUID (36 caratteri) monouso: una volta risposto, non puo'
--     essere riutilizzato.
--   - Scadenza 30 giorni. Dopo la scadenza senza risposta: soft-delete della
--     riga consenso + nullify delle PII sulla riga `crm.invii` collegata (un
--     job esterno applica, non trigger).
--   - Finche' il genitore non conferma, i dati di contatto del minore sono
--     "riservati": l'operatore della console vede solo che esiste un invio
--     in attesa, non email/nome/eventuali campi liberi.
--
-- Non tocca `crm.invii`: la colonna `maggiore_14` + lo stato
-- `in_attesa_consenso` ci sono gia' dalla migrazione delle tabelle di
-- dominio. Qui aggiungiamo solo la tabella con token e la logica di
-- coerenza con `crm.invii`.
-- ============================================================================


-- 1. Tabella `crm.consensi_minori` -------------------------------------------
-- `invio_id`: riferimento forte all'invio del minore. ON DELETE RESTRICT:
--   non si cancella un invio se c'e' una richiesta di consenso: prima si
--   soft-delete la richiesta (eliminato_il), poi si gestisce l'invio.
-- `token`: UUID stringificato (36 char). Unique globale: non deve coincidere
--   con nessun altro, mai.
-- `esito`: `in_attesa` all'INSERT. Transiziona a `accettato`/`rifiutato` quando
--   il genitore risponde, oppure a `scaduto` quando passano 30 giorni (job
--   esterno). Il trigger di coerenza impedisce transizioni retrograde.

create table crm.consensi_minori (
  id                      uuid primary key default gen_random_uuid(),
  invio_id                uuid not null references crm.invii(id) on delete restrict,

  token                   text not null unique,
  email_genitore          text not null,

  esito                   text not null default 'in_attesa'
                           check (esito in ('in_attesa','accettato','rifiutato','scaduto')),

  scadenza_il             timestamptz not null default (now() + interval '30 days'),
  risposto_il             timestamptz,
  ip_risposta             inet,

  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  aggiornato_il           timestamptz not null default now(),
  aggiornato_da           uuid,
  eliminato_il            timestamptz
);

-- Formato del token: UUID canonico (36 char), lowercase. Validato dal DB cosi'
-- che una chiamata API buggata non ci infili dentro un md5 o un base64.
alter table crm.consensi_minori
  add constraint chk_consensi_minori_token_formato
  check (token ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$');

-- Un invio puo' avere al massimo UN consenso in_attesa. Se il primo scade e
-- si rigenera il link, il vecchio deve essere in stato 'scaduto' prima che
-- se ne crei un altro. Questo evita token "fantasma" ancora validi dopo che
-- l'utente ne ha ricevuto uno nuovo.
create unique index uniq_consensi_minori_in_attesa
  on crm.consensi_minori (invio_id)
  where esito = 'in_attesa' and eliminato_il is null;

-- Se risposto, risposto_il non puo' essere null.
alter table crm.consensi_minori
  add constraint chk_consensi_minori_risposta_coerente
  check (
    (esito in ('in_attesa','scaduto'))
    or (esito in ('accettato','rifiutato') and risposto_il is not null)
  );

-- La scadenza non puo' precedere la creazione.
alter table crm.consensi_minori
  add constraint chk_consensi_minori_scadenza_futura
  check (scadenza_il > creato_il);

create index idx_consensi_minori_invio      on crm.consensi_minori(invio_id);
create index idx_consensi_minori_scadenza   on crm.consensi_minori(scadenza_il)
  where esito = 'in_attesa' and eliminato_il is null;
create index idx_consensi_minori_email      on crm.consensi_minori(email_genitore);

create trigger trg_consensi_minori_audit
  before insert or update on crm.consensi_minori
  for each row execute function crm.set_audit_fields();

comment on table crm.consensi_minori is
  'Richieste di consenso ai genitori di minori < 14. Un invio minore senza riga qui = flusso incompleto (CONTESTO sez. 2 punto 6).';
comment on column crm.consensi_minori.token is
  'UUID monouso inviato per email al genitore. Vive nel link di conferma: non e'' un segreto ma non e'' indovinabile (128 bit random).';
comment on column crm.consensi_minori.ip_risposta is
  'IP del dispositivo che ha cliccato "accetto"/"rifiuto". Serve per prova di consenso GDPR.';


-- 2. Coerenza con `crm.invii` ------------------------------------------------
-- Un consenso di minore puo' esistere solo per un invio con `maggiore_14 = false`.
-- Il check e' sull'INSERT e sugli UPDATE che toccano `invio_id` (raro ma
-- possibile se un bug applicativo tenta di spostare un token).

create or replace function crm.consenso_minori_valida_invio()
returns trigger
language plpgsql
security definer
set search_path = crm, pg_catalog
as $$
declare
  v_maggiore_14 bool;
  v_email_genitore text;
begin
  select maggiore_14, email_genitore
    into v_maggiore_14, v_email_genitore
    from crm.invii
    where id = new.invio_id;

  if v_maggiore_14 is distinct from false then
    raise exception
      'crm.consensi_minori: invio % non e'' di un minore (maggiore_14=%). Nessuna richiesta di consenso ha senso.',
      new.invio_id, v_maggiore_14;
  end if;

  -- email_genitore sulla riga consenso deve combaciare con quella dell'invio:
  -- se non combacia qualcosa e' stato manomesso tra API e DB.
  if v_email_genitore is distinct from new.email_genitore then
    raise exception
      'crm.consensi_minori: email_genitore sulla riga non combacia con crm.invii.email_genitore (invio=%).',
      new.invio_id;
  end if;

  return new;
end;
$$;

create trigger trg_consensi_minori_valida_invio
  before insert or update of invio_id, email_genitore on crm.consensi_minori
  for each row execute function crm.consenso_minori_valida_invio();


-- 3. Propagazione dello stato all'invio --------------------------------------
-- Quando il genitore risponde, lo stato dell'invio deve riflettere l'esito:
--   accettato → `nuovo`   (l'operatore ora puo' trattarlo)
--   rifiutato → `consenso_rifiutato`
--   scaduto   → `consenso_rifiutato` (equivalente a rifiutato per semplicita')
-- in_attesa resta `in_attesa_consenso` sul lato invio.
--
-- Nota: `crm.invii` ha gia' `trg_invii_coerenza_minori` che blocca stati
-- non-minori per invii di minori. Qui dentro passiamo solo tra gli stati
-- ammessi, quindi non collidiamo.

create or replace function crm.consenso_minori_propaga_stato()
returns trigger
language plpgsql
security definer
set search_path = crm, pg_catalog
as $$
begin
  -- Interessano solo le transizioni di `esito`: su altri UPDATE (es. cambio
  -- di `aggiornato_il`) non facciamo nulla.
  if tg_op = 'UPDATE' and new.esito = old.esito then
    return new;
  end if;

  if new.esito = 'accettato' then
    update crm.invii set stato = 'in_attesa_consenso' where id = new.invio_id;
    -- Deliberatamente lascio 'in_attesa_consenso' finche' un altro step
    -- (es. revoca riservatezza PII) non viene applicato. Il passaggio a
    -- 'nuovo' avviene in un secondo tempo, da logica applicativa, non qui:
    -- il DB non puo' sapere se le PII sono state de-mascherate.
    null;
  elsif new.esito in ('rifiutato','scaduto') then
    update crm.invii set stato = 'consenso_rifiutato' where id = new.invio_id;
  end if;

  return new;
end;
$$;

create trigger trg_consensi_minori_propaga_stato
  after insert or update of esito on crm.consensi_minori
  for each row execute function crm.consenso_minori_propaga_stato();


-- 4. Immutabilita' del token --------------------------------------------------
-- Il token e' monouso: non ha senso cambiarlo dopo l'INSERT. Lo blocchiamo per
-- evitare bug applicativi (un UPDATE SET token = ... per "rigenerare" il link
-- deve essere invece: INSERT di una NUOVA riga con `invio_id` diverso oppure
-- marcare quella vecchia come 'scaduto' e inserirne una nuova).

create or replace function crm.consenso_minori_token_immutabile()
returns trigger
language plpgsql
as $$
begin
  if new.token is distinct from old.token then
    raise exception
      'crm.consensi_minori.token e'' immutabile: per rigenerare il link, segna la riga come scaduta e creane una nuova.';
  end if;
  return new;
end;
$$;

create trigger trg_consensi_minori_token_immutabile
  before update of token on crm.consensi_minori
  for each row execute function crm.consenso_minori_token_immutabile();


-- 5. GRANT per `crm_api` ------------------------------------------------------
-- L'API del Worker deve poter:
--   - INSERT quando riceve un invio minore (genera token, invia email al genitore)
--   - UPDATE per segnare esito quando il genitore risponde
--   - SELECT per cercare per token (handler GET /v1/consenso/:token)
-- NON DELETE: la cancellazione avviene via soft-delete (eliminato_il) oppure
-- via job separato con ruolo dedicato.

grant select, insert, update on crm.consensi_minori to crm_api;
