-- migrate:up
-- Pay first (final review F9): every store sync reads `user_id = X OR store_held_by = X` (switch off included), and
-- retention, the E2 empty-account check and the FK's ON DELETE SET NULL look rows up by store_held_by. Only rows held
-- for another account have it set.
CREATE INDEX subscriptions_store_held_by_idx ON subscriptions(store_held_by) WHERE store_held_by IS NOT NULL;

-- migrate:down
DROP INDEX subscriptions_store_held_by_idx;
