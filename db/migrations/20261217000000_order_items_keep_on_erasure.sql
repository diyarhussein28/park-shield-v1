-- migrate:up
-- Account deletion (US-32) deletes the user, which cascades to vehicles and qr_tokens. Sticker
-- orders are kept for bookkeeping (decal_orders.user_id SET NULL), but their lines pointed at the
-- QR code with ON DELETE RESTRICT, so every owner with a sticker order could never be deleted and
-- the worker retried (and mailed „account deleted“) every 10 minutes. The order line now keeps
-- product and price and loses only the code.
ALTER TABLE decal_order_items ALTER COLUMN qr_token_id DROP NOT NULL;
ALTER TABLE decal_order_items DROP CONSTRAINT decal_order_items_qr_token_id_fkey;
ALTER TABLE decal_order_items
  ADD CONSTRAINT decal_order_items_qr_token_id_fkey
  FOREIGN KEY (qr_token_id) REFERENCES qr_tokens(id) ON DELETE SET NULL;

-- migrate:down
ALTER TABLE decal_order_items DROP CONSTRAINT decal_order_items_qr_token_id_fkey;
DELETE FROM decal_order_items WHERE qr_token_id IS NULL;
ALTER TABLE decal_order_items ALTER COLUMN qr_token_id SET NOT NULL;
ALTER TABLE decal_order_items
  ADD CONSTRAINT decal_order_items_qr_token_id_fkey
  FOREIGN KEY (qr_token_id) REFERENCES qr_tokens(id) ON DELETE RESTRICT;
