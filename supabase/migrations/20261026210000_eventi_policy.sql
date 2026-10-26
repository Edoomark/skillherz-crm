-- ============================================================================
-- Estende crm.eventi.entita_tipo per includere 'policy'
-- ============================================================================
-- Serve agli endpoint di gestione crm.policy_versioni (D5): quando si crea
-- una nuova versione o la si pubblica, logghiamo in crm.eventi.
-- ============================================================================

alter table crm.eventi drop constraint if exists eventi_entita_tipo_check;

alter table crm.eventi add constraint eventi_entita_tipo_check
  check (entita_tipo in (
    'invio', 'modulo', 'versione', 'chiave',
    'membro', 'cliente', 'sito', 'policy'
  ));
