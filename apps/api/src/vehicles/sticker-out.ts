import { sql, type RawBuilder } from 'kysely';

/**
 * The in-house sticker of a code has left our shelf: it is packed, or it was shipped and did not
 * come back (2026-12-21, one code from stock). Judged by the shipment, not by the order status alone:
 * an order refunded after shipping (`decal_defect`) is still a sticker that went out.
 *
 * `tokenRef` names the `qr_tokens.id` column of the outer query; `exceptOrder` leaves one order out
 * (the order being packed). The inner aliases never clash with an outer `o` / `i`.
 */
export function stickerSentOut(tokenRef: string, exceptOrder?: RawBuilder<unknown> | string) {
  // A string is the order id (a bound value); a RawBuilder is a column of the outer query.
  const except = exceptOrder === undefined ? sql`` : sql`AND so_o.id <> ${exceptOrder}`;
  return sql<boolean>`EXISTS (
    SELECT 1 FROM decal_order_items so_i
    JOIN decal_orders so_o ON so_o.id = so_i.order_id
    WHERE so_i.qr_token_id = ${sql.ref(tokenRef)} ${except}
      AND (so_o.status = 'packed' OR (so_o.shipped_at IS NOT NULL AND so_o.returned_at IS NULL)))`;
}
