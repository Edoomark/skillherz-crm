-- ============================================================================
-- Fix: consenti la pubblicazione di una versione bozza
-- ============================================================================
-- Il trigger `crm.vieta_modifica_versioni` bloccava TUTTI gli UPDATE su
-- `crm.moduli_versioni`, inclusa la transizione legittima della sola colonna
-- `pubblicata_il` da NULL a timestamp (che e' il meccanismo di "pubblicazione").
-- Senza questa deroga, l'endpoint `POST /v1/moduli/:id/pubblica` falliva con
-- 500 appena si cercava di pubblicare una versione in bozza.
--
-- Intento originale (CONTESTO sez. 2 punto 8): "una versione *pubblicata* e'
-- immutabile". Pubblicata = `pubblicata_il IS NOT NULL`. Finche' e' bozza,
-- l'UPDATE deve essere consentito ma SOLO per settare `pubblicata_il`:
-- tutti gli altri campi restano invariati anche da bozza, altrimenti si perde
-- la correlazione tra invii e definizione della versione.
--
-- DELETE: restano bloccati in ogni stato (nessun cleanup automatico).
-- ============================================================================

create or replace function crm.vieta_modifica_versioni()
returns trigger
language plpgsql
as $$
begin
  if TG_OP = 'DELETE' then
    raise exception 'crm.moduli_versioni e'' immutabile: crea una nuova versione (numero successivo) invece di eliminarla.';
  end if;

  -- Gia' pubblicata: nessuna modifica ammessa.
  if old.pubblicata_il is not null then
    raise exception 'crm.moduli_versioni e'' immutabile dopo la pubblicazione: crea una nuova versione (numero successivo) invece di modificare questa.';
  end if;

  -- Bozza: unica modifica ammessa e' settare pubblicata_il da NULL a timestamp.
  if new.pubblicata_il is null then
    raise exception 'UPDATE su crm.moduli_versioni consentito solo per pubblicare (set pubblicata_il).';
  end if;

  -- Verifica che SOLO pubblicata_il sia cambiata rispetto al resto della riga.
  if row(
       new.id, new.modulo_id, new.numero, new.campi,
       new.consenso_privacy_testo, new.consenso_privacy_versione,
       new.consenso_marketing_testo, new.consenso_marketing_versione,
       new.richiede_maggiore_14, new.creato_il, new.creato_da
     )
     is distinct from
     row(
       old.id, old.modulo_id, old.numero, old.campi,
       old.consenso_privacy_testo, old.consenso_privacy_versione,
       old.consenso_marketing_testo, old.consenso_marketing_versione,
       old.richiede_maggiore_14, old.creato_il, old.creato_da
     ) then
    raise exception 'crm.moduli_versioni: in UPDATE solo pubblicata_il puo'' cambiare (da NULL a timestamp).';
  end if;

  return new;
end;
$$;

comment on function crm.vieta_modifica_versioni() is
  'Trigger immutabilita'' versioni. Permette SOLO la transizione pubblicata_il NULL->timestamp su righe bozza. Dopo la pubblicazione: nessuna modifica. DELETE sempre vietato.';
