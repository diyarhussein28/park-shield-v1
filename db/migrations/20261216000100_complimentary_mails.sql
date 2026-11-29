-- migrate:up
-- Complimentary access e-mails (phase 3, docs/complimentary-access.md): the reminder 7 days before a
-- limited access ends goes out once per term (reactivation clears it).
ALTER TABLE complimentary_grants ADD COLUMN expiry_reminded_at timestamptz;

-- migrate:down
ALTER TABLE complimentary_grants DROP COLUMN expiry_reminded_at;
