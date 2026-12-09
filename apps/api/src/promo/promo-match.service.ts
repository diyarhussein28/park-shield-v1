import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { sql } from 'kysely';
import type { Logger } from 'pino';
import type { Db } from '../core/core.module';
import { sha256 } from '../core/crypto';
import { SettingsService } from '../core/settings.service';
import { DB, LOGGER, VALKEY } from '../core/tokens';
import type { StorePurchase } from '../billing/store-sync.service';
import {
  CLOCK_SKEW_MS,
  commissionCents,
  pickReservation,
  proceedsCents,
  tierOfPurchase,
  type Platform,
  type ReservationRow,
  type Term,
  type TierRow,
} from './rules';

/** Queued by store-sync after its transaction committed (never inside it): one per new store purchase. */
export const PROMO_MATCH_TOPIC = 'promo.match';
/** Queued by store-sync when a store contract is refunded. */
export const PROMO_REFUND_TOPIC = 'promo.refund';

export type PromoMatchPayload = { subscriptionId: string; userId: string } & StorePurchase;

const LEAK_TTL_SECONDS = 2 * 86_400;

/** The product id without Play's base plan suffix (`parkshield_yearly:yearly` → `parkshield_yearly`). */
const baseProduct = (id: string | null | undefined) => (id ?? '').split(':')[0];

/**
 * Attributes a store purchase to a coupon (store coupons, design §5/§6). Runs in its own outbox job after the
 * subscription is committed: whatever happens here (a bug, a lock, a missing tier) never blocks, delays or undoes
 * the purchase or the entitlement. Idempotent: one redemption per store transaction (unique index), so a
 * replayed webhook or a retried job changes nothing. A lapsed customer's coupon purchase arrives as RENEWAL on
 * the old contract row (Apple keeps the original transaction): it is a second redemption of that contract, but
 * only when it matches a reservation (a renewal is never stored as unattributed).
 */
@Injectable()
export class PromoMatchService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async match(p: PromoMatchPayload): Promise<'matched' | 'unattributed' | 'skipped'> {
    const tiers: TierRow[] = (
      await this.db
        .selectFrom('promo_tiers')
        .select(['term', 'pct', 'enabled', 'apple_offer_name', 'play_offer_id', 'play_product_id'])
        .execute()
    ).map((t) => ({
      term: t.term as Term,
      pct: t.pct,
      enabled: t.enabled,
      appleOfferName: t.apple_offer_name,
      playOfferId: t.play_offer_id,
      playProductId: t.play_product_id,
    }));
    const tier = tierOfPurchase(p, tiers) ?? (await this.tierOfAppleCode(p));
    const ours =
      p.store === 'app_store' && Boolean(p.offerCode) && p.productId.startsWith('parkshield_');
    if (!tier && (p.renewal || !ours)) return 'skipped';
    if (!tier) {
      // An Apple offer code we cannot map (review I3): Apple may report the typed custom code instead of
      // the offer's name for production codes. Never drop a discounted purchase silently: store it
      // unattributed and warn (without the code: it would hand out a discount).
      this.logger.warn(
        { productId: baseProduct(p.productId), offerCodeLength: p.offerCode!.length },
        'promo match: unknown Apple offer code, stored unattributed',
      );
    }
    const term: Term =
      tier?.term ?? (p.productId.startsWith('parkshield_lifetime') ? 'lifetime' : 'year');
    const tierPct = tier?.pct ?? null;
    const platform: Platform = p.store === 'app_store' ? 'ios' : 'android';
    const purchasedAt = new Date(p.purchasedAt);
    const at = Number.isNaN(purchasedAt.getTime()) ? new Date() : purchasedAt;
    const [vat, fee, grace] = await Promise.all([
      this.settings.get('promo.vat_pct', 19),
      this.settings.get('promo.store_fee_pct', 15),
      this.settings.get('promo.match_grace_minutes', 1440),
    ]);
    const amountCents = p.amount == null ? null : Math.round(Number(p.amount) * 100);
    const eur = p.currency === 'EUR' && amountCents !== null;
    const proceeds = eur ? proceedsCents(amountCents, Number(vat), Number(fee)) : null;
    const transactionId = p.transactionId || `sub:${p.subscriptionId}`;

    const outcome = await this.db.transaction().execute(async (trx) => {
      // Serialises with refund() for the same contract, so a refund can never slip between the two.
      await sql`SELECT pg_advisory_xact_lock(hashtext(${`promo:sub:${p.subscriptionId}`}))`.execute(
        trx,
      );
      const done = await trx
        .selectFrom('promo_redemptions')
        .select('id')
        .where('provider', '=', p.store)
        .where('store_transaction_id', '=', transactionId)
        .executeTakeFirst();
      if (done) return 'skipped' as const;
      const sub = await trx
        .selectFrom('subscriptions')
        .select(['user_id', 'provider', 'store_product_id', 'refunded_at'])
        .where('id', '=', p.subscriptionId)
        .executeTakeFirst();
      if (!sub || sub.user_id !== p.userId || sub.provider !== p.store) return 'skipped' as const;
      // RevenueCat can attach the event to an older contract (e.g. the account already owns Lifetime and
      // the coupon purchase made no contract of its own): never book the coupon on a different product.
      if (baseProduct(sub.store_product_id) !== baseProduct(p.productId)) {
        this.logger.warn(
          { term, pct: tierPct, platform, productId: baseProduct(p.productId) },
          'promo match: purchase is not the contract product, skipped',
        );
        return 'skipped' as const;
      }

      // The customer's reservations, locked: two purchases can never claim the same one.
      const rows = await trx
        .selectFrom('promo_reservations as r')
        .innerJoin('promo_codes as c', 'c.id', 'r.promo_code_id')
        .leftJoin('partners as pa', 'pa.id', 'c.partner_id')
        .select([
          'r.id',
          'r.promo_code_id',
          'r.term',
          'r.platform',
          'r.status',
          'r.created_at',
          'r.expires_at',
          'c.tier_pct',
          'pa.commission_pct',
        ])
        .where('r.user_id', '=', p.userId)
        .forUpdate('r')
        .execute();
      const picked =
        tierPct === null
          ? null
          : pickReservation(
              rows
                .filter((r) => r.tier_pct !== null)
                .map((r): ReservationRow => ({
                  id: r.id,
                  promoCodeId: r.promo_code_id,
                  term: r.term as Term,
                  platform: r.platform as Platform,
                  pct: r.tier_pct!,
                  createdAt: r.created_at,
                  expiresAt: r.expires_at,
                  status: r.status as ReservationRow['status'],
                })),
              { term, pct: tierPct, platform },
              at,
              Number(grace),
            );
      // A renewal is a coupon purchase only with its reservation (a lapsed customer who checked a coupon).
      if (p.renewal && !picked) return 'skipped' as const;
      const row = picked ? rows.find((r) => r.id === picked.id)! : null;
      const pct = row?.commission_pct == null ? null : Number(row.commission_pct);
      const inserted = await trx
        .insertInto('promo_redemptions')
        .values({
          subscription_id: p.subscriptionId,
          store_transaction_id: transactionId,
          promo_code_id: picked?.promoCodeId ?? null,
          user_id: p.userId,
          term,
          platform,
          tier_pct: tierPct,
          provider: p.store,
          amount_cents: amountCents,
          currency: p.currency,
          proceeds_cents: proceeds,
          commission_cents: proceeds === null ? null : picked ? commissionCents(proceeds, pct) : 0,
          // A refund that reached the contract before this match (an older refund of a lapsed contract does
          // not belong to this purchase).
          refunded_at:
            sub.refunded_at && sub.refunded_at.getTime() >= at.getTime() - CLOCK_SKEW_MS
              ? sub.refunded_at
              : null,
          match: picked ? 'reservation' : 'unattributed',
        })
        .onConflict((oc) => oc.columns(['provider', 'store_transaction_id']).doNothing())
        .returning('id')
        .executeTakeFirst();
      if (!inserted) return 'skipped' as const;
      if (picked) {
        await trx
          .updateTable('promo_reservations')
          .set({ status: 'purchased' })
          .where('id', '=', picked.id)
          .execute();
        return 'matched' as const;
      }
      return 'unattributed' as const;
    });

    if (outcome === 'unattributed' && tierPct !== null) {
      // An alert problem must not retry the job (the row is stored): log and go on.
      await this.leakAlert(term, tierPct, platform).catch((err: unknown) =>
        this.logger.error({ err: String(err) }, 'promo leak alert check failed'),
      );
    }
    return outcome;
  }

  /**
   * Marks the contract's newest redemption refunded (idempotent; a lapsed contract's older coupon purchase is
   * not this refund). Without one yet, the later match copies the contract's refund time.
   */
  async refund(subscriptionId: string): Promise<void> {
    await this.db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${`promo:sub:${subscriptionId}`}))`.execute(
        trx,
      );
      await trx
        .updateTable('promo_redemptions')
        .set({ refunded_at: sql`coalesce(refunded_at, now())` })
        .where(
          'id',
          '=',
          trx
            .selectFrom('promo_redemptions')
            .select('id')
            .where('subscription_id', '=', subscriptionId)
            .orderBy('redeemed_at', 'desc')
            .orderBy('id', 'desc')
            .limit(1),
        )
        .execute();
    });
  }

  /** Apple may report the typed custom code: look it up among our tier codes (hash only, never stored). */
  private async tierOfAppleCode(p: PromoMatchPayload): Promise<{ term: Term; pct: number } | null> {
    if (p.store !== 'app_store' || !p.offerCode) return null;
    const code = p.offerCode.trim();
    const hashes = [...new Set([code, code.toUpperCase()])].map((c) => sha256(c));
    const row = await this.db
      .selectFrom('promo_store_codes')
      .select(['term', 'pct'])
      .where('code_hash', 'in', hashes)
      .executeTakeFirst();
    return row ? { term: row.term as Term, pct: row.pct } : null;
  }

  /**
   * Discounted purchases without a reservation point to a leaked Apple tier code (or a modified client on
   * Android). One warning per tier, platform and UTC day once `promo.leak_alert_count` is reached.
   */
  private async leakAlert(term: Term, pct: number, platform: Platform): Promise<void> {
    const threshold = Number(await this.settings.get('promo.leak_alert_count', 10));
    const now = new Date();
    const day = now.toISOString().slice(0, 10);
    const { n } = await this.db
      .selectFrom('promo_redemptions')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('match', '=', 'unattributed')
      .where('term', '=', term)
      .where('tier_pct', '=', pct)
      .where('platform', '=', platform)
      .where('redeemed_at', '>=', new Date(`${day}T00:00:00Z`))
      .executeTakeFirstOrThrow();
    const count = Number(n);
    if (count < threshold) return;
    const fresh = await this.valkey.set(
      `promo:leak:${term}:${pct}:${platform}:${day}`,
      '1',
      'EX',
      LEAK_TTL_SECONDS,
      'NX',
    );
    if (fresh) this.logger.warn({ term, pct, platform, count }, 'promo leak alert');
  }
}
