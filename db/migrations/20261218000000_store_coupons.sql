-- migrate:up
CREATE TABLE promo_tiers (
  term text NOT NULL CHECK (term IN ('year','lifetime')),
  pct smallint NOT NULL CHECK (pct IN (25,50,75)),
  enabled boolean NOT NULL DEFAULT false,
  apple_offer_type text NOT NULL CHECK (apple_offer_type IN ('subscription','iap')),
  apple_offer_name text NOT NULL,          -- reference name in App Store Connect = webhook offer_code
  apple_offer_id text,                      -- resolved by the sweep
  play_offer_id text,                       -- year: 'coupon-25'
  play_option_tag text,                     -- year: 'ps-coupon-25'
  play_product_id text,                     -- lifetime: 'parkshield_lifetime_c25'
  price_cents integer NOT NULL,             -- Apple target price (iOS display)
  renewal_cents integer,                    -- year: 1999
  updated_by uuid REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (term, pct)
);
INSERT INTO promo_tiers (term,pct,enabled,apple_offer_type,apple_offer_name,play_offer_id,play_option_tag,play_product_id,price_cents,renewal_cents) VALUES
 ('year',25,true,'subscription','Coupon 25 Annual','coupon-25','ps-coupon-25',NULL,1499,1999),
 ('year',50,true,'subscription','Coupon 50 Annual','coupon-50','ps-coupon-50',NULL,999,1999),
 ('year',75,false,'subscription','Coupon 75 Annual','coupon-75','ps-coupon-75',NULL,499,1999),
 ('lifetime',25,true,'iap','Coupon 25 Lifetime',NULL,NULL,'parkshield_lifetime_c25',2249,NULL),
 ('lifetime',50,true,'iap','Coupon 50 Lifetime',NULL,NULL,'parkshield_lifetime_c50',1499,NULL),
 ('lifetime',75,false,'iap','Coupon 75 Lifetime',NULL,NULL,'parkshield_lifetime_c75',749,NULL);

ALTER TABLE promo_codes
  ADD COLUMN channel text NOT NULL DEFAULT 'stripe' CHECK (channel IN ('stripe','store')),
  ADD COLUMN tier_pct smallint,
  ADD COLUMN terms text[],
  ADD COLUMN valid_from timestamptz,
  ADD COLUMN one_per_customer boolean NOT NULL DEFAULT true,
  ADD COLUMN new_customers_only boolean NOT NULL DEFAULT false,
  ADD COLUMN campaign text,
  ADD COLUMN deactivated_at timestamptz,
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now(),
  ADD CONSTRAINT promo_store_shape CHECK (channel <> 'store' OR (tier_pct IN (25,50,75)
    AND cardinality(terms) > 0 AND terms <@ ARRAY['year','lifetime'] AND max_redemptions IS NOT NULL));

CREATE TABLE promo_store_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  term text NOT NULL, pct smallint NOT NULL,
  apple_code_id text NOT NULL UNIQUE,
  code_enc bytea NOT NULL, code_hash bytea NOT NULL UNIQUE,
  number_of_codes integer NOT NULL,
  quarter text NOT NULL,                     -- '2026-Q4'
  expires_at timestamptz NOT NULL,
  active boolean NOT NULL DEFAULT true,
  replaced_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (term, pct) REFERENCES promo_tiers (term, pct)
);

CREATE TABLE promo_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promo_code_id uuid NOT NULL REFERENCES promo_codes(id),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  term text NOT NULL CHECK (term IN ('year','lifetime')),
  platform text NOT NULL CHECK (platform IN ('ios','android')),
  status text NOT NULL DEFAULT 'reserved' CHECK (status IN ('reserved','released','purchased')),
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);
CREATE UNIQUE INDEX promo_reservations_live ON promo_reservations (promo_code_id, user_id, term)
  WHERE status = 'reserved';
CREATE INDEX promo_reservations_user ON promo_reservations (user_id, created_at DESC);

ALTER TABLE promo_redemptions DROP CONSTRAINT promo_redemptions_pkey;
ALTER TABLE promo_redemptions
  ADD COLUMN id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  ALTER COLUMN promo_code_id DROP NOT NULL,
  ADD COLUMN user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  ADD COLUMN term text, ADD COLUMN platform text, ADD COLUMN tier_pct smallint,
  ADD COLUMN provider text, ADD COLUMN amount_cents integer, ADD COLUMN currency text,
  ADD COLUMN proceeds_cents integer, ADD COLUMN commission_cents integer,
  ADD COLUMN refunded_at timestamptz,
  ADD COLUMN match text NOT NULL DEFAULT 'stripe' CHECK (match IN ('stripe','reservation','unattributed'));
CREATE UNIQUE INDEX promo_redemptions_subscription ON promo_redemptions (subscription_id);

CREATE TABLE promo_link_clicks (
  promo_code_id uuid NOT NULL REFERENCES promo_codes(id) ON DELETE CASCADE,
  day date NOT NULL, clicks integer NOT NULL DEFAULT 0,
  PRIMARY KEY (promo_code_id, day)
);

-- migrate:down
DROP TABLE promo_link_clicks;

DROP INDEX promo_redemptions_subscription;
-- rows added by the store flow have no code or no unique pair: drop them to restore the original shape
DELETE FROM promo_redemptions WHERE promo_code_id IS NULL;
DELETE FROM promo_redemptions a USING promo_redemptions b
  WHERE a.promo_code_id = b.promo_code_id AND a.subscription_id = b.subscription_id AND a.ctid > b.ctid;
ALTER TABLE promo_redemptions
  DROP COLUMN match, DROP COLUMN refunded_at, DROP COLUMN commission_cents, DROP COLUMN proceeds_cents,
  DROP COLUMN currency, DROP COLUMN amount_cents, DROP COLUMN provider, DROP COLUMN tier_pct,
  DROP COLUMN platform, DROP COLUMN term, DROP COLUMN user_id,
  DROP COLUMN id;
ALTER TABLE promo_redemptions
  ALTER COLUMN promo_code_id SET NOT NULL,
  ADD CONSTRAINT promo_redemptions_pkey PRIMARY KEY (promo_code_id, subscription_id);

DROP TABLE promo_reservations;
DROP TABLE promo_store_codes;

ALTER TABLE promo_codes
  DROP CONSTRAINT promo_store_shape,
  DROP COLUMN updated_at, DROP COLUMN deactivated_at, DROP COLUMN campaign,
  DROP COLUMN new_customers_only, DROP COLUMN one_per_customer, DROP COLUMN valid_from,
  DROP COLUMN terms, DROP COLUMN tier_pct, DROP COLUMN channel;

DROP TABLE promo_tiers;
