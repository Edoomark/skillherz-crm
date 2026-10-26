-- ============================================================================
-- Tabelle di dominio del CRM — prima fase (imprese, orientamento, talentmatching)
-- ============================================================================
-- Crea le sei tabelle che bastano per ricevere i form delle tre landing senza
-- minori: `clienti`, `siti`, `moduli`, `moduli_versioni`, `chiavi`, `invii`.
-- Tutto nello schema `crm` (CONTESTO-CRM.md sez. 2 punto 2).
--
-- La tabella `consensi_minori`, i promemoria, il kit, gli eventi di audit e i
-- `membri` della console arrivano in migrazioni successive, quando apriamo la
-- landing `studenti` (fase 5 del CONTESTO) e la console (fase 6).
--
-- Convenzioni replicate dal gestionale (CONTESTO sez. 5):
--   - nomi italiani snake_case
--   - PK uuid con gen_random_uuid()
--   - audit creato_il/da aggiornato_il/da via trigger `crm.set_audit_fields`
--   - CHECK al posto di enum
--   - `eliminato_il` dove serve il soft-delete
--   - vincoli di integrita' nel database, non solo in applicazione:
--     se l'API Hono fa un errore, il DB rifiuta la scrittura
--
-- Applicabile SOLO al Postgres locale del dev stack CRM (porte 5453x) finche'
-- lo "strumento di migrazione proprio" (CONTESTO sez. 9) non e' chiuso.
-- Idempotente nei tratti dove possibile. Se un oggetto esiste gia' la
-- migrazione fallisce: si ricrea il DB locale (`supabase db reset`).
-- ============================================================================


-- 1. Funzione di audit insert-only ------------------------------------------
-- La fondamenta ha gia' `crm.set_audit_fields` (insert + update). Qui aggiungo
-- la variante insert-only per `moduli_versioni`, che per regola di dominio
-- (CONTESTO sez. 2 punto 8: "versione pubblicata e' immutabile") non ha
-- colonne `aggiornato_*`.

create or replace function crm.set_audit_creato()
returns trigger
language plpgsql
security definer
set search_path = crm, pg_catalog
as $$
begin
  new.creato_il := now();
  new.creato_da := auth.uid();
  return new;
end;
$$;

comment on function crm.set_audit_creato() is
  'Riempie creato_il/da. Per tabelle immutabili come moduli_versioni.';


-- 2. clienti ------------------------------------------------------------------
-- Chi commissiona un sito. Nella prima fase c'e' una sola riga: Edoomark.
-- Il ruolo privacy (titolare o responsabile) e' una decisione aperta
-- (CONTESTO sez. 9): per Edoomark proprietaria delle landing lo imposteremo
-- a "titolare" quando apriamo i dati di produzione.

create table crm.clienti (
  id                      uuid primary key default gen_random_uuid(),
  nome                    text not null,
  ruolo_privacy           text not null check (ruolo_privacy in ('titolare', 'responsabile')),
  riferimento_accordo     text,
  note                    text,
  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  aggiornato_il           timestamptz not null default now(),
  aggiornato_da           uuid,
  eliminato_il            timestamptz
);

create trigger trg_clienti_audit
  before insert or update on crm.clienti
  for each row execute function crm.set_audit_fields();

comment on table crm.clienti is
  'Chi commissiona un sito. Prima fase: Edoomark.';


-- 3. siti ---------------------------------------------------------------------
-- Un sito = un dominio che ospita landing/form. Prima fase: landingpage.skillherz.com.
-- Gli stati sono quelli del CONTESTO sez. 3.

create table crm.siti (
  id                      uuid primary key default gen_random_uuid(),
  cliente_id              uuid not null references crm.clienti(id) on delete restrict,
  nome                    text not null,
  scopo                   text,
  stato                   text not null default 'bozza'
                           check (stato in ('bozza','in_sviluppo','test_ricevuto','live','archiviato')),
  dominio_test            text,
  dominio_live            text,
  hosting                 text,
  repository              text,
  gtm_id                  text,
  link_policy             text,
  conservazione_giorni    int,
  sla_risposta_ore        int,
  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  aggiornato_il           timestamptz not null default now(),
  aggiornato_da           uuid,
  eliminato_il            timestamptz
);

create index idx_siti_cliente on crm.siti(cliente_id) where eliminato_il is null;

create trigger trg_siti_audit
  before insert or update on crm.siti
  for each row execute function crm.set_audit_fields();

comment on column crm.siti.sla_risposta_ore is
  'SLA promesso agli utenti del form (es. 48 ore). Il gestionale attuale segnala "da ricontattare" sopra la meta'' di questa soglia.';


-- 4. moduli -------------------------------------------------------------------
-- Un modulo = una landing. Prima fase: imprese, orientamento, talentmatching
-- (studenti arriva nella fase successiva, insieme alla gestione minori).
-- `versione_attiva_id` punta alla versione da usare in produzione; viene
-- aggiunta come colonna separata DOPO la creazione di `moduli_versioni` perche'
-- le due tabelle si riferiscono a vicenda.

create table crm.moduli (
  id                      uuid primary key default gen_random_uuid(),
  sito_id                 uuid not null references crm.siti(id) on delete restrict,
  nome                    text not null,
  descrizione             text,
  stato                   text not null default 'bozza'
                           check (stato in ('bozza','pubblicato','archiviato')),
  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  aggiornato_il           timestamptz not null default now(),
  aggiornato_da           uuid,
  eliminato_il            timestamptz,
  unique (sito_id, nome)
);

create trigger trg_moduli_audit
  before insert or update on crm.moduli
  for each row execute function crm.set_audit_fields();


-- 5. moduli_versioni ----------------------------------------------------------
-- Definizione immutabile di un modulo (CONTESTO sez. 2 punto 8).
-- `campi` contiene la lista dei campi accettati con tipo e obbligatorieta':
--   [{"nome":"nome","tipo":"text","obbligatorio":true},
--    {"nome":"azienda","tipo":"text","obbligatorio":false}, ...]
-- `consenso_privacy_versione` e' l'identificatore della versione del testo
-- di consenso: ogni invio deve citarlo (CONTESTO sez. 2 punto 7), l'API
-- rifiuta se non combacia con la versione attiva al momento dell'invio.

create table crm.moduli_versioni (
  id                              uuid primary key default gen_random_uuid(),
  modulo_id                       uuid not null references crm.moduli(id) on delete restrict,
  numero                          int not null,
  campi                           jsonb not null,
  consenso_privacy_testo          text not null,
  consenso_privacy_versione       text not null,
  consenso_marketing_testo        text,
  consenso_marketing_versione     text,
  richiede_maggiore_14            bool not null default false,
  pubblicata_il                   timestamptz,
  creato_il                       timestamptz not null default now(),
  creato_da                       uuid,
  unique (modulo_id, numero)
);

create trigger trg_moduli_versioni_audit
  before insert on crm.moduli_versioni
  for each row execute function crm.set_audit_creato();

comment on column crm.moduli_versioni.richiede_maggiore_14 is
  'True solo per i moduli che chiedono "sei maggiore di 14 anni?" (oggi: solo studenti). Determina se il backend applica il flusso consenso del genitore.';

-- Blocca UPDATE/DELETE sulle versioni: una versione pubblicata e' immutabile.
-- Modifiche a un modulo → nuova riga con `numero` incrementato.

create or replace function crm.vieta_modifica_versioni()
returns trigger
language plpgsql
as $$
begin
  raise exception 'crm.moduli_versioni e'' immutabile: crea una nuova versione (numero successivo) invece di modificare questa.';
end;
$$;

create trigger trg_moduli_versioni_immutabile
  before update or delete on crm.moduli_versioni
  for each row execute function crm.vieta_modifica_versioni();

-- Chiude il legame circolare: aggiungo versione_attiva_id a `moduli` ora che
-- `moduli_versioni` esiste.
alter table crm.moduli
  add column versione_attiva_id uuid references crm.moduli_versioni(id) on delete restrict;


-- 6. chiavi -------------------------------------------------------------------
-- Chiave pubblica sola scrittura per modulo + ambiente. Il valore vive in
-- chiaro nel codice della landing: non e' un segreto (CONTESTO sez. 2 punto 5).
-- Formato: `pub_live_<32 base62>` oppure `pub_test_<32 base62>` (confermato).
-- La verifica del dominio di origine (Origin HTTP) si fa in API Hono contro
-- `domini_ammessi`: senza match → l'invio e' rifiutato.

create table crm.chiavi (
  id                      uuid primary key default gen_random_uuid(),
  modulo_id               uuid not null references crm.moduli(id) on delete restrict,
  ambiente                text not null check (ambiente in ('test','live')),
  valore                  text not null unique,
  domini_ammessi          text[] not null default '{}',
  stato                   text not null default 'attiva' check (stato in ('attiva','revocata')),
  revocata_il             timestamptz,
  motivo_revoca           text,
  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  aggiornato_il           timestamptz not null default now(),
  aggiornato_da           uuid
);

create index idx_chiavi_modulo on crm.chiavi(modulo_id);

create trigger trg_chiavi_audit
  before insert or update on crm.chiavi
  for each row execute function crm.set_audit_fields();

-- Formato del `valore`: aiuta i grep per capire al volo in che ambiente si sta.
alter table crm.chiavi
  add constraint chk_chiavi_formato_valore
  check (valore ~ '^pub_(live|test)_[A-Za-z0-9]{32}$');

-- Il prefisso del valore deve essere coerente con `ambiente`.
alter table crm.chiavi
  add constraint chk_chiavi_prefisso_ambiente
  check (
    (ambiente = 'live' and valore like 'pub_live_%') or
    (ambiente = 'test' and valore like 'pub_test_%')
  );


-- 7. invii --------------------------------------------------------------------
-- Il dato ricevuto. Una sola tabella per tutti i moduli (CONTESTO sez. 5).
-- Alcune colonne tipizzate per filtri rapidi, il resto dei campi va in
-- `dati_specifici jsonb` (azienda, ruolo, dipendenti, classe, citta, anno,
-- interesse, ecc.: cambia per landing e cambiera' nel tempo).
-- `cliente_id` e `sito_id` sono denormalizzati per rendere semplici l'export
-- e la cancellazione per cliente (CONTESTO sez. 5).

create table crm.invii (
  id                      uuid primary key default gen_random_uuid(),

  cliente_id              uuid not null references crm.clienti(id) on delete restrict,
  sito_id                 uuid not null references crm.siti(id) on delete restrict,
  modulo_id               uuid not null references crm.moduli(id) on delete restrict,
  versione_id             uuid not null references crm.moduli_versioni(id) on delete restrict,
  chiave_id               uuid not null references crm.chiavi(id) on delete restrict,

  prova                   bool not null default false,

  -- colonne tipizzate (filtri console)
  email                   text,
  nome                    text,
  cognome                 text,
  telefono                text,

  -- consensi
  consenso_privacy        bool not null,
  consenso_marketing      bool,
  consenso_versione       text not null,

  -- minori (solo per moduli con richiede_maggiore_14 = true)
  maggiore_14             bool,
  email_genitore          text,

  -- tracking
  campagna                text,
  pagina                  text,
  utm_source              text,
  utm_medium              text,
  utm_campaign            text,

  -- antispam / forense
  secondi_compilazione    int,
  origin                  text,
  ip                      inet,

  -- resto dei campi del form (azienda, ruolo, dipendenti, classe, citta, ...)
  dati_specifici          jsonb not null default '{}'::jsonb,

  -- gestione da parte degli operatori
  stato                   text not null default 'nuovo'
                           check (stato in ('nuovo','contattato','archiviato','spam','in_attesa_consenso','consenso_rifiutato')),
  note                    text,

  creato_il               timestamptz not null default now(),
  creato_da               uuid,
  aggiornato_il           timestamptz not null default now(),
  aggiornato_da           uuid
);

-- Vincoli di integrita' (il DB tiene se l'API sbaglia) -----------------------

-- Senza consenso privacy l'invio non viene salvato (CONTESTO sez. 2 punto 7:
-- "ogni invio cita la versione del consenso; senza, l'API lo rifiuta").
alter table crm.invii
  add constraint chk_invii_consenso_privacy
  check (consenso_privacy = true);

-- Minore (< 14) senza email del genitore: non si puo' chiedere il consenso,
-- quindi l'invio non ha senso di esistere.
alter table crm.invii
  add constraint chk_invii_minore_ha_email_genitore
  check (
    (maggiore_14 is distinct from false)
    or (email_genitore is not null and length(trim(email_genitore)) > 0)
  );

-- Un minore (< 14) deve essere in `in_attesa_consenso` o `consenso_rifiutato`:
-- non puo' essere direttamente `contattato` o altro.
create or replace function crm.coerenza_stato_minori()
returns trigger
language plpgsql
as $$
begin
  if new.maggiore_14 is false
     and new.stato not in ('in_attesa_consenso', 'consenso_rifiutato') then
    raise exception
      'Invio di minore di 14 anni non puo'' essere nello stato "%". Deve essere in_attesa_consenso o consenso_rifiutato.',
      new.stato;
  end if;
  return new;
end;
$$;

create trigger trg_invii_coerenza_minori
  before insert or update on crm.invii
  for each row execute function crm.coerenza_stato_minori();

-- `prova` deriva dall'ambiente della chiave usata, in INSERT. La chiave e
-- il suo ambiente non cambiano (nel modello che abbiamo definito), quindi
-- non serve ricalcolare in UPDATE.
create or replace function crm.set_prova_da_chiave()
returns trigger
language plpgsql
as $$
declare
  v_ambiente text;
begin
  select ambiente into v_ambiente from crm.chiavi where id = new.chiave_id;
  if v_ambiente is null then
    raise exception 'Chiave % non trovata.', new.chiave_id;
  end if;
  new.prova := (v_ambiente = 'test');
  return new;
end;
$$;

create trigger trg_invii_prova_da_chiave
  before insert on crm.invii
  for each row execute function crm.set_prova_da_chiave();

create trigger trg_invii_audit
  before insert or update on crm.invii
  for each row execute function crm.set_audit_fields();

-- Indici per la console futura e per l'antispam -----------------------------

create index idx_invii_sito_data        on crm.invii(sito_id, creato_il desc);
create index idx_invii_modulo_data      on crm.invii(modulo_id, creato_il desc);
create index idx_invii_stato            on crm.invii(stato);
create index idx_invii_email            on crm.invii(email) where email is not null;
create index idx_invii_chiave           on crm.invii(chiave_id);
create index idx_invii_ip_data          on crm.invii(ip, creato_il desc) where ip is not null;
create index idx_invii_dati_specifici   on crm.invii using gin (dati_specifici);


-- 8. GRANT per il ruolo `crm_api` --------------------------------------------
-- La fondamenta ha gia' impostato ALTER DEFAULT PRIVILEGES, quindi queste
-- tabelle ereditano gia' i permessi corretti. Esplicito comunque per chiarezza
-- a chi legge: `crm_api` scrive invii, legge il resto; la console (futuro ruolo
-- separato) potra' aggiornare `invii.stato` e `invii.note`.

grant select, insert, update on crm.invii to crm_api;
grant select on crm.clienti, crm.siti, crm.moduli, crm.moduli_versioni, crm.chiavi to crm_api;
