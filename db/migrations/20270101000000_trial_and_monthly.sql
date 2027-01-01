-- migrate:up
-- Monthly plan and the stores' 7-day free trial (owner decision 2027-01-01,
-- docs/superpowers/specs/2027-01-01-monthly-trial-design.md). `billing_interval` has 'month' already.
-- A contract is in its trial while trial_ends_at is set and first_paid_at is not. Contracts without a
-- trial keep all four columns NULL, so nothing changes for them.
ALTER TABLE subscriptions
  ADD COLUMN trial_started_at timestamptz,
  ADD COLUMN trial_ends_at timestamptz,
  -- The store confirmed the first payment after the trial (never inferred from the date).
  ADD COLUMN first_paid_at timestamptz,
  ADD COLUMN trial_reminded_at timestamptz,
  ADD CONSTRAINT subscriptions_trial_dates CHECK (
    (trial_started_at IS NULL) = (trial_ends_at IS NULL)
    AND (trial_ends_at IS NOT NULL OR (first_paid_at IS NULL AND trial_reminded_at IS NULL))
  );

CREATE INDEX subscriptions_open_trial_idx ON subscriptions (trial_ends_at)
  WHERE trial_ends_at IS NOT NULL AND first_paid_at IS NULL;

-- migrate:down
DROP INDEX subscriptions_open_trial_idx;
ALTER TABLE subscriptions
  DROP CONSTRAINT subscriptions_trial_dates,
  DROP COLUMN trial_reminded_at,
  DROP COLUMN first_paid_at,
  DROP COLUMN trial_ends_at,
  DROP COLUMN trial_started_at;
