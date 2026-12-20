-- migrate:up
-- Pay first (design 2026-12-20, docs/superpowers/specs/2026-12-20-pay-first-design.md §4): a provisional customer
-- buys from the store sheet before giving an e-mail address and secures the account („Konto sichern“) right after.
-- Until then users.email is NULL and provisional_at is set. Everything else in the product keeps reading verified
-- accounts only; the kill switch signup.pay_first (default off) decides whether new provisional accounts exist.
ALTER TABLE users ALTER COLUMN email DROP NOT NULL;            -- UNIQUE stays; NULLs never collide
ALTER TABLE users ADD COLUMN provisional_at timestamptz;      -- set at creation, kept as history
-- §8 rule E3: a provisional account whose purchase moved to an existing account points at that account.
ALTER TABLE users ADD COLUMN merged_into uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users ADD CONSTRAINT users_email_or_provisional
  CHECK (email IS NOT NULL OR (kind = 'customer' AND provisional_at IS NOT NULL));
CREATE INDEX users_provisional_idx ON users(created_at) WHERE email IS NULL;
-- §7.1 guard: the RevenueCat app user id that currently holds this store contract when it is not the row's user
-- (an existing customer's purchase moved to a fresh provisional id by the store): the contract stays the owner's.
ALTER TABLE subscriptions ADD COLUMN store_held_by uuid REFERENCES users(id) ON DELETE SET NULL;

-- run_retention(): a full copy of 20261218000200; only the rule that deletes unconfirmed customers changes.
CREATE OR REPLACE FUNCTION run_retention()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  due_users uuid[];
  due_requests uuid[];
BEGIN
  UPDATE alerts SET scanner_ref = NULL, scanner_country = NULL
   WHERE (scanner_ref IS NOT NULL OR scanner_country IS NOT NULL)
     AND created_at < now() - interval '24 hours';

  UPDATE alerts SET block_ref = NULL
   WHERE block_ref IS NOT NULL AND created_at < now() - interval '30 days';

  UPDATE alerts SET custom_message_enc = NULL
   WHERE custom_message_enc IS NOT NULL AND created_at < now() - interval '7 days';

  -- Live chat: messages and the scanner's token hash 24 h after the chat closed. The 7-day rule stays
  -- as a backstop for messages of a chat that never closed properly.
  DELETE FROM alert_messages m
   USING chat_sessions s
   WHERE s.alert_id = m.alert_id AND s.status = 'closed' AND s.closed_at < now() - interval '24 hours';
  UPDATE chat_sessions SET token_hash = NULL, purged_at = now()
   WHERE status = 'closed' AND purged_at IS NULL AND closed_at < now() - interval '24 hours';
  DELETE FROM alert_messages WHERE created_at < now() - interval '7 days';
  DELETE FROM moderation_reviews WHERE created_at < now() - interval '30 days';

  UPDATE alerts SET status = 'expired'
   WHERE status IN ('created', 'dispatched', 'delivered') AND expires_at < now();

  -- verified_phone_hash and content_hidden go with the alert (and its chat session).
  DELETE FROM alerts WHERE created_at < now() - interval '90 days';
  DELETE FROM abuse_reports WHERE kind = 'fake_decal' AND created_at < now() - interval '90 days';

  UPDATE parking_sessions SET location_enc = NULL
   WHERE location_enc IS NOT NULL AND ended_at < now() - interval '24 hours';

  UPDATE decal_orders SET shipping_address_enc = '\x'::bytea
   WHERE delivered_at < now() - interval '90 days' AND octet_length(shipping_address_enc) > 0;

  DELETE FROM magic_link_tokens WHERE expires_at < now() - interval '1 day';
  DELETE FROM sessions          WHERE expires_at < now() - interval '7 days';
  DELETE FROM user_devices      WHERE last_seen_at < now() - interval '90 days';
  DELETE FROM scanner_blocks    WHERE expires_at < now();
  DELETE FROM phone_bans        WHERE expires_at < now();
  DELETE FROM phone_ban_reviews WHERE decided_at < now() - interval '13 months';
  DELETE FROM vehicle_protection
   WHERE (source = 'auto' AND active_until < now()) OR NOT active;
  DELETE FROM vehicle_modes     WHERE ends_at < now() - interval '1 day';
  UPDATE vehicle_transfers SET status = 'expired' WHERE status = 'pending' AND expires_at < now();
  DELETE FROM vehicle_transfers WHERE created_at < now() - interval '90 days';
  -- Store coupons: reservations are linked to a person and only needed to match a purchase (grace 24 h).
  DELETE FROM promo_reservations WHERE created_at < now() - interval '90 days';

  UPDATE break_glass_requests SET status = 'expired'
   WHERE status IN ('requested', 'approved')
     AND COALESCE(valid_until, created_at + interval '24 hours') < now();

  DELETE FROM vehicle_members
   WHERE consent IN ('pending', 'declined') AND invited_at < now() - interval '14 days';

  -- Unverified e-mail sign-ups (e-mail given, never confirmed): 24 h, as before.
  DELETE FROM users
   WHERE kind = 'customer' AND email IS NOT NULL AND email_verified_at IS NULL
     AND created_at < now() - interval '24 hours';
  -- Pay first (2026-12-20): provisional accounts. Never while any contract row exists or while they hold another
  -- account's store contract; 24 h without consent, 7 days after consenting to a purchase. RevenueCat may know
  -- the id (pay, coupon or restore tap): the worker deletes it there, never one that has the entitlement.
  -- The 24 h and 7 days are constants, not app_settings: they are retention periods, not limits (hard rule 6).
  WITH gone AS (
    DELETE FROM users u
     WHERE u.kind = 'customer' AND u.email IS NULL
       AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id OR s.store_held_by = u.id)
       AND u.created_at < now() - CASE WHEN EXISTS (SELECT 1 FROM consent_records c WHERE c.user_id = u.id)
                                       THEN interval '7 days' ELSE interval '24 hours' END
    RETURNING u.id)
  INSERT INTO outbox_events (topic, payload)
  SELECT 'revenuecat.delete_customer', jsonb_build_object('appUserId', id) FROM gone;

  DELETE FROM provider_status_events WHERE captured_at < now() - interval '90 days';
  DELETE FROM outbox_events WHERE processed_at < now() - interval '7 days';

  DELETE FROM audit_logs
   WHERE created_at < now() - interval '12 months'
     AND id <= (SELECT last_id FROM audit_stream_state WHERE id = 1);

  -- Fallback for due deletions (the worker's accounts.delete normally does this and mails the person):
  -- mark the database step done, delete, and close the request when nothing else is open.
  SELECT coalesce(array_agg(u.id), '{}') INTO due_users FROM users u
   WHERE u.status = 'pending_deletion' AND u.deletion_due_at < now()
     AND NOT EXISTS (
       SELECT 1 FROM data_subject_requests r
         JOIN dsr_processor_steps s ON s.dsr_id = r.id
        WHERE r.user_id = u.id AND r.type = 'erasure' AND s.automated
          AND s.processor <> 'parkshield_db' AND s.status IN ('pending', 'failed'));
  SELECT coalesce(array_agg(r.id), '{}') INTO due_requests FROM data_subject_requests r
   WHERE r.user_id = ANY (due_users) AND r.type = 'erasure' AND r.status = 'in_progress';
  UPDATE dsr_processor_steps
     SET status = 'done', evidence_ref = 'users row and cascades deleted (retention)', completed_at = now()
   WHERE dsr_id = ANY (due_requests) AND processor = 'parkshield_db' AND status IN ('pending', 'failed');
  DELETE FROM users WHERE id = ANY (due_users);
  UPDATE data_subject_requests r SET status = 'completed', completed_at = now()
   WHERE r.id = ANY (due_requests)
     AND NOT EXISTS (
       SELECT 1 FROM dsr_processor_steps s
        WHERE s.dsr_id = r.id AND s.status IN ('pending', 'failed'));
END $function$;


-- migrate:down
-- Only possible while no paid provisional account exists (the SET NOT NULL fails otherwise, on purpose).
DELETE FROM users u WHERE u.email IS NULL AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id);
-- run_retention(): the up body of 20261218000200 unchanged (with its 90-day coupon-reservation rule).
CREATE OR REPLACE FUNCTION run_retention()
 RETURNS void
 LANGUAGE plpgsql
AS $function$
DECLARE
  due_users uuid[];
  due_requests uuid[];
BEGIN
  UPDATE alerts SET scanner_ref = NULL, scanner_country = NULL
   WHERE (scanner_ref IS NOT NULL OR scanner_country IS NOT NULL)
     AND created_at < now() - interval '24 hours';

  UPDATE alerts SET block_ref = NULL
   WHERE block_ref IS NOT NULL AND created_at < now() - interval '30 days';

  UPDATE alerts SET custom_message_enc = NULL
   WHERE custom_message_enc IS NOT NULL AND created_at < now() - interval '7 days';

  -- Live chat: messages and the scanner's token hash 24 h after the chat closed. The 7-day rule stays
  -- as a backstop for messages of a chat that never closed properly.
  DELETE FROM alert_messages m
   USING chat_sessions s
   WHERE s.alert_id = m.alert_id AND s.status = 'closed' AND s.closed_at < now() - interval '24 hours';
  UPDATE chat_sessions SET token_hash = NULL, purged_at = now()
   WHERE status = 'closed' AND purged_at IS NULL AND closed_at < now() - interval '24 hours';
  DELETE FROM alert_messages WHERE created_at < now() - interval '7 days';
  DELETE FROM moderation_reviews WHERE created_at < now() - interval '30 days';

  UPDATE alerts SET status = 'expired'
   WHERE status IN ('created', 'dispatched', 'delivered') AND expires_at < now();

  -- verified_phone_hash and content_hidden go with the alert (and its chat session).
  DELETE FROM alerts WHERE created_at < now() - interval '90 days';
  DELETE FROM abuse_reports WHERE kind = 'fake_decal' AND created_at < now() - interval '90 days';

  UPDATE parking_sessions SET location_enc = NULL
   WHERE location_enc IS NOT NULL AND ended_at < now() - interval '24 hours';

  UPDATE decal_orders SET shipping_address_enc = '\x'::bytea
   WHERE delivered_at < now() - interval '90 days' AND octet_length(shipping_address_enc) > 0;

  DELETE FROM magic_link_tokens WHERE expires_at < now() - interval '1 day';
  DELETE FROM sessions          WHERE expires_at < now() - interval '7 days';
  DELETE FROM user_devices      WHERE last_seen_at < now() - interval '90 days';
  DELETE FROM scanner_blocks    WHERE expires_at < now();
  DELETE FROM phone_bans        WHERE expires_at < now();
  DELETE FROM phone_ban_reviews WHERE decided_at < now() - interval '13 months';
  DELETE FROM vehicle_protection
   WHERE (source = 'auto' AND active_until < now()) OR NOT active;
  DELETE FROM vehicle_modes     WHERE ends_at < now() - interval '1 day';
  UPDATE vehicle_transfers SET status = 'expired' WHERE status = 'pending' AND expires_at < now();
  DELETE FROM vehicle_transfers WHERE created_at < now() - interval '90 days';
  -- Store coupons: reservations are linked to a person and only needed to match a purchase (grace 24 h).
  DELETE FROM promo_reservations WHERE created_at < now() - interval '90 days';

  UPDATE break_glass_requests SET status = 'expired'
   WHERE status IN ('requested', 'approved')
     AND COALESCE(valid_until, created_at + interval '24 hours') < now();

  DELETE FROM vehicle_members
   WHERE consent IN ('pending', 'declined') AND invited_at < now() - interval '14 days';

  DELETE FROM users
   WHERE kind = 'customer' AND email_verified_at IS NULL AND created_at < now() - interval '24 hours';

  DELETE FROM provider_status_events WHERE captured_at < now() - interval '90 days';
  DELETE FROM outbox_events WHERE processed_at < now() - interval '7 days';

  DELETE FROM audit_logs
   WHERE created_at < now() - interval '12 months'
     AND id <= (SELECT last_id FROM audit_stream_state WHERE id = 1);

  -- Fallback for due deletions (the worker's accounts.delete normally does this and mails the person):
  -- mark the database step done, delete, and close the request when nothing else is open.
  SELECT coalesce(array_agg(u.id), '{}') INTO due_users FROM users u
   WHERE u.status = 'pending_deletion' AND u.deletion_due_at < now()
     AND NOT EXISTS (
       SELECT 1 FROM data_subject_requests r
         JOIN dsr_processor_steps s ON s.dsr_id = r.id
        WHERE r.user_id = u.id AND r.type = 'erasure' AND s.automated
          AND s.processor <> 'parkshield_db' AND s.status IN ('pending', 'failed'));
  SELECT coalesce(array_agg(r.id), '{}') INTO due_requests FROM data_subject_requests r
   WHERE r.user_id = ANY (due_users) AND r.type = 'erasure' AND r.status = 'in_progress';
  UPDATE dsr_processor_steps
     SET status = 'done', evidence_ref = 'users row and cascades deleted (retention)', completed_at = now()
   WHERE dsr_id = ANY (due_requests) AND processor = 'parkshield_db' AND status IN ('pending', 'failed');
  DELETE FROM users WHERE id = ANY (due_users);
  UPDATE data_subject_requests r SET status = 'completed', completed_at = now()
   WHERE r.id = ANY (due_requests)
     AND NOT EXISTS (
       SELECT 1 FROM dsr_processor_steps s
        WHERE s.dsr_id = r.id AND s.status IN ('pending', 'failed'));
END $function$;

ALTER TABLE subscriptions DROP COLUMN store_held_by;
DROP INDEX users_provisional_idx;
ALTER TABLE users DROP CONSTRAINT users_email_or_provisional;
ALTER TABLE users DROP COLUMN merged_into;
ALTER TABLE users DROP COLUMN provisional_at;
ALTER TABLE users ALTER COLUMN email SET NOT NULL;
