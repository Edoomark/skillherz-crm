-- ============================================================================
-- `crm.membri.user_id`: nullable per supportare onboarding via email
-- ============================================================================
-- Un admin aggiunge un membro inserendo nome+email+ruoli senza conoscere
-- l'`user_id` di Supabase Auth. Al primo login dell'utente, `GET /v1/me`
-- (quando non trova riga per user_id) cerca per email e, se trova una riga
-- con user_id NULL, la aggiorna. Da quel momento in poi vale il lookup
-- diretto per user_id.
--
-- La unique(user_id) resta: NULL non confligge con altri NULL (standard SQL).
-- La unique(email) assicura una sola riga per email.
-- ============================================================================

alter table crm.membri alter column user_id drop not null;

comment on column crm.membri.user_id is
  'ID Supabase Auth. NULL finche'' l''utente non accede la prima volta: GET /v1/me risolve email → user_id al primo accesso.';
