-- migrate:up
-- Complimentary access (Gratiszugang, owner decision 2026-11-29, docs/complimentary-access.md): staff
-- grant full access by e-mail address. A claimed grant is an ordinary row in `subscriptions` with the new
-- provider 'complimentary' (the entitlement hub every access check already reads); this table holds the
-- grant itself, also before the person has an account. Nothing is paid, nothing renews.
-- The new enum value cannot be used in this transaction (PostgreSQL), so no index or row here names it.
ALTER TYPE billing_provider ADD VALUE IF NOT EXISTS 'complimentary';

CREATE TYPE complimentary_category AS ENUM (
  'influencer',
  'friends_family',
  'partner',
  'team',
  'promotion'
);
-- pending: no account claimed it yet · active: a live subscription row exists ·
-- expired: its end date passed · revoked: staff ended it.
CREATE TYPE complimentary_status AS ENUM ('pending', 'active', 'expired', 'revoked');

CREATE TABLE complimentary_grants (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Normalised like users.email (trimmed, lower case; citext compares case-insensitively).
  email             citext NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
  category          complimentary_category NOT NULL,
  -- null = unlimited (lifetime); otherwise access ends at this moment.
  ends_at           timestamptz,
  note              text CHECK (note IS NULL OR length(note) <= 500),
  status            complimentary_status NOT NULL DEFAULT 'pending',
  -- Staff confirmed the person agreed to be invited (§ 7 UWG); a grant without it is refused.
  consent_confirmed boolean NOT NULL CHECK (consent_confirmed),
  user_id           uuid REFERENCES users(id) ON DELETE SET NULL,
  subscription_id   uuid REFERENCES subscriptions(id) ON DELETE SET NULL,
  granted_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  revoked_by        uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  claimed_at        timestamptz,
  revoked_at        timestamptz,
  invite_sent_at    timestamptz,
  invite_count      integer NOT NULL DEFAULT 0 CHECK (invite_count >= 0)
);
-- One open grant per address and per account: no duplicates, no second free decal through a second grant.
CREATE UNIQUE INDEX complimentary_grants_open_email
  ON complimentary_grants (email) WHERE status IN ('pending', 'active');
CREATE UNIQUE INDEX complimentary_grants_open_user
  ON complimentary_grants (user_id) WHERE status IN ('pending', 'active') AND user_id IS NOT NULL;
CREATE INDEX complimentary_grants_list ON complimentary_grants (status, created_at DESC);
CREATE INDEX complimentary_grants_subscription ON complimentary_grants (subscription_id);

INSERT INTO permissions (code, description) VALUES
 ('complimentary.read',   'See complimentary access grants (e-mail, category, state)'),
 ('complimentary.manage', 'Grant, revoke and reactivate complimentary access, resend invitations');
INSERT INTO staff_role_permissions (role_code, permission_code) VALUES
 ('admin', 'complimentary.read'), ('admin', 'complimentary.manage');

-- migrate:down
DELETE FROM staff_role_permissions
 WHERE permission_code IN ('complimentary.read', 'complimentary.manage');
DELETE FROM permissions WHERE code IN ('complimentary.read', 'complimentary.manage');
-- Complimentary contracts end with the feature (no paid row is touched).
UPDATE subscriptions SET status = 'canceled', canceled_at = coalesce(canceled_at, now())
 WHERE provider::text = 'complimentary' AND status IN ('active', 'past_due');
DROP TABLE complimentary_grants;
DROP TYPE complimentary_status;
DROP TYPE complimentary_category;
-- Enum values cannot be dropped in PostgreSQL; 'complimentary' stays in billing_provider (unused).
