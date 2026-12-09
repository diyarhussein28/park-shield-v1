import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import type { Logger } from 'pino';
import type { Db } from '../core/core.module';
import { randomCrockford, sha256, type FieldCrypto } from '../core/crypto';
import { SettingsService } from '../core/settings.service';
import { CRYPTO, DB, LOGGER } from '../core/tokens';
import { APP_STORE_CODES, type AppStoreCodes, type AppleOfferType } from '../providers/ports';
import { appleBatch, needsTopUp, quarterOf, type Term } from './rules';

const DAY = 86_400_000;
// Code lifetime (`promo.apple_code_days`, default 90; Apple allows 6 months) and the rotation lead
// (`promo.apple_rotate_days`, default 14: a new batch that many days before the end) live in app_settings.
const MANUAL = 'manual:';

export interface AppleTierStatus {
  term: Term;
  pct: number;
  enabled: boolean;
  activeCodes: number;
  numberOfCodes: number;
  used: number;
  expiresAt: Date | null;
  quarterUsed: number;
  quarterQuota: number;
  unattributedToday: number;
  /** `promo.leak_alert_count`: from this many unattributed redemptions a day the ops page warns. */
  leakAlertCount: number;
}

interface TierKey {
  term: Term;
  pct: number;
}

interface TierRow extends TierKey {
  apple_offer_type: string;
  apple_offer_name: string;
  apple_offer_id: string | null;
}

/**
 * One Apple custom code per discount tier and term (store coupons, design §5/§6). The code is made, topped up
 * and rotated by a worker sweep through App Store Connect; the plain code is stored like a decal code
 * (AES-GCM `code_enc` + SHA-256 `code_hash`) and handed out only after our own coupon check passed.
 */
@Injectable()
export class AppleCodesService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CRYPTO) private readonly crypto: FieldCrypto,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(APP_STORE_CODES) private readonly asc: AppStoreCodes,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /**
   * The plain code to hand to the customer, or null when this tier has none. `db` is the caller's transaction
   * when it holds one (the coupon check): a second pool connection inside a transaction can exhaust the pool.
   */
  async currentCode(term: Term, pct: number, db: Db = this.db): Promise<string | null> {
    const now = new Date();
    const rows = await db
      .selectFrom('promo_store_codes')
      .select(['id', 'apple_code_id', 'code_enc', 'created_at'])
      .where('term', '=', term)
      .where('pct', '=', pct)
      .where('active', '=', true)
      .where('expires_at', '>', now)
      .orderBy('created_at', 'desc')
      .execute();
    // A manual sandbox code (test server) wins; it is one-time use.
    for (const r of rows.filter((x) => x.apple_code_id.startsWith(MANUAL))) {
      if ((await this.used(term, pct, r.created_at, db)) < 1)
        return this.crypto.decrypt(r.code_enc);
    }
    const auto = rows.find((x) => !x.apple_code_id.startsWith(MANUAL));
    return auto ? this.crypto.decrypt(auto.code_enc) : null;
  }

  /** Worker job: keeps one valid code per enabled tier (create, top up, rotate, retire). */
  async sweep(now: Date = new Date()): Promise<void> {
    if (!(await this.settings.get('promo.store_enabled', false)) || !this.asc.available) return;
    await this.db
      .updateTable('promo_store_codes')
      .set({ active: false })
      .where('active', '=', true)
      .where('expires_at', '<', now)
      .execute();
    const ratio = await this.settings.get('promo.apple_topup_ratio_pct', 80);
    const rotateDays = Number(await this.settings.get('promo.apple_rotate_days', 14));
    const tiers = await this.db
      .selectFrom('promo_tiers')
      .select(['term', 'pct', 'apple_offer_type', 'apple_offer_name', 'apple_offer_id'])
      .where('enabled', '=', true)
      .orderBy('term')
      .orderBy('pct')
      .execute();
    for (const t of tiers as TierRow[]) {
      try {
        await this.sweepTier(t, now, ratio, rotateDays);
      } catch (err) {
        // No code, no user data in the log (hard rule 4).
        this.logger.error(
          { term: t.term, pct: t.pct, err: String(err) },
          'promo apple sweep failed',
        );
      }
    }
  }

  private async sweepTier(t: TierRow, now: Date, ratio: number, rotateDays: number): Promise<void> {
    const active = await this.db
      .selectFrom('promo_store_codes')
      .select(['id', 'apple_code_id', 'number_of_codes', 'created_at', 'expires_at'])
      .where('term', '=', t.term)
      .where('pct', '=', t.pct)
      .where('active', '=', true)
      .orderBy('created_at', 'desc')
      .execute();
    // Manual one-time codes: retire the used ones; an unused one keeps the automation out of the way.
    let manualOpen = false;
    for (const m of active.filter((x) => x.apple_code_id.startsWith(MANUAL))) {
      if ((await this.used(t.term, t.pct, m.created_at)) >= 1) {
        await this.db
          .updateTable('promo_store_codes')
          .set({ active: false })
          .where('id', '=', m.id)
          .execute();
      } else manualOpen = true;
    }
    if (manualOpen) return;

    const auto = active.filter((x) => !x.apple_code_id.startsWith(MANUAL));
    const newest = auto[0];
    let make = !newest;
    if (newest) {
      const used = await this.used(t.term, t.pct, newest.created_at);
      make =
        needsTopUp(newest.number_of_codes, used, ratio) ||
        newest.expires_at.getTime() < now.getTime() + rotateDays * DAY;
    }
    if (make) await this.createBatch(t, now);
  }

  /** Deactivates every active code of the tier (Apple and local) and makes one new batch. */
  async replace(term: Term, pct: number, staffUserId: string): Promise<void> {
    const now = new Date();
    const tier = await this.tier(term, pct);
    const old = await this.db
      .selectFrom('promo_store_codes')
      .select(['id', 'apple_code_id'])
      .where('term', '=', term)
      .where('pct', '=', pct)
      .where('active', '=', true)
      .execute();
    for (const c of old) {
      if (!c.apple_code_id.startsWith(MANUAL)) {
        await this.asc.deactivateCustomCode(
          tier.apple_offer_type as AppleOfferType,
          c.apple_code_id,
        );
      }
      await this.db
        .updateTable('promo_store_codes')
        .set({ active: false, replaced_at: now })
        .where('id', '=', c.id)
        .execute();
    }
    await this.createBatch(tier, now);
    await this.db
      .insertInto('audit_logs')
      .values({
        actor_id: staffUserId,
        actor_kind: 'staff',
        action: 'promo.apple_code_replace',
        entity: 'promo_tiers',
        entity_id: null,
        meta: JSON.stringify({ term, pct }),
      })
      .execute();
  }

  async status(): Promise<AppleTierStatus[]> {
    const now = new Date();
    const quota = await this.settings.get('promo.apple_quota_per_quarter', 1_000_000);
    const quarter = quarterOf(now);
    const leakAlertCount = await this.settings.get('promo.leak_alert_count', 10);
    const quarterUsed = await this.quarterIssued(quarter);
    const tiers = await this.db
      .selectFrom('promo_tiers')
      .select(['term', 'pct', 'enabled'])
      .orderBy('term')
      .orderBy('pct')
      .execute();
    const startOfDay = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const out: AppleTierStatus[] = [];
    for (const t of tiers) {
      const codes = await this.db
        .selectFrom('promo_store_codes')
        .select(['number_of_codes', 'created_at', 'expires_at'])
        .where('term', '=', t.term)
        .where('pct', '=', t.pct)
        .where('active', '=', true)
        .where('expires_at', '>', now)
        .orderBy('created_at', 'desc')
        .execute();
      const newest = codes[0];
      // Both platforms (review Minor 3): Android purchases without a reservation point to a modified client.
      const unattr = await this.db
        .selectFrom('promo_redemptions')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('term', '=', t.term)
        .where('tier_pct', '=', t.pct)
        .where('match', '=', 'unattributed')
        .where('redeemed_at', '>=', startOfDay)
        .executeTakeFirstOrThrow();
      out.push({
        term: t.term as Term,
        pct: t.pct,
        enabled: t.enabled,
        activeCodes: codes.length,
        numberOfCodes: newest?.number_of_codes ?? 0,
        used: newest ? await this.used(t.term as Term, t.pct, newest.created_at) : 0,
        expiresAt: newest?.expires_at ?? null,
        quarterUsed,
        quarterQuota: quota,
        unattributedToday: Number(unattr.n),
        leakAlertCount,
      });
    }
    return out;
  }

  // --- internals ------------------------------------------------------------------------------

  private async tier(term: Term, pct: number): Promise<TierRow> {
    return (await this.db
      .selectFrom('promo_tiers')
      .select(['term', 'pct', 'apple_offer_type', 'apple_offer_name', 'apple_offer_id'])
      .where('term', '=', term)
      .where('pct', '=', pct)
      .executeTakeFirstOrThrow()) as TierRow;
  }

  /** iOS redemptions of the tier since the code was made. */
  private async used(term: Term, pct: number, since: Date, db: Db = this.db): Promise<number> {
    const r = await db
      .selectFrom('promo_redemptions')
      .select((eb) => eb.fn.countAll<string>().as('n'))
      .where('platform', '=', 'ios')
      .where('term', '=', term)
      .where('tier_pct', '=', pct)
      .where('redeemed_at', '>=', since)
      .executeTakeFirstOrThrow();
    return Number(r.n);
  }

  private async quarterIssued(quarter: string): Promise<number> {
    const r = await this.db
      .selectFrom('promo_store_codes')
      .select(sql<string>`coalesce(sum(number_of_codes), 0)`.as('n'))
      .where('quarter', '=', quarter)
      .executeTakeFirstOrThrow();
    return Number(r.n);
  }

  private async createBatch(t: TierRow, now: Date): Promise<void> {
    const quota = await this.settings.get('promo.apple_quota_per_quarter', 1_000_000);
    const wanted = await this.settings.get('promo.apple_batch_size', 1000);
    const quarter = quarterOf(now);
    const size = appleBatch(wanted, quota - (await this.quarterIssued(quarter)));
    if (size === null) {
      this.logger.warn({ term: t.term, pct: t.pct }, 'promo apple quota exhausted');
      return;
    }
    const type = t.apple_offer_type as AppleOfferType;
    let offerId = t.apple_offer_id;
    if (!offerId) {
      offerId = await this.asc.findOfferId(type, t.apple_offer_name);
      if (!offerId) {
        this.logger.error({ term: t.term, pct: t.pct }, 'promo apple offer not found');
        return;
      }
      await this.db
        .updateTable('promo_tiers')
        .set({ apple_offer_id: offerId })
        .where('term', '=', t.term)
        .where('pct', '=', t.pct)
        .execute();
    }
    const code = `PS${t.term === 'year' ? 'A' : 'L'}${t.pct}${randomCrockford(10)}`;
    const expires = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const codeDays = Number(await this.settings.get('promo.apple_code_days', 90));
    expires.setTime(expires.getTime() + codeDays * DAY);
    const { id } = await this.asc.createCustomCode({
      type,
      offerId,
      code,
      numberOfCodes: size,
      expiresOn: expires.toISOString().slice(0, 10),
    });
    await this.db
      .insertInto('promo_store_codes')
      .values({
        term: t.term,
        pct: t.pct,
        apple_code_id: id,
        code_enc: this.crypto.encrypt(code),
        code_hash: sha256(code),
        number_of_codes: size,
        quarter,
        expires_at: expires,
      })
      .execute();
    this.logger.info({ term: t.term, pct: t.pct, size }, 'promo apple code created');
  }
}
