import { stickerSentOut } from '../vehicles/sticker-out';
import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ADDON_PRICES_CENTS, DECAL_DESIGN } from '@parkshield/shared';
import { sql, type Transaction } from 'kysely';
import { EntitlementService } from '../billing/entitlements.service';
import type { Env } from '../config/env';
import type { Db } from '../core/core.module';
import type { DB as Database } from '../db/types.generated';
import type { FieldCrypto } from '../core/crypto';
import { requireEmail } from '../core/email';
import { SettingsService } from '../core/settings.service';
import { CRYPTO, DB, ENV } from '../core/tokens';
import { layoutDecal } from '../decal/layout';
import { renderPrintPdf } from '../decal/pdf';
import { MailService } from '../mail/mail.service';
import {
  PAYMENTS,
  PRINT,
  type Payments,
  type PrintPartner,
  type ShippingAddress,
} from '../providers/ports';
import {
  auditCodeReplaced,
  CodeRulesService,
  lockCodes,
  recordIssuance,
} from '../vehicles/code-rules';
import { TagsService } from '../vehicles/tags.service';
import { TokensService } from '../vehicles/tokens.service';
import { VehiclesService } from '../vehicles/vehicles.service';
import { vehicleLabelOk } from '../vehicles/vehicle-label';
import { ProfileService } from '../profile/profile.service';
import { returnUrls } from '../billing/app-return';
import { ChangeOverService, OLD_CODE_GRACE_DAYS_DEFAULT } from '../vehicles/change-over.service';
import { queueWelcomeLetterCheck } from '../letters/trigger';

export const PRINT_TOPIC = 'print.submit';

/** US-11: printed decals (welcome print, paid prints), print jobs and shipment tracking. */
@Injectable()
export class OrdersService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(CRYPTO) private readonly crypto: FieldCrypto,
    @Inject(EntitlementService) private readonly entitlements: EntitlementService,
    @Inject(VehiclesService) private readonly vehicles: VehiclesService,
    @Inject(TokensService) private readonly tokens: TokensService,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(PRINT) private readonly printer: PrintPartner,
    @Inject(PAYMENTS) private readonly payments: Payments,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(ProfileService) private readonly profiles: ProfileService,
    @Inject(TagsService) private readonly tags: TagsService,
    @Inject(CodeRulesService) private readonly rules: CodeRulesService,
    @Inject(ChangeOverService) private readonly changeOver: ChangeOverService,
  ) {}

  /**
   * The free welcome print (owner decision 2026-11-21): one printed and shipped decal is included in
   * the first year's subscription, once per account (`users.free_welcome_print_used`).
   */
  async includedAvailable(userId: string): Promise<boolean> {
    if (!(await this.entitlements.current(userId)) || (await this.inTrial(userId))) return false;
    const u = await this.db
      .selectFrom('users')
      .select('free_welcome_print_used')
      .where('id', '=', userId)
      .executeTakeFirst();
    return u ? !u.free_welcome_print_used : false;
  }

  /** The live contract is in the store's free trial: the store has not charged yet. */
  async inTrial(userId: string): Promise<boolean> {
    const row = await this.db
      .selectFrom('subscriptions')
      .select('id')
      .where('user_id', '=', userId)
      .where('status', 'in', ['active', 'past_due'])
      .where('trial_ends_at', 'is not', null)
      .where('first_paid_at', 'is', null)
      .executeTakeFirst();
    return Boolean(row);
  }

  /** No sticker, free or paid, before the first payment (owner decision 2027-01-01). */
  private async refuseInTrial(userId: string): Promise<void> {
    if (await this.inTrial(userId)) throw new ConflictException({ error: 'trial_active' });
  }

  /** Free replacements granted by ops (AD-08: code revoked on the owner's behalf). */
  async freeReplacements(userId: string): Promise<number> {
    const u = await this.db
      .selectFrom('users')
      .select('free_replacements')
      .where('id', '=', userId)
      .executeTakeFirst();
    return u?.free_replacements ?? 0;
  }

  /** Price of a printed and shipped decal after the welcome print (setting, default 3 €). */
  async printPrice(): Promise<number> {
    return Number(
      await this.settings.get('prices.print_shipped_cents', ADDON_PRICES_CENTS.printShipped),
    );
  }

  /**
   * The print options screen: self-printing is always free; printing and shipping is free once (the
   * welcome print or an ops-granted replacement), then it costs `prices.print_shipped_cents`.
   */
  /** Printed stickers come from our generic NFC stock (owner, 2026-11-27) instead of on demand. */
  async fromStock(): Promise<boolean> {
    return (await this.settings.get('fulfillment.mode', 'on_demand')) === 'from_stock';
  }

  async printOptions(userId: string, vehicleId: string) {
    // Only for the owner's own vehicle (404 otherwise, like every other vehicle route).
    const vehicle = await this.vehicles.get(userId, vehicleId);
    const [welcome, granted, price, address, trial] = await Promise.all([
      this.includedAvailable(userId),
      this.freeReplacements(userId),
      this.printPrice(),
      this.profiles.postalAddress(userId),
      this.inTrial(userId),
    ]);
    const free = welcome || granted > 0;
    const stock = await this.fromStock();
    // One code from stock (2026-12-21): the vehicle's code is a sticker on our shelf, so the sticker
    // we ship carries the same code (plus the chip). Not once that sticker went out: a further one
    // is another sticker with a new code (change-over).
    const decal = vehicle.decal;
    const own =
      stock && decal !== null && decal.changeOver === null
        ? await this.db
            .selectFrom('qr_tokens as t')
            .innerJoin('token_batches as b', 'b.id', 't.batch_id')
            .select(['t.serial_no', stickerSentOut('t.id').as('out')])
            .where('t.id', '=', decal.tokenId)
            .where('b.kind', '=', 'inhouse_nfc')
            .executeTakeFirst()
        : undefined;
    const sameCode = Boolean(own && own.serial_no !== null && !own.out);
    return {
      selfPrint: { priceCents: 0 },
      // `stock`: the generic QR + NFC sticker from our stock (2026-11-27), no name or design printed.
      shipped: {
        priceCents: free ? 0 : price,
        free,
        welcomePrint: welcome,
        stock,
        sameCode,
        trial,
      },
      // B1: what will be printed (the confirmation step shows it before the order is placed).
      personalization: {
        label: vehicle.nickname,
        labelValid: stock || vehicleLabelOk(vehicle.nickname),
        // One design for every decal (2026-11-29); kept in the answer for older app builds.
        template: vehicle.decal ? DECAL_DESIGN.template : null,
        cta: vehicle.decal ? DECAL_DESIGN.cta : null,
      },
      // A7: the postal address from the sign-up profile (Apple/Google give us none).
      addressPrefill: address
        ? {
            name: address.name,
            line1: address.line1,
            ...(address.line2 ? { line2: address.line2 } : {}),
            postalCode: address.postalCode,
            city: address.city,
            country: 'DE' as const,
          }
        : null,
    };
  }

  /**
   * What is printed, frozen at confirmation (B1): the vehicle label, and the one design every decal
   * has since 2026-11-29 (the token's stored design is no longer a choice).
   */
  private snapshot(label: string): { template: string; cta: string; label: string } {
    return { template: DECAL_DESIGN.template, cta: DECAL_DESIGN.cta, label: label.trim() };
  }

  /**
   * B4/B6: a withdrawal or a store refund (`cancelFreeAfterRefund`) BEFORE personalisation cancels the fulfillment order, so
   * nothing is shipped. Confirmed (personalised) orders stay; old orders without `personalized_at`
   * that were not printed yet are cancelled. Returns the number of cancelled orders.
   */
  async cancelUnpersonalized(userId: string): Promise<number> {
    const r = await this.db
      .updateTable('decal_orders')
      .set({ status: 'canceled', canceled_at: sql`now()` })
      .where('user_id', '=', userId)
      .where('personalized_at', 'is', null)
      .where('status', 'in', ['pending_payment', 'paid'])
      .executeTakeFirst();
    return Number(r.numUpdatedRows);
  }

  /**
   * The store refunded the contract (owner decision 2027-01-01): a free sticker that is still `paid`
   * (not packed, not at the printer) is cancelled, and the customer gets the free order back for a later
   * payment. Not a sticker the customer paid for, and not while another contract is live. The packer locks
   * the order row, so an order is either packed or cancelled, never both. A withdrawal is different
   * (`cancelUnpersonalized`): there the sticker's value is kept, so it is still sent.
   */
  async cancelFreeAfterRefund(userId: string): Promise<number> {
    await this.cancelUnpersonalized(userId);
    return this.db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`.execute(trx);
      const canceled = await trx
        .updateTable('decal_orders')
        .set({ status: 'canceled', canceled_at: sql`now()` })
        .where('user_id', '=', userId)
        .where('status', '=', 'paid')
        .where('total_gross_cents', '=', 0)
        .where((eb) => eb.or([eb('included_in_plan', '=', true), eb('is_replacement', '=', true)]))
        .where((eb) =>
          eb.not(
            eb.exists(
              eb
                .selectFrom('subscriptions as s')
                .select('s.id')
                .where('s.user_id', '=', userId)
                .where('s.status', 'in', ['active', 'past_due']),
            ),
          ),
        )
        .returning('included_in_plan')
        .execute();
      const welcome = canceled.some((o) => o.included_in_plan);
      const granted = canceled.filter((o) => !o.included_in_plan).length;
      if (canceled.length)
        await trx
          .updateTable('users')
          .set({
            ...(welcome ? { free_welcome_print_used: false } : {}),
            free_replacements: sql`free_replacements + ${granted}`,
          })
          .where('id', '=', userId)
          .execute();
      return canceled.length;
    });
  }

  /** Whether a sticker was personalised for this customer before `at` (B4 sticker deduction). */
  async personalizedBefore(userId: string, at: Date): Promise<boolean> {
    const row = await this.db
      .selectFrom('decal_orders')
      .select('id')
      .where('user_id', '=', userId)
      .where('personalized_at', 'is not', null)
      .where('personalized_at', '<=', at)
      .where('status', '<>', 'pending_payment')
      .where('status', '<>', 'canceled')
      .executeTakeFirst();
    return Boolean(row);
  }

  /**
   * „Drucken und zusenden lassen“: free once (the welcome print, or a replacement ops granted), after
   * that a one-time Stripe payment (3 € incl. VAT by default) and printed once the payment arrives.
   * Returns `{ id, url }` for a free order (url = where to go next) or the checkout `{ url }`.
   */
  async orderPrint(
    userId: string,
    vehicleId: string,
    address: ShippingAddress,
    locale: 'de' | 'en',
    appReturn?: string,
  ): Promise<{ id?: string; url: string; free: boolean }> {
    await this.entitlements.require(userId);
    await this.refuseInTrial(userId);
    const { token, vehicle } = await this.vehicles.currentToken(userId, vehicleId);
    // B1: the vehicle label is printed on the sticker; it must be valid before anything is ordered.
    // The generic stock sticker prints no vehicle name: only an on-demand print checks it.
    if (!(await this.fromStock()) && !vehicleLabelOk(vehicle.nickname))
      throw new UnprocessableEntityException({ error: 'label_invalid' });
    const design = this.snapshot(vehicle.nickname);
    const page = `${this.env.WEB_BASE_URL}/konto/fahrzeuge/${vehicleId}`;
    // Website: back to the vehicle page; native app: through the bounce page into the app.
    const back = returnUrls(this.env, 'order', appReturn, {
      success: `${page}?order=paid`,
      cancel: `${page}?order=canceled`,
    });

    const freeId = await this.db.transaction().execute(async (trx) => {
      await sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`.execute(trx);
      // The welcome print first (once per account), then a replacement ops granted (AD-08).
      const welcome = await trx
        .updateTable('users')
        .set({ free_welcome_print_used: true })
        .where('id', '=', userId)
        .where('free_welcome_print_used', '=', false)
        .executeTakeFirst();
      let kind: 'welcome' | 'granted' | null = Number(welcome.numUpdatedRows) ? 'welcome' : null;
      if (!kind) {
        const granted = await trx
          .updateTable('users')
          .set({ free_replacements: sql`free_replacements - 1` })
          .where('id', '=', userId)
          .where('free_replacements', '>', 0)
          .executeTakeFirst();
        if (Number(granted.numUpdatedRows)) kind = 'granted';
      }
      if (!kind) return null;
      const o = await trx
        .insertInto('decal_orders')
        .values({
          user_id: userId,
          status: 'paid',
          shipping_address_enc: this.crypto.encrypt(JSON.stringify(address)),
          key_version: this.crypto.keyVersion,
          total_gross_cents: 0,
          included_in_plan: kind === 'welcome',
          is_replacement: kind === 'granted',
          // Confirmed in the personalisation step: frozen now, only then it enters the print queue.
          personalized_at: sql`now()`,
          design_snapshot: JSON.stringify(design),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('decal_order_items')
        .values({
          order_id: o.id,
          qr_token_id: token.id,
          product: 'uv_vinyl_sticker',
          unit_gross_cents: 0,
        })
        .execute();
      // Sent to the printer by the worker, so a printer outage never blocks or loses the order.
      await trx
        .insertInto('outbox_events')
        .values({ topic: PRINT_TOPIC, payload: JSON.stringify({ orderId: o.id }) })
        .execute();
      // The welcome letter comes with the first sticker order (owner decision 2026-12-18).
      await queueWelcomeLetterCheck(trx, userId);
      return o.id;
    });
    if (freeId) {
      const user = await this.db
        .selectFrom('users')
        .select(['email', 'preferred_lang'])
        .where('id', '=', userId)
        .executeTakeFirstOrThrow();
      await this.mail.send({
        to: user.email,
        template: 'order_received',
        locale: user.preferred_lang,
        values: { nickname: vehicle.nickname },
        actionUrl: page,
      });
      return { id: freeId, url: back.success, free: true };
    }

    // A3: the 3 € print is always a Stripe payment (physical goods never use in-app purchase), also
    // for App Store / Google Play subscribers: their Stripe customer is created now, linked to the user.
    const customerId = await this.stripeCustomer(userId);
    const amount = await this.printPrice();
    const order = await this.db.transaction().execute(async (trx) => {
      const o = await trx
        .insertInto('decal_orders')
        .values({
          user_id: userId,
          status: 'pending_payment',
          shipping_address_enc: this.crypto.encrypt(JSON.stringify(address)),
          key_version: this.crypto.keyVersion,
          total_gross_cents: amount,
          is_replacement: true,
          paid_print: true,
          // B5: personalised at order time (confirmed before payment); printed once paid.
          personalized_at: sql`now()`,
          design_snapshot: JSON.stringify(design),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('decal_order_items')
        .values({
          order_id: o.id,
          qr_token_id: token.id,
          product: 'uv_vinyl_sticker',
          unit_gross_cents: amount,
        })
        .execute();
      return o;
    });
    // B5: the printed sticker is made to the customer's specification (design and vehicle label), so
    // there is no right of withdrawal for it (§ 312g Abs. 2 Nr. 1 BGB); the notice is shown before the
    // payment. TODO [LEGAL REVIEW]
    const checkout = await this.payments.createPaymentCheckout({
      customerId,
      amountCents: amount,
      description:
        locale === 'en'
          ? 'ParkShield decal, printed and shipped'
          : 'ParkShield-Aufkleber, Druck und Versand',
      locale,
      successUrl: back.success,
      cancelUrl: back.cancel,
      metadata: { orderId: order.id, userId },
    });
    return { id: order.id, url: checkout.url, free: false };
  }

  /** The user's Stripe customer, created on first use (also for App Store / Google Play subscribers). */
  private async stripeCustomer(userId: string): Promise<string> {
    const user = await this.db
      .selectFrom('users')
      .select(['stripe_customer_id', 'email', 'preferred_lang'])
      .where('id', '=', userId)
      .executeTakeFirstOrThrow();
    if (user.stripe_customer_id) return user.stripe_customer_id;
    const customerId = await this.payments.ensureCustomer({
      email: requireEmail(user.email),
      userId,
      locale: user.preferred_lang,
    });
    await this.db
      .updateTable('users')
      .set({ stripe_customer_id: customerId })
      .where('id', '=', userId)
      .where('stripe_customer_id', 'is', null)
      .execute();
    return customerId;
  }

  /**
   * „Neuer Code + gedruckter Aufkleber (3 €)“ (owner decision 2026-11-24): always a Stripe one-time
   * payment (a physical product, never in-app purchase). The eligibility is checked here, before the
   * payment page opens (409 `code_cooldown` + `nextEligibleAt`); once paid, the webhook issues the
   * new code in any case (`markPaid`). The design and label are frozen now (B1, § 312g Abs. 2 Nr. 1).
   */
  async orderNewCode(
    userId: string,
    vehicleId: string,
    address: ShippingAddress,
    locale: 'de' | 'en',
    appReturn?: string,
  ): Promise<{ id: string; url: string; priceCents: number }> {
    await this.entitlements.require(userId);
    await this.refuseInTrial(userId);
    const vehicle = await this.vehicles.get(userId, vehicleId);
    // The generic stock sticker prints no vehicle name: only an on-demand print checks it.
    if (!(await this.fromStock()) && !vehicleLabelOk(vehicle.nickname))
      throw new UnprocessableEntityException({ error: 'label_invalid' });
    const e = await this.rules.eligibility(this.db, userId, vehicleId);
    if (!e.paidAvailable)
      throw new ConflictException(
        e.reason === 'cooldown'
          ? {
              error: 'code_cooldown',
              nextEligibleAt: e.nextEligibleAt,
              cooldownDays: e.cooldownDays,
            }
          : { error: e.reason ?? 'not_available' },
      );
    // The newest code (active, or the one „Sperren“ stopped) the order refers to. Stock codes are
    // created long before they are packed, so „newest“ means newest assigned.
    const last = await this.db
      .selectFrom('qr_tokens')
      .select(['id'])
      .where('vehicle_id', '=', vehicleId)
      .orderBy(sql`coalesce(assigned_at, created_at)`, 'desc')
      .executeTakeFirst();
    if (!last) throw new NotFoundException({ error: 'no_code' });
    const design = this.snapshot(vehicle.nickname);
    const back = returnUrls(this.env, 'order', appReturn, {
      success: `${this.env.WEB_BASE_URL}/app?order=paid`,
      cancel: `${this.env.WEB_BASE_URL}/app?order=canceled`,
    });
    const customerId = await this.stripeCustomer(userId);
    const amount = e.priceCents;
    const order = await this.db.transaction().execute(async (trx) => {
      const o = await trx
        .insertInto('decal_orders')
        .values({
          user_id: userId,
          status: 'pending_payment',
          shipping_address_enc: this.crypto.encrypt(JSON.stringify(address)),
          key_version: this.crypto.keyVersion,
          total_gross_cents: amount,
          is_replacement: true,
          paid_print: true,
          new_code: true,
          personalized_at: sql`now()`,
          design_snapshot: JSON.stringify(design),
        })
        .returning('id')
        .executeTakeFirstOrThrow();
      // Points at the newest code until the payment arrives; markPaid swaps in the new one.
      await trx
        .insertInto('decal_order_items')
        .values({
          order_id: o.id,
          qr_token_id: last.id,
          product: 'uv_vinyl_sticker',
          unit_gross_cents: amount,
        })
        .execute();
      return o;
    });
    // TODO [LEGAL REVIEW] withdrawal for the bundle (new code + personalised sticker), LEGAL_REVIEW.md.
    const checkout = await this.payments.createPaymentCheckout({
      customerId,
      amountCents: amount,
      description:
        locale === 'en'
          ? 'ParkShield new code with printed decal, shipped'
          : 'ParkShield neuer Code mit gedrucktem Aufkleber, Versand',
      locale,
      successUrl: back.success,
      cancelUrl: back.cancel,
      metadata: { orderId: order.id, userId, kind: 'new_code' },
    });
    return { id: order.id, url: checkout.url, priceCents: amount };
  }

  /**
   * Payment for an order arrived: queue it for printing (idempotent). A paid new code (`new_code`)
   * also gets its code here, in the same transaction: the active code stops, a new one with the frozen
   * design is issued and becomes the order's item, recorded as `paid` (stripe_ref `order:<id>`, unique)
   * and audited. Always issued once paid: the eligibility was checked before the payment page opened.
   */
  async markPaid(orderId: string, paymentIntentId: string | null): Promise<boolean> {
    return this.db.transaction().execute(async (trx) => {
      const r = await trx
        .updateTable('decal_orders')
        .set({ status: 'paid', stripe_payment_intent: paymentIntentId })
        .where('id', '=', orderId)
        .where('status', '=', 'pending_payment')
        .returning(['user_id', 'new_code'])
        .executeTakeFirst();
      if (!r) return false;
      if (r.new_code && r.user_id) await this.issuePaidCode(trx, orderId, r.user_id);
      await trx
        .insertInto('outbox_events')
        .values({ topic: PRINT_TOPIC, payload: JSON.stringify({ orderId }) })
        .execute();
      // A paid print is a sticker order too: it may create the welcome letter (2026-12-18).
      if (r.user_id) await queueWelcomeLetterCheck(trx, r.user_id);
      return true;
    });
  }

  private async issuePaidCode(trx: Transaction<Database>, orderId: string, userId: string) {
    const item = await trx
      .selectFrom('decal_order_items as i')
      .innerJoin('qr_tokens as t', 't.id', 'i.qr_token_id')
      .select(['i.id as itemId', 't.vehicle_id as vehicleId'])
      .where('i.order_id', '=', orderId)
      .executeTakeFirstOrThrow();
    const vehicleId = item.vehicleId;
    if (!vehicleId) throw new Error(`paid new code without a vehicle: ${orderId}`);
    await lockCodes(trx, userId);
    const year = await this.rules.subscriptionYear(trx, userId);
    const active = await trx
      .selectFrom('qr_tokens')
      .select('id')
      .where('vehicle_id', '=', vehicleId)
      .where('status', '<>', 'revoked')
      .execute();
    for (const t of active)
      await this.tags.transition(trx, t.id, 'revoked', 'stripe_webhook', 'paid_new_code');
    const fresh = await this.tokens.assign(trx, vehicleId, 'stripe_webhook');
    // The new code has the one design every decal has (column defaults, 2026-11-29).
    await trx
      .updateTable('decal_order_items')
      .set({ qr_token_id: fresh.id })
      .where('id', '=', item.itemId)
      .execute();
    await recordIssuance(trx, {
      vehicleId,
      userId,
      tokenId: fresh.id,
      kind: 'paid',
      subscriptionId: year?.subscriptionId ?? null,
      subscriptionYearStart: year?.yearStart ?? null,
      stripeRef: `order:${orderId}`,
    });
    await auditCodeReplaced(
      trx,
      { id: null, kind: null },
      { vehicleId, tokenId: fresh.id, kind: 'paid', reason: `order:${orderId}` },
    );
  }

  async list(userId: string) {
    const rows = await this.db
      .selectFrom('decal_orders as o')
      .innerJoin('decal_order_items as i', 'i.order_id', 'o.id')
      .innerJoin('qr_tokens as t', 't.id', 'i.qr_token_id')
      .leftJoin('vehicles as v', 'v.id', 't.vehicle_id')
      .select([
        'o.id',
        'o.status',
        'o.included_in_plan as included',
        // „Tarif und Rechnungen“ in the app lists the 3 € purchases (2026-11-24).
        'o.total_gross_cents as totalCents',
        'o.paid_print as paidPrint',
        'o.new_code as newCode',
        'o.tracking_number as trackingNumber',
        'o.created_at as createdAt',
        'o.shipped_at as shippedAt',
        'o.delivered_at as deliveredAt',
        'i.product',
        'v.id as vehicleId',
        'v.nickname',
      ])
      .where('o.user_id', '=', userId)
      .orderBy('o.created_at', 'desc')
      .execute();
    return rows;
  }

  async get(userId: string, orderId: string) {
    const row = (await this.list(userId)).find((o) => o.id === orderId);
    if (!row) throw new NotFoundException({ error: 'order_not_found' });
    return row;
  }

  /**
   * Worker: render the CMYK print file and hand the job to the print partner (ON_DEMAND). In
   * FROM_STOCK mode nothing is printed: the order waits as `paid` until the packer scans a sticker.
   */
  async submitToPrinter(orderId: string): Promise<void> {
    if ((await this.settings.get('fulfillment.mode', 'on_demand')) === 'from_stock') return;
    const order = await this.db
      .selectFrom('decal_orders as o')
      .innerJoin('decal_order_items as i', 'i.order_id', 'o.id')
      .innerJoin('qr_tokens as t', 't.id', 'i.qr_token_id')
      .select([
        'o.id',
        'o.status',
        'o.shipping_address_enc',
        'i.product',
        'i.quantity',
        't.id as tokenId',
        't.code_enc',
        'o.design_snapshot',
      ])
      .where('o.id', '=', orderId)
      .executeTakeFirst();
    if (!order || order.status !== 'paid') return; // already submitted, cancelled, or gone
    // B1: the label frozen at confirmation; the design is the one every decal has (2026-11-29), even
    // for an order confirmed before, when owners could still pick a template.
    const snap = order.design_snapshot as { label?: string } | null;
    const spec = layoutDecal({
      code: this.tokens.decrypt(order.code_enc),
      scannerBaseUrl: this.env.SCANNER_BASE_URL,
      label: snap?.label ?? null,
      product: order.product === 'a6_dashboard_card' ? 'a6_dashboard_card' : 'uv_vinyl_sticker',
    });
    const { reference } = await this.printer.submit({
      orderId,
      product: order.product,
      quantity: order.quantity,
      pdf: await renderPrintPdf(spec, `ParkShield ${orderId}`),
      address: JSON.parse(this.crypto.decrypt(order.shipping_address_enc)) as ShippingAddress,
    });
    // Shipping state lives on the order; the tag is already assigned and stays so.
    await this.db
      .updateTable('decal_orders')
      .set({ status: 'in_production', print_partner_ref: reference })
      .where('id', '=', orderId)
      .where('status', '=', 'paid')
      .execute();
  }

  /** Shipped, e-mailed to the owner (US-11); a plain letter has no tracking number (null). */
  async markShipped(orderId: string, trackingNumber: string | null): Promise<boolean> {
    // FROM_STOCK: a `paid` order has no sticker in it until the packer scanned one (2026-11-28, found
    // in the NFC end-to-end test). Orders already sent to the printer (`in_production`) still ship.
    const shippable = (await this.fromStock())
      ? (['in_production', 'packed'] as const)
      : (['paid', 'in_production', 'packed'] as const);
    const updated = await this.db
      .updateTable('decal_orders')
      .set({ status: 'shipped', tracking_number: trackingNumber, shipped_at: sql`now()` })
      .where('id', '=', orderId)
      .where('status', 'in', shippable)
      .returning('user_id')
      .executeTakeFirst();
    if (!updated?.user_id) return false;
    // A stock sticker is on its way: the old code gets its deadline (phase 3, 2026-11-27).
    await this.changeOver.startOnShipping(orderId);
    const item = await this.db
      .selectFrom('decal_order_items as i')
      .innerJoin('qr_tokens as t', 't.id', 'i.qr_token_id')
      .innerJoin('vehicles as v', 'v.id', 't.vehicle_id')
      .select(['v.id as vehicleId', 'v.nickname'])
      .where('i.order_id', '=', orderId)
      .executeTakeFirstOrThrow();
    const user = await this.db
      .selectFrom('users')
      .select(['email', 'preferred_lang'])
      .where('id', '=', updated.user_id)
      .executeTakeFirstOrThrow();
    await this.mail.send({
      to: user.email,
      template: 'decal_shipped',
      locale: user.preferred_lang,
      values: {
        nickname: item.nickname,
        trackingNumber: trackingNumber ?? 'none', // `none` leaves the sentence out
        days: Number(
          await this.settings.get('fulfillment.old_code_grace_days', OLD_CODE_GRACE_DAYS_DEFAULT),
        ),
      },
      actionUrl: `${this.env.WEB_BASE_URL}/app`,
    });
    return true;
  }

  /** Delivery date starts the activation reminders (OW-15) and the 90-day address retention. */
  async markDelivered(orderId: string): Promise<boolean> {
    const r = await this.db
      .updateTable('decal_orders')
      .set({ status: 'delivered', delivered_at: sql`now()` })
      .where('id', '=', orderId)
      .where('status', '=', 'shipped')
      .executeTakeFirst();
    return Number(r.numUpdatedRows) > 0;
  }
}
