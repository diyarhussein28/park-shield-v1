import { randomUUID } from 'node:crypto';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sql } from 'kysely';
import { isTestEnvironment, type Env } from '../config/env';
import type { Db } from '../core/core.module';
import { randomCrockford, sha256, type FieldCrypto } from '../core/crypto';
import { CRYPTO, DB, ENV } from '../core/tokens';
import type { PromoKind } from '../db/types.generated';
import { PAYMENTS, type Payments } from '../providers/ports';
import { AppleCodesService } from '../promo/apple-codes.service';
import { normalizeCode, quarterOf, STORE_CODE_RE, type Platform, type Term } from '../promo/rules';
import { StaffService, type StaffContext } from './staff.service';

export interface PromoInput {
  code: string;
  kind: PromoKind;
  /** percent (1–100), cents, or months (1–24) */
  value: number;
  appliesTo?: 'standard'[];
  priceLockMonths?: number | null;
  maxRedemptions?: number | null;
  validUntil?: Date | null;
  partnerId?: string | null;
}

export interface StorePromoInput {
  code?: string;
  tierPct: 25 | 50 | 75;
  terms: Term[];
  maxRedemptions: number;
  validFrom?: Date | null;
  validUntil?: Date | null;
  onePerCustomer?: boolean;
  newCustomersOnly?: boolean;
  partnerId?: string | null;
  campaign?: string | null;
}

export type StorePromoPatch = Partial<Omit<StorePromoInput, 'code' | 'tierPct' | 'terms'>>;

const DAY = 86_400_000;
const csvDay = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : '');
const money = (cents: number | null) =>
  cents === null ? '' : (cents / 100).toFixed(2).replace('.', ',');

/**
 * AD-13 promo codes: percent, amount or extra months, synced to Stripe Coupons (extra months move the
 * renewal instead), with max redemptions, expiry, partner attribution and the founders' price lock.
 */
@Injectable()
export class PromoService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(PAYMENTS) private readonly payments: Payments,
    @Inject(StaffService) private readonly staff: StaffService,
    @Inject(CRYPTO) private readonly crypto: FieldCrypto,
    @Inject(AppleCodesService) private readonly apple: AppleCodesService,
    @Inject(ENV) private readonly env: Pick<Env, 'NODE_ENV' | 'APP_ENV'>,
  ) {}

  async list(by: StaffContext) {
    const rows = await this.db
      .selectFrom('promo_codes as c')
      .leftJoin('partners as p', 'p.id', 'c.partner_id')
      .select((eb) => [
        'c.id',
        'c.code',
        'c.kind',
        'c.value',
        'c.applies_to as appliesTo',
        'c.price_lock_months as priceLockMonths',
        'c.max_redemptions as maxRedemptions',
        'c.valid_until as validUntil',
        'c.is_active as active',
        'c.stripe_coupon_id as stripeCouponId',
        'c.created_at as createdAt',
        'p.name as partner',
        'c.channel',
        'c.tier_pct as tierPct',
        'c.terms',
        'c.valid_from as validFrom',
        'c.campaign',
        'c.one_per_customer as onePerCustomer',
        'c.new_customers_only as newCustomersOnly',
        eb
          .selectFrom('promo_reservations as v')
          .select((e) => e.fn.countAll<string>().as('n'))
          .whereRef('v.promo_code_id', '=', 'c.id')
          .where('v.status', '=', 'reserved')
          .where('v.expires_at', '>', sql<Date>`now()`)
          .as('reserved'),
        eb
          .selectFrom('promo_redemptions as r')
          .select((e) => e.fn.countAll<string>().as('n'))
          .whereRef('r.promo_code_id', '=', 'c.id')
          .as('redemptions'),
      ])
      .orderBy('c.created_at', 'desc')
      .execute();
    // Hard rule 5: reads are audited too (no personal data in the list).
    await this.staff.auditRead(by.userId, 'promo.list', 'promo_codes', null, { rows: rows.length });
    return {
      promos: rows.map((r) => ({
        ...r,
        appliesTo: r.appliesTo as string[] | null,
        redemptions: Number(r.redemptions ?? 0),
        reserved: Number(r.reserved ?? 0),
        synced: r.channel === 'store' || r.kind === 'extra_months' || Boolean(r.stripeCouponId),
      })),
    };
  }

  async create(by: StaffContext, input: PromoInput) {
    const code = input.code.trim().toUpperCase();
    if (input.kind === 'percent_off' && (input.value < 1 || input.value > 100))
      throw new BadRequestException({ error: 'value_out_of_range' });
    if (input.kind === 'extra_months' && (input.value < 1 || input.value > 24))
      throw new BadRequestException({ error: 'value_out_of_range' });
    const exists = await this.db
      .selectFrom('promo_codes')
      .select('id')
      .where('code', '=', code)
      .executeTakeFirst();
    if (exists) throw new ConflictException({ error: 'promo_exists' });
    if (input.partnerId) {
      const p = await this.db
        .selectFrom('partners')
        .select('id')
        .where('id', '=', input.partnerId)
        .executeTakeFirst();
      if (!p) throw new NotFoundException({ error: 'partner_not_found' });
    }
    // Extra months are not a Stripe discount: the renewal moves after the first payment.
    const coupon =
      input.kind === 'extra_months'
        ? null
        : await this.payments.createCoupon({
            code,
            kind: input.kind,
            value: input.value,
            maxRedemptions: input.maxRedemptions ?? null,
            validUntil: input.validUntil ?? null,
          });
    const row = await this.db
      .insertInto('promo_codes')
      .values({
        code,
        kind: input.kind,
        value: input.value,
        stripe_coupon_id: coupon?.couponId ?? null,
        partner_id: input.partnerId ?? null,
        applies_to: input.appliesTo?.length ? input.appliesTo : null,
        price_lock_months: input.priceLockMonths ?? null,
        max_redemptions: input.maxRedemptions ?? null,
        valid_until: input.validUntil ?? null,
        created_by: by.userId,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    await this.staff.audit(by.userId, 'promo.create', 'promo_codes', row.id, {
      code,
      kind: input.kind,
      value: input.value,
      priceLockMonths: input.priceLockMonths ?? null,
    });
    return { id: row.id };
  }

  async deactivate(by: StaffContext, id: string) {
    const row = await this.db
      .updateTable('promo_codes')
      .set({
        is_active: false,
        // Store coupons only; the Stripe branch keeps its old behaviour.
        deactivated_at: sql<Date>`CASE WHEN channel = 'store' THEN now() ELSE deactivated_at END`,
      })
      .where('id', '=', id)
      .where('is_active', '=', true)
      .returning(['stripe_coupon_id', 'code', 'channel'])
      .executeTakeFirst();
    if (!row) throw new NotFoundException({ error: 'promo_not_found' });
    if (row.channel === 'store') {
      await this.db
        .updateTable('promo_reservations')
        .set({ status: 'released' })
        .where('promo_code_id', '=', id)
        .where('status', '=', 'reserved')
        .execute();
    }
    if (row.stripe_coupon_id) await this.payments.deleteCoupon(row.stripe_coupon_id);
    await this.staff.audit(by.userId, 'promo.deactivate', 'promo_codes', id, { code: row.code });
  }

  // --- store coupons ---------------------------------------------------------------------------

  async createStore(by: StaffContext, input: StorePromoInput) {
    if (input.validFrom && input.validUntil && input.validFrom >= input.validUntil)
      throw new BadRequestException({ error: 'dates_order' });
    if (input.partnerId) await this.requirePartner(input.partnerId);
    const terms = [...new Set(input.terms)];
    let code: string;
    if (input.code?.trim()) {
      code = normalizeCode(input.code);
      if (!STORE_CODE_RE.test(code)) throw new BadRequestException({ error: 'code_format' });
      if (await this.codeTaken(code)) throw new ConflictException({ error: 'promo_exists' });
    } else {
      code = randomCrockford(8);
      for (let i = 0; i < 5 && (await this.codeTaken(code)); i++) code = randomCrockford(8);
    }
    let row: { id: string };
    try {
      row = await this.db
        .insertInto('promo_codes')
        .values({
          code,
          channel: 'store',
          kind: 'percent_off',
          value: input.tierPct,
          tier_pct: input.tierPct,
          terms,
          max_redemptions: input.maxRedemptions,
          valid_from: input.validFrom ?? null,
          valid_until: input.validUntil ?? null,
          one_per_customer: input.onePerCustomer ?? true,
          new_customers_only: input.newCustomersOnly ?? false,
          partner_id: input.partnerId ?? null,
          campaign: input.campaign?.trim() || null,
          created_by: by.userId,
        })
        .returning('id')
        .executeTakeFirstOrThrow();
    } catch (err) {
      // Lost a race for the same code.
      if ((err as { code?: string }).code === '23505')
        throw new ConflictException({ error: 'promo_exists' });
      throw err;
    }
    await this.staff.audit(by.userId, 'promo.create', 'promo_codes', row.id, {
      code,
      channel: 'store',
      tierPct: input.tierPct,
      terms,
      maxRedemptions: input.maxRedemptions,
    });
    return { id: row.id, code };
  }

  async updateStore(by: StaffContext, id: string, patch: StorePromoPatch) {
    const cur = await this.db
      .selectFrom('promo_codes')
      .select(['channel', 'valid_from', 'valid_until'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (!cur) throw new NotFoundException({ error: 'promo_not_found' });
    if (cur.channel !== 'store') throw new BadRequestException({ error: 'not_store_coupon' });
    const from = patch.validFrom !== undefined ? patch.validFrom : cur.valid_from;
    const until = patch.validUntil !== undefined ? patch.validUntil : cur.valid_until;
    if (from && until && from >= until) throw new BadRequestException({ error: 'dates_order' });
    if (patch.partnerId) await this.requirePartner(patch.partnerId);
    if (patch.maxRedemptions !== undefined) {
      const used = await this.db
        .selectFrom('promo_redemptions')
        .select((eb) => eb.fn.countAll<string>().as('n'))
        .where('promo_code_id', '=', id)
        .executeTakeFirstOrThrow();
      if (patch.maxRedemptions < Number(used.n))
        throw new ConflictException({ error: 'limit_below_used' });
    }
    const set: Record<string, unknown> = {};
    const changed: Record<string, unknown> = {};
    const map: [keyof StorePromoPatch, string][] = [
      ['maxRedemptions', 'max_redemptions'],
      ['validFrom', 'valid_from'],
      ['validUntil', 'valid_until'],
      ['onePerCustomer', 'one_per_customer'],
      ['newCustomersOnly', 'new_customers_only'],
      ['partnerId', 'partner_id'],
      ['campaign', 'campaign'],
    ];
    for (const [key, column] of map) {
      if (patch[key] === undefined) continue;
      const v = key === 'campaign' ? (patch.campaign as string | null)?.trim() || null : patch[key];
      set[column] = v ?? null;
      changed[key] = v ?? null;
    }
    if (Object.keys(set).length === 0)
      throw new BadRequestException({ error: 'nothing_to_change' });
    await this.db
      .updateTable('promo_codes')
      .set({ ...set, updated_at: sql<Date>`now()` })
      .where('id', '=', id)
      .execute();
    await this.staff.audit(by.userId, 'promo.update', 'promo_codes', id, changed);
  }

  async activate(by: StaffContext, id: string) {
    const cur = await this.db
      .selectFrom('promo_codes')
      .select(['channel', 'code'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (!cur) throw new NotFoundException({ error: 'promo_not_found' });
    if (cur.channel !== 'store') throw new BadRequestException({ error: 'not_store_coupon' });
    await this.db
      .updateTable('promo_codes')
      .set({ is_active: true, deactivated_at: null, updated_at: sql<Date>`now()` })
      .where('id', '=', id)
      .execute();
    await this.staff.audit(by.userId, 'promo.activate', 'promo_codes', id, { code: cur.code });
  }

  /** Redemption, money and click figures; refunded redemptions count as `refunded`, not in the money. */
  async stats(by: StaffContext, id: string) {
    await this.requireCode(id);
    const rows = await this.db
      .selectFrom('promo_redemptions')
      .select([
        'term',
        'platform',
        'amount_cents',
        'proceeds_cents',
        'commission_cents',
        'refunded_at',
      ])
      .where('promo_code_id', '=', id)
      .execute();
    const byTerm: Record<Term, number> = { year: 0, lifetime: 0 };
    const byPlatform: Record<Platform, number> = { ios: 0, android: 0 };
    let refunded = 0;
    let revenueCents = 0;
    let proceedsCents = 0;
    let commissionCents = 0;
    for (const r of rows) {
      if (r.term === 'year' || r.term === 'lifetime') byTerm[r.term]++;
      if (r.platform === 'ios' || r.platform === 'android') byPlatform[r.platform]++;
      if (r.refunded_at) {
        refunded++;
        continue;
      }
      revenueCents += Number(r.amount_cents ?? 0);
      proceedsCents += Number(r.proceeds_cents ?? 0);
      commissionCents += Number(r.commission_cents ?? 0);
    }
    const clicks = await this.db
      .selectFrom('promo_link_clicks')
      .select([sql<string>`to_char(day, 'YYYY-MM-DD')`.as('day'), 'clicks'])
      .where('promo_code_id', '=', id)
      .orderBy('day')
      .execute();
    await this.staff.auditRead(by.userId, 'promo.read', 'promo_codes', id);
    return {
      redemptions: rows.length,
      refunded,
      revenueCents,
      proceedsCents,
      commissionCents,
      byTerm,
      byPlatform,
      clicks,
    };
  }

  /** Semicolon CSV without any user column (no id, e-mail or name). Money in euros with a decimal comma. */
  async redemptionsCsv(by: StaffContext, id: string) {
    const c = await this.requireCode(id);
    const rows = await this.db
      .selectFrom('promo_redemptions')
      .select([
        'redeemed_at',
        'term',
        'platform',
        'amount_cents',
        'currency',
        'proceeds_cents',
        'commission_cents',
        'refunded_at',
        'match',
      ])
      .where('promo_code_id', '=', id)
      .orderBy('redeemed_at')
      .orderBy('id')
      .execute();
    const lines = ['date;term;platform;amount;currency;proceeds;commission;refunded;match'];
    for (const r of rows) {
      lines.push(
        [
          csvDay(r.redeemed_at),
          r.term ?? '',
          r.platform ?? '',
          money(r.amount_cents),
          r.currency ?? '',
          money(r.proceeds_cents),
          money(r.commission_cents),
          csvDay(r.refunded_at),
          r.match,
        ].join(';'),
      );
    }
    await this.staff.audit(by.userId, 'promo.export', 'promo_codes', id, { rows: rows.length });
    return { csv: lines.join('\r\n') + '\r\n', name: `${c.code}-redemptions.csv` };
  }

  // --- discount tiers ----------------------------------------------------------------------------

  async tiers(by: StaffContext) {
    const status = await this.apple.status();
    const rows = await this.db
      .selectFrom('promo_tiers')
      .select([
        'term',
        'pct',
        'apple_offer_name',
        'price_cents',
        'renewal_cents',
        'play_offer_id',
        'play_option_tag',
        'play_product_id',
      ])
      .execute();
    await this.staff.auditRead(by.userId, 'promo.read', 'promo_tiers', null);
    return status.map((s) => {
      const t = rows.find((r) => r.term === s.term && r.pct === s.pct);
      return {
        ...s,
        appleOfferName: t?.apple_offer_name ?? null,
        priceCents: t?.price_cents ?? null,
        renewalCents: t?.renewal_cents ?? null,
        playOfferId: t?.play_offer_id ?? null,
        playOptionTag: t?.play_option_tag ?? null,
        playProductId: t?.play_product_id ?? null,
      };
    });
  }

  async setTier(by: StaffContext, term: Term, pct: number, enabled: boolean) {
    const r = await this.db
      .updateTable('promo_tiers')
      .set({ enabled, updated_by: by.userId, updated_at: sql<Date>`now()` })
      .where('term', '=', term)
      .where('pct', '=', pct)
      .returning('term')
      .executeTakeFirst();
    if (!r) throw new NotFoundException({ error: 'tier_not_found' });
    await this.staff.audit(by.userId, 'promo.tier', 'promo_tiers', null, { term, pct, enabled });
  }

  /** Audits itself (`promo.apple_code_replace`). */
  async replaceAppleCode(by: StaffContext, term: Term, pct: number) {
    await this.requireTier(term, pct);
    await this.apple.replace(term, pct, by.userId);
  }

  /** Test environments only: an Apple sandbox code made by hand in App Store Connect, one-time use. */
  async addManualAppleCode(by: StaffContext, term: Term, pct: number, rawCode: string) {
    if (!isTestEnvironment(this.env)) throw new NotFoundException();
    const code = normalizeCode(rawCode);
    if (!/^[A-Z0-9]{3,64}$/.test(code)) throw new BadRequestException({ error: 'code_format' });
    await this.requireTier(term, pct);
    const now = new Date();
    try {
      await this.db
        .insertInto('promo_store_codes')
        .values({
          term,
          pct,
          apple_code_id: `manual:${randomUUID()}`,
          code_enc: this.crypto.encrypt(code),
          code_hash: sha256(code),
          number_of_codes: 1,
          quarter: quarterOf(now),
          expires_at: new Date(now.getTime() + 30 * DAY),
        })
        .execute();
    } catch (err) {
      if ((err as { code?: string }).code === '23505')
        throw new ConflictException({ error: 'code_exists' });
      throw err;
    }
    // Never the code itself (it is a secret that unlocks a discount).
    await this.staff.audit(by.userId, 'promo.apple_code_manual', 'promo_tiers', null, {
      term,
      pct,
    });
  }

  // --- helpers --------------------------------------------------------------------------------------

  private async codeTaken(code: string) {
    return Boolean(
      await this.db
        .selectFrom('promo_codes')
        .select('id')
        .where('code', '=', code)
        .executeTakeFirst(),
    );
  }

  private async requirePartner(id: string) {
    const p = await this.db
      .selectFrom('partners')
      .select('id')
      .where('id', '=', id)
      .executeTakeFirst();
    if (!p) throw new NotFoundException({ error: 'partner_not_found' });
  }

  private async requireCode(id: string) {
    const c = await this.db
      .selectFrom('promo_codes')
      .select(['id', 'code'])
      .where('id', '=', id)
      .executeTakeFirst();
    if (!c) throw new NotFoundException({ error: 'promo_not_found' });
    return c;
  }

  private async requireTier(term: Term, pct: number) {
    const t = await this.db
      .selectFrom('promo_tiers')
      .select('term')
      .where('term', '=', term)
      .where('pct', '=', pct)
      .executeTakeFirst();
    if (!t) throw new NotFoundException({ error: 'tier_not_found' });
  }
}
