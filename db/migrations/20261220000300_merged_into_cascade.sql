-- migrate:up
-- Pay first (final review F8): deleting an account also deletes the provisional accounts merged into it (§8 E3), in
-- the same statement, so their contract rows go with them as the account's own do (subscriptions cascade). With
-- ON DELETE SET NULL the merged account stayed behind as an orphaned paid „Konto sichern“ account that retention
-- keeps for ever (a GDPR erasure gap). Covers every deletion path: the worker's account deletion and the retention
-- fallback. Nothing else deletes an account that has merged accounts (E2 never deletes one, see secure-account).
ALTER TABLE users DROP CONSTRAINT users_merged_into_fkey;
ALTER TABLE users ADD CONSTRAINT users_merged_into_fkey
  FOREIGN KEY (merged_into) REFERENCES users(id) ON DELETE CASCADE;

-- migrate:down
ALTER TABLE users DROP CONSTRAINT users_merged_into_fkey;
ALTER TABLE users ADD CONSTRAINT users_merged_into_fkey
  FOREIGN KEY (merged_into) REFERENCES users(id) ON DELETE SET NULL;
