-- migrate:up
-- Pay first „Konto sichern“ (design 2026-12-20, docs/superpowers/specs/2026-12-20-pay-first-design.md §5.3, §8 E3).

-- GET /v1/me/profile asks on every app start whether a provisional account was merged into this one
-- (`secure: 'move_purchase'`); only merged provisional accounts have the column set. Also serves the FK check of
-- merged_into when an account is deleted.
CREATE INDEX users_merged_into_idx ON users(merged_into) WHERE merged_into IS NOT NULL;

-- consent_records stay append-only (forbid_change: nothing may change except to NULL, as ON DELETE SET NULL
-- does). The one more change allowed: user_id following a merge (§8 E3), from a provisional account (still without
-- an e-mail) to the account it was merged into (users.merged_into). Text, version, time, IP hash and contract link
-- never change.
CREATE FUNCTION consent_records_forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  o jsonb := to_jsonb(OLD) - 'user_id';
  n jsonb := to_jsonb(NEW) - 'user_id';
  k text;
BEGIN
  FOR k IN SELECT jsonb_object_keys(o) LOOP
    IF n -> k IS DISTINCT FROM o -> k AND n ->> k IS NOT NULL THEN
      RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
    END IF;
  END LOOP;
  IF NEW.user_id IS DISTINCT FROM OLD.user_id AND NEW.user_id IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM users u
                      WHERE u.id = OLD.user_id AND u.email IS NULL AND u.merged_into = NEW.user_id) THEN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER consent_records_append_only ON consent_records;
CREATE TRIGGER consent_records_append_only BEFORE UPDATE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION consent_records_forbid_change();

-- migrate:down
DROP TRIGGER consent_records_append_only ON consent_records;
CREATE TRIGGER consent_records_append_only BEFORE UPDATE ON consent_records
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
DROP FUNCTION consent_records_forbid_change();
DROP INDEX users_merged_into_idx;
