-- migrate:up
-- Store coupons, fix wave (Ruling 4 / review I4): a lapsed customer who buys again with a coupon is reported by
-- RevenueCat as RENEWAL on the old contract row, so one subscription can hold several coupon redemptions. Store
-- redemptions are unique per store transaction instead of per subscription; Stripe redemptions stay one per
-- subscription (their insert relies on it for the webhook + return confirmation race).
ALTER TABLE promo_redemptions ADD COLUMN store_transaction_id text;
UPDATE promo_redemptions SET store_transaction_id = 'sub:' || subscription_id WHERE match <> 'stripe';
DROP INDEX promo_redemptions_subscription;
CREATE UNIQUE INDEX promo_redemptions_store_transaction
  ON promo_redemptions (provider, store_transaction_id);
CREATE UNIQUE INDEX promo_redemptions_stripe_subscription
  ON promo_redemptions (subscription_id) WHERE match = 'stripe';
CREATE INDEX promo_redemptions_subscription_any ON promo_redemptions (subscription_id);
ALTER TABLE promo_redemptions ADD CONSTRAINT promo_redemptions_store_transaction_set
  CHECK (match = 'stripe' OR store_transaction_id IS NOT NULL);

-- migrate:down
-- keep the oldest redemption per subscription to restore the one-per-subscription shape
DELETE FROM promo_redemptions a USING promo_redemptions b
  WHERE a.subscription_id = b.subscription_id
    AND (a.redeemed_at, a.id::text) > (b.redeemed_at, b.id::text);
ALTER TABLE promo_redemptions DROP CONSTRAINT promo_redemptions_store_transaction_set;
DROP INDEX promo_redemptions_subscription_any;
DROP INDEX promo_redemptions_stripe_subscription;
DROP INDEX promo_redemptions_store_transaction;
CREATE UNIQUE INDEX promo_redemptions_subscription ON promo_redemptions (subscription_id);
ALTER TABLE promo_redemptions DROP COLUMN store_transaction_id;
