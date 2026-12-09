import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sql } from 'kysely';
import type { Db } from '../core/core.module';
import { RateLimitService } from '../core/rate-limit.service';
import { SettingsService } from '../core/settings.service';
import { DB } from '../core/tokens';
import { BillingService } from '../billing/billing.service';
import { AppleCodesService } from './apple-codes.service';
import {
  STORE_CODE_RE,
  evaluateCoupon,
  normalizeCode,
  type CouponState,
  type Platform,
  type PromoError,
  type Term,
} from './rules';

export type CouponOffer = {
  term: Term;
  priceCents: number;
  renewalCents: number | null;
} & (
  | {
      platform: 'android';
      android: { kind: 'option'; tag: string } | { kind: 'product'; productId: string };
    }
  | { platform: 'ios'; ios: { appleCode: string } }
);

export interface CheckResult {
  code: string;
  pct: number;
  reservedUntil: string;
  offers: CouponOffer[];
}

/**
 * The customer's coupon check (store coupons, design §6/§10). The coupon row is locked for the whole check so
 * two customers cannot take the last slot; a pass leaves one reservation per offered term for
 * `promo.reservation_minutes`.
 */
@Injectable()
export class PromoCheckService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(AppleCodesService) private readonly apple: AppleCodesService,
  ) {}

  async check(userId: string, rawCode: string, platform: Platform): Promise<CheckResult> {
    await this.limits.enforce('promo.check_user', userId);
    if (await this.billing.liveSubscription(userId)) fail('already_subscribed');
    const code = normalizeCode(rawCode);
    if (!STORE_CODE_RE.test(code)) fail('promo_invalid');
    const storeEnabled = Boolean(await this.settings.get('promo.store_enabled', false));
    const minutes = Number(await this.settings.get('promo.reservation_minutes', 30));

    // Every query of the check runs on the transaction's own connection (review C1): a second pool
    // connection requested while the coupon row is locked can exhaust the pool under a burst and freeze
    // the whole API. A short lock_timeout keeps a stuck lock from holding connections for long.
    return this.db
      .transaction()
      .execute(async (trx) => {
        await sql`SET LOCAL lock_timeout = '5s'`.execute(trx);
        const promo = await trx
          .selectFrom('promo_codes')
          .selectAll()
          .where('code', '=', code)
          .forUpdate()
          .executeTakeFirst();
        if (!promo || promo.channel !== 'store' || promo.tier_pct === null) fail('promo_invalid');

        const redemptions = await trx
          .selectFrom('promo_redemptions')
          .select(['user_id'])
          .where('promo_code_id', '=', promo.id)
          .execute();
        const others = await trx
          .selectFrom('promo_reservations')
          .select(sql<number>`count(DISTINCT user_id)::int`.as('n'))
          .where('promo_code_id', '=', promo.id)
          .where('status', '=', 'reserved')
          .where('expires_at', '>', sql<Date>`now()`)
          .where('user_id', '<>', userId)
          .executeTakeFirstOrThrow();
        const paid = await trx
          .selectFrom('subscriptions')
          .select('id')
          .where('user_id', '=', userId)
          .where('provider', 'in', ['stripe', 'app_store', 'play_store'])
          .where('status', '<>', 'incomplete')
          .limit(1)
          .executeTakeFirst();

        const tiers = await trx
          .selectFrom('promo_tiers')
          .selectAll()
          .where('pct', '=', promo.tier_pct)
          .where('enabled', '=', true)
          .execute();
        const wanted = (promo.terms ?? []) as Term[];
        const offers: CouponOffer[] = [];
        for (const term of wanted) {
          const tier = tiers.find((t) => t.term === term);
          if (!tier) continue;
          const base = { term, priceCents: tier.price_cents, renewalCents: tier.renewal_cents };
          if (platform === 'ios') {
            const appleCode = await this.apple.currentCode(term, tier.pct, trx);
            if (appleCode) offers.push({ ...base, platform, ios: { appleCode } });
          } else if (term === 'year' && tier.play_option_tag) {
            offers.push({
              ...base,
              platform,
              android: { kind: 'option', tag: tier.play_option_tag },
            });
          } else if (term === 'lifetime' && tier.play_product_id) {
            offers.push({
              ...base,
              platform,
              android: { kind: 'product', productId: tier.play_product_id },
            });
          }
        }

        const state: CouponState = {
          channel: 'store',
          active: promo.is_active && promo.deactivated_at === null,
          validFrom: promo.valid_from,
          validUntil: promo.valid_until,
          maxRedemptions: promo.max_redemptions ?? 0,
          taken: redemptions.length + others.n,
          terms: wanted,
          newCustomersOnly: promo.new_customers_only,
          onePerCustomer: promo.one_per_customer,
        };
        const verdict = evaluateCoupon(
          state,
          {
            hasPaidPlan: Boolean(paid),
            redeemedThis: redemptions.some((r) => r.user_id === userId),
          },
          offers.map((o) => o.term),
          storeEnabled,
          new Date(),
        );
        if (!verdict.ok) fail(verdict.error);

        // One coupon at a time: drop the customer's reservations of other coupons and of terms not offered now.
        await trx
          .updateTable('promo_reservations')
          .set({ status: 'released' })
          .where('user_id', '=', userId)
          .where('status', '=', 'reserved')
          .where((eb) =>
            eb.or([
              eb('promo_code_id', '<>', promo.id),
              eb(
                'term',
                'not in',
                offers.map((o) => o.term),
              ),
            ]),
          )
          .execute();
        const row = await trx
          .insertInto('promo_reservations')
          .values(
            offers.map((o) => ({
              promo_code_id: promo.id,
              user_id: userId,
              term: o.term,
              platform,
              expires_at: sql<Date>`now() + make_interval(mins => ${minutes})`,
            })),
          )
          .onConflict((oc) =>
            oc
              .columns(['promo_code_id', 'user_id', 'term'])
              .where('status', '=', 'reserved')
              .doUpdateSet({
                platform,
                expires_at: sql<Date>`now() + make_interval(mins => ${minutes})`,
              }),
          )
          .returning('expires_at')
          .execute();
        return {
          code: promo.code,
          pct: promo.tier_pct,
          reservedUntil: row[0]!.expires_at.toISOString(),
          offers,
        };
      })
      .catch((err: unknown) => {
        // 55P03 lock_not_available: too many checks of one coupon at once; the app shows a retry text.
        if ((err as { code?: string })?.code === '55P03') {
          throw new ServiceUnavailableException({ error: 'promo_busy' });
        }
        throw err;
      });
  }

  /** Idempotent: the customer's live reservations of this coupon become `released`. */
  async release(userId: string, rawCode: string): Promise<{ ok: true }> {
    await this.db
      .updateTable('promo_reservations')
      .set({ status: 'released' })
      .where('user_id', '=', userId)
      .where('status', '=', 'reserved')
      .where(
        'promo_code_id',
        'in',
        this.db.selectFrom('promo_codes').select('id').where('code', '=', normalizeCode(rawCode)),
      )
      .execute();
    return { ok: true };
  }

  /** Campaign page data. Counts one anonymous click per call; no reservation, no user data. */
  async publicLookup(rawCode: string): Promise<{ code: string; pct: number; terms: Term[] }> {
    const code = normalizeCode(rawCode);
    if (!STORE_CODE_RE.test(code)) fail('promo_invalid', true);
    const storeEnabled = Boolean(await this.settings.get('promo.store_enabled', false));
    const p = await this.db
      .selectFrom('promo_codes')
      .select(['id', 'code', 'tier_pct', 'terms'])
      .where('code', '=', code)
      .where('channel', '=', 'store')
      .where('is_active', '=', true)
      .where('deactivated_at', 'is', null)
      .where((eb) =>
        eb.or([eb('valid_from', 'is', null), eb('valid_from', '<=', sql<Date>`now()`)]),
      )
      .where((eb) =>
        eb.or([eb('valid_until', 'is', null), eb('valid_until', '>', sql<Date>`now()`)]),
      )
      .executeTakeFirst();
    if (!p || !storeEnabled || p.tier_pct === null) fail('promo_invalid', true);
    await this.db
      .insertInto('promo_link_clicks')
      .values({ promo_code_id: p.id, day: sql<Date>`(now() AT TIME ZONE 'UTC')::date`, clicks: 1 })
      .onConflict((oc) =>
        oc
          .columns(['promo_code_id', 'day'])
          .doUpdateSet({ clicks: sql<number>`promo_link_clicks.clicks + 1` }),
      )
      .execute();
    return { code: p.code, pct: p.tier_pct, terms: (p.terms ?? []) as Term[] };
  }
}

function fail(error: PromoError | 'already_subscribed', notFound = false): never {
  if (notFound) throw new NotFoundException({ error });
  throw new ConflictException({ error });
}
