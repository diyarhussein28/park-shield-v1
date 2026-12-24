import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { z } from 'zod';
import { RefundsService } from '../billing/refunds.service';
import { STOCK_STICKER_FORMATS } from '../decal/stock-sticker';
import { ZodPipe } from '../core/zod.pipe';
import { Address } from '../orders/orders.controller';
import { RequirePermission, StaffOnly } from './access';
import { AuditStreamService, AuditViewService } from './audit.service';
import { CustomersService } from './customers.service';
import {
  FulfilmentService,
  MAX_BATCH,
  MAX_INHOUSE_BATCH,
  ORDER_FILTERS,
  type OrderFilter,
} from './fulfilment.service';
import { LEGAL_FILTERS, LegalRequestsService, type LegalFilter } from './legal-requests.service';
import { PromoService } from './promo.service';
import { ProviderHealthService } from './provider-health.service';
import { SettingsAdminService } from './settings-admin.service';
import { StickersService } from './stickers.service';
import { CurrentStaff } from './staff.guard';
import type { StaffContext } from './staff.service';

function requireAny(me: StaffContext, ...perms: string[]) {
  if (!perms.some((p) => me.permissions.has(p)))
    throw new ForbiddenException({ error: 'permission_missing', missing: [perms[0]] });
}

const pdf = (reply: FastifyReply, file: Buffer, name: string) =>
  reply
    .header('content-type', 'application/pdf')
    .header('content-disposition', `attachment; filename="${name}"`)
    .header('cache-control', 'no-store')
    .send(file);

/** Optional: a plain letter has no tracking number (an empty field counts as none). */
const Tracking = z.object({
  trackingNumber: z
    .string()
    .trim()
    .max(64)
    .refine((v) => v === '' || v.length >= 6)
    .nullish()
    .transform((v) => v || null),
});
const Scan = z.object({ scanned: z.string().trim().min(10).max(200) });
const Note = z.object({ note: z.string().trim().min(3).max(200) });
const Reprint = z.object({
  reason: z.string().trim().min(3).max(200),
  address: Address.optional(),
});

/** US-39: the order pipeline (fulfilment). */
@Controller('ops/v1/orders')
export class OpsOrdersController {
  constructor(@Inject(FulfilmentService) private readonly f: FulfilmentService) {}

  @Get()
  @RequirePermission('orders.manage')
  list(@CurrentStaff() me: StaffContext, @Query('filter') filter = 'open') {
    const ok = (ORDER_FILTERS as readonly string[]).includes(filter);
    return this.f.listOrders(me, ok ? (filter as OrderFilter) : 'open');
  }

  @Get(':id')
  @RequirePermission('orders.manage')
  get(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.f.getOrder(me, id);
  }

  @Post(':id/shipped')
  @HttpCode(200)
  @RequirePermission('orders.manage')
  async shipped(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Tracking)) body: z.infer<typeof Tracking>,
  ) {
    await this.f.markShipped(me, id, body.trackingNumber);
    return { ok: true };
  }

  /** FROM_STOCK: link the scanned pre-printed sticker to the order's vehicle. */
  @Post(':id/scan')
  @HttpCode(200)
  @RequirePermission('orders.manage')
  async scan(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Scan)) body: z.infer<typeof Scan>,
  ) {
    await this.f.scanStockSticker(me, id, body.scanned);
    return { ok: true };
  }

  @Post(':id/delivered')
  @HttpCode(200)
  @RequirePermission('orders.manage')
  async delivered(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.f.markDelivered(me, id);
    return { ok: true };
  }

  @Post(':id/returned')
  @HttpCode(200)
  @RequirePermission('orders.manage')
  async returned(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Note)) body: z.infer<typeof Note>,
  ) {
    await this.f.markReturned(me, id, body.note);
    return { ok: true };
  }

  @Post(':id/reprint')
  @HttpCode(201)
  @RequirePermission('orders.manage')
  reprint(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Reprint)) body: z.infer<typeof Reprint>,
  ) {
    return this.f.reprint(me, id, body);
  }
}

const Partner = z.object({
  name: z.string().trim().min(2).max(120),
  kind: z.enum(['hausverwaltung', 'driving_school', 'dealer', 'rental', 'insurer', 'other']),
  contactEmail: z.email().max(254).optional().or(z.literal('')),
  commissionPct: z.number().min(0).max(100).default(0),
});
const Active = z.object({ active: z.boolean() });
const Batch = z.object({
  partnerId: z.uuid(),
  promoCodeId: z.uuid().optional(),
  quantity: z.number().int().min(1).max(MAX_BATCH),
  note: z.string().trim().max(200).optional(),
});
// Revoking a whole batch is irreversible: the page sends it only after an explicit confirmation.
const RevokeStock = z.object({
  confirm: z.literal(true),
  note: z.string().trim().min(3).max(200),
});
const InhouseBatch = z.object({
  quantity: z.number().int().min(1).max(MAX_INHOUSE_BATCH),
  note: z.string().trim().max(200).optional(),
});

const download = (reply: FastifyReply, file: Buffer, type: string, name: string) =>
  reply
    .header('content-type', type)
    .header('content-disposition', `attachment; filename="${name}"`)
    .header('cache-control', 'no-store')
    .send(file);

/** Trim size of the in-house stickers in a batch print file (2026-12-02). */
const PrintFileQuery = z.object({
  format: z.enum(STOCK_STICKER_FORMATS).default('80x80'),
  sheet: z.enum(['a4']).optional(),
});
const StickerQuery = z.object({ q: z.string().trim().min(1).max(200) });
const NfcWritten = z.object({ method: z.enum(['web_nfc', 'nfc_tools']) });
const AssignRangeBody = z.object({
  range: z
    .object({
      from: z.number().int().min(1).max(9_999_999),
      to: z.number().int().min(1).max(9_999_999),
    })
    .refine((r) => r.from <= r.to, { message: 'from_after_to' })
    .nullable(),
});
const NfcVerify = z.object({
  readUrl: z.string().trim().min(1).max(300),
  uid: z.string().trim().max(64).optional(),
});
// Locking a chip is irreversible: the page sends this only after the explicit confirmation.
const NfcLock = z.object({ confirmIrreversible: z.literal(true) });
const Damaged = z.object({ note: z.string().trim().min(3).max(200) });

/**
 * In-house NFC stickers, phase 2 (2026-11-27): find a sticker, write, check and lock its chip, take a
 * damaged one out of stock. The URL (it contains the code) is an audited read.
 */
@Controller('ops/v1/stickers')
export class OpsStickersController {
  constructor(@Inject(StickersService) private readonly s: StickersService) {}

  @Get()
  @RequirePermission('tokens.manage')
  search(@Query(new ZodPipe(StickerQuery)) query: z.infer<typeof StickerQuery>) {
    return this.s.search(query.q);
  }

  /** Phase 5: the stock at a glance (counts only). Declared before `:id`. */
  @Get('stats')
  @RequirePermission('tokens.manage')
  stats() {
    return this.s.stats();
  }

  /** The serial numbers on hand that new vehicles get their code from (2026-12-21). */
  @Put('assign-range')
  @RequirePermission('tokens.manage')
  assignRange(
    @CurrentStaff() me: StaffContext,
    @Body(new ZodPipe(AssignRangeBody)) body: z.infer<typeof AssignRangeBody>,
  ) {
    return this.s.setAssignRange(me, body.range);
  }

  @Get(':id')
  @RequirePermission('tokens.manage')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.s.get(id);
  }

  @Get(':id/nfc')
  @RequirePermission('tokens.manage')
  target(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.s.target(me, id);
  }

  @Post(':id/nfc/written')
  @HttpCode(200)
  @RequirePermission('tokens.manage')
  written(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(NfcWritten)) body: z.infer<typeof NfcWritten>,
  ) {
    return this.s.written(me, id, body.method);
  }

  @Post(':id/nfc/verify')
  @HttpCode(200)
  @RequirePermission('tokens.manage')
  verify(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(NfcVerify)) body: z.infer<typeof NfcVerify>,
  ) {
    return this.s.verify(me, id, body);
  }

  @Post(':id/nfc/locked')
  @HttpCode(200)
  @RequirePermission('tokens.manage')
  locked(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(NfcLock)) _body: z.infer<typeof NfcLock>,
  ) {
    return this.s.locked(me, id);
  }

  @Post(':id/damaged')
  @HttpCode(200)
  @RequirePermission('tokens.manage')
  damaged(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Damaged)) body: z.infer<typeof Damaged>,
  ) {
    return this.s.damaged(me, id, body.note);
  }
}

/** US-39: partners and pre-printed batches (AD-07). */
@Controller('ops/v1')
export class OpsPartnersController {
  constructor(
    @Inject(FulfilmentService) private readonly f: FulfilmentService,
    @Inject(StickersService) private readonly stickers: StickersService,
  ) {}

  /** Fulfilment picks a partner for a batch without being allowed to edit partners. */
  @Get('partners')
  @StaffOnly()
  partners(@CurrentStaff() me: StaffContext) {
    requireAny(me, 'partners.manage', 'tokens.manage');
    return this.f.partners();
  }

  @Post('partners')
  @HttpCode(201)
  @RequirePermission('partners.manage')
  createPartner(
    @CurrentStaff() me: StaffContext,
    @Body(new ZodPipe(Partner)) body: z.infer<typeof Partner>,
  ) {
    return this.f.createPartner(me, { ...body, contactEmail: body.contactEmail || undefined });
  }

  @Post('partners/:id/active')
  @HttpCode(200)
  @RequirePermission('partners.manage')
  async partnerActive(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Active)) body: z.infer<typeof Active>,
  ) {
    await this.f.setPartnerActive(me, id, body.active);
    return { ok: true };
  }

  @Get('batches')
  @RequirePermission('tokens.manage')
  batches() {
    return this.f.batches();
  }

  @Post('batches')
  @HttpCode(201)
  @RequirePermission('tokens.manage')
  createBatch(
    @CurrentStaff() me: StaffContext,
    @Body(new ZodPipe(Batch)) body: z.infer<typeof Batch>,
  ) {
    return this.f.createBatch(me, body);
  }

  /** In-house NFC stock (2026-11-27): generic stickers with serial numbers, no partner. */
  @Post('batches/inhouse')
  @HttpCode(201)
  @RequirePermission('tokens.manage')
  createInhouseBatch(
    @CurrentStaff() me: StaffContext,
    @Body(new ZodPipe(InhouseBatch)) body: z.infer<typeof InhouseBatch>,
  ) {
    return this.f.createInhouseBatch(me, body);
  }

  /** Production list (CSV) of an in-house batch: every code, so its own permission. */
  @Get('batches/:id/export.csv')
  @RequirePermission('tokens.export')
  async exportCsv(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ) {
    return download(
      reply,
      await this.f.batchExportCsv(me, id),
      'text/csv; charset=utf-8',
      `parkshield-batch-${id.slice(0, 8)}.csv`,
    );
  }

  /** QR images (SVG + PNG per sticker, named by serial) of an in-house batch as a ZIP. */
  @Get('batches/:id/qr.zip')
  @RequirePermission('tokens.export')
  async exportZip(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ) {
    return download(
      reply,
      await this.f.batchExportZip(me, id),
      'application/zip',
      `parkshield-batch-${id.slice(0, 8)}-qr.zip`,
    );
  }

  @Get('batches/:id/print.pdf')
  @RequirePermission('tokens.manage')
  async printFile(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query(new ZodPipe(PrintFileQuery)) query: z.infer<typeof PrintFileQuery>,
    @Res() reply: FastifyReply,
  ) {
    const suffix =
      (query.format === '80x80' ? '' : `-${query.format}`) + (query.sheet ? `-${query.sheet}` : '');
    return pdf(
      reply,
      await this.f.batchPrintFile(me, id, query.format, query.sheet),
      `parkshield-batch-${id.slice(0, 8)}${suffix}.pdf`,
    );
  }

  /** A lost or stolen in-house batch: every sticker still in stock stops working (admin). */
  @Post('batches/:id/revoke-stock')
  @HttpCode(200)
  @RequirePermission('tokens.export')
  revokeStock(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(RevokeStock)) body: z.infer<typeof RevokeStock>,
  ) {
    return this.stickers.revokeBatch(me, id, body.note);
  }

  @Post('batches/:id/printed')
  @HttpCode(200)
  @RequirePermission('tokens.manage')
  async printed(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.f.advanceBatch(me, id, 'printed');
    return { ok: true };
  }

  @Post('batches/:id/shipped')
  @HttpCode(200)
  @RequirePermission('tokens.manage')
  async batchShipped(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.f.advanceBatch(me, id, 'shipped');
    return { ok: true };
  }
}

const RefundTarget = z.union([
  z.object({ kind: z.enum(['withdrawal', 'proration']), subscriptionId: z.uuid() }),
  z.object({
    kind: z.literal('goodwill'),
    subscriptionId: z.uuid(),
    amountCents: z.number().int().min(1),
  }),
  z.object({
    kind: z.literal('goodwill'),
    orderId: z.uuid(),
    amountCents: z.number().int().min(1),
  }),
  z.object({ kind: z.literal('decal_defect'), orderId: z.uuid() }),
]);
const Refund = z.object({ refund: RefundTarget, reason: z.string().trim().min(10).max(300) });

/** US-40 / AD-12: withdrawal and refund tool (billing.refund). */
@Controller('ops/v1/refunds')
export class OpsRefundsController {
  constructor(@Inject(RefundsService) private readonly refunds: RefundsService) {}

  @Get()
  @RequirePermission('billing.refund')
  async list(@Query('subscriptionId') subscriptionId?: string, @Query('orderId') orderId?: string) {
    const uuid = z.uuid();
    return {
      refunds: await this.refunds.list({
        subscriptionId:
          subscriptionId && uuid.safeParse(subscriptionId).success ? subscriptionId : undefined,
        orderId: orderId && uuid.safeParse(orderId).success ? orderId : undefined,
      }),
    };
  }

  @Post('quote')
  @HttpCode(200)
  @RequirePermission('billing.refund')
  quote(@Body(new ZodPipe(RefundTarget)) body: z.infer<typeof RefundTarget>) {
    return this.refunds.quote(body);
  }

  @Post()
  @HttpCode(201)
  @RequirePermission('billing.refund')
  execute(
    @CurrentStaff() me: StaffContext,
    @Body(new ZodPipe(Refund)) body: z.infer<typeof Refund>,
  ) {
    return this.refunds.execute(me.userId, body.refund, body.reason);
  }

  @Get(':id/credit-note.pdf')
  @RequirePermission('billing.refund')
  async creditNote(@Param('id', ParseUUIDPipe) id: string, @Res() reply: FastifyReply) {
    const { file, number } = await this.refunds.creditNotePdf(id);
    return pdf(reply, file, `${number}.pdf`);
  }
}

const Promo = z.object({
  code: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9-]{3,40}$/),
  kind: z.enum(['percent_off', 'amount_off', 'extra_months']),
  value: z.number().int().min(1).max(100_000),
  appliesTo: z.array(z.enum(['standard'])).optional(),
  priceLockMonths: z.number().int().min(1).max(120).nullish(),
  maxRedemptions: z.number().int().min(1).max(1_000_000).nullish(),
  validUntil: z.coerce.date().nullish(),
  partnerId: z.uuid().nullish(),
});

const StoreFields = {
  maxRedemptions: z.number().int().min(1).max(1_000_000),
  validFrom: z.coerce.date().nullish(),
  validUntil: z.coerce.date().nullish(),
  onePerCustomer: z.boolean().optional(),
  newCustomersOnly: z.boolean().optional(),
  partnerId: z.uuid().nullish(),
  campaign: z.string().trim().max(80).nullish(),
};
const StorePromo = z.object({
  code: z.string().trim().max(80).optional(),
  tierPct: z.union([z.literal(25), z.literal(50), z.literal(75)]),
  terms: z
    .array(z.enum(['year', 'lifetime']))
    .min(1)
    .max(2),
  ...StoreFields,
});
const StorePromoPatch = z.object(StoreFields).partial();

/** US-40 / AD-13: promo codes (promo.manage); fulfilment sees the list to link a batch. */
@Controller('ops/v1/promo-codes')
export class OpsPromoController {
  constructor(@Inject(PromoService) private readonly promos: PromoService) {}

  @Get()
  @StaffOnly()
  list(@CurrentStaff() me: StaffContext) {
    requireAny(me, 'promo.manage', 'tokens.manage');
    return this.promos.list(me);
  }

  @Post()
  @HttpCode(201)
  @RequirePermission('promo.manage')
  create(@CurrentStaff() me: StaffContext, @Body(new ZodPipe(Promo)) body: z.infer<typeof Promo>) {
    return this.promos.create(me, body);
  }

  @Post('store')
  @HttpCode(201)
  @RequirePermission('promo.manage')
  createStore(
    @CurrentStaff() me: StaffContext,
    @Body(new ZodPipe(StorePromo)) body: z.infer<typeof StorePromo>,
  ) {
    return this.promos.createStore(me, body);
  }

  @Patch(':id')
  @RequirePermission('promo.manage')
  async updateStore(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(StorePromoPatch)) body: z.infer<typeof StorePromoPatch>,
  ) {
    await this.promos.updateStore(me, id, body);
    return { ok: true };
  }

  @Post(':id/activate')
  @HttpCode(200)
  @RequirePermission('promo.manage')
  async activate(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.promos.activate(me, id);
    return { ok: true };
  }

  @Post(':id/deactivate')
  @HttpCode(200)
  @RequirePermission('promo.manage')
  async deactivate(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    await this.promos.deactivate(me, id);
    return { ok: true };
  }

  @Get(':id/stats')
  @RequirePermission('promo.manage')
  stats(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.promos.stats(me, id);
  }

  @Get(':id/redemptions.csv')
  @RequirePermission('promo.manage')
  async redemptions(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { csv, name } = await this.promos.redemptionsCsv(me, id);
    return reply
      .header('content-type', 'text/csv; charset=utf-8')
      .header('content-disposition', `attachment; filename="${name}"`)
      .header('cache-control', 'no-store')
      .send(csv);
  }
}

const TierTerm = z.enum(['year', 'lifetime']);
const TierPct = z.coerce.number().pipe(z.union([z.literal(25), z.literal(50), z.literal(75)]));

/** Store coupon discount tiers: switches, Apple codes (promo.manage). */
@Controller('ops/v1/promo-tiers')
export class OpsPromoTiersController {
  constructor(@Inject(PromoService) private readonly promos: PromoService) {}

  @Get()
  @RequirePermission('promo.manage')
  tiers(@CurrentStaff() me: StaffContext) {
    return this.promos.tiers(me);
  }

  @Patch(':term/:pct')
  @RequirePermission('promo.manage')
  async setTier(
    @CurrentStaff() me: StaffContext,
    @Param('term', new ZodPipe(TierTerm)) term: z.infer<typeof TierTerm>,
    @Param('pct', new ZodPipe(TierPct)) pct: z.infer<typeof TierPct>,
    @Body(new ZodPipe(z.object({ enabled: z.boolean() }))) body: { enabled: boolean },
  ) {
    await this.promos.setTier(me, term, pct, body.enabled);
    return { ok: true };
  }

  @Post(':term/:pct/replace-code')
  @HttpCode(200)
  @RequirePermission('promo.manage')
  async replace(
    @CurrentStaff() me: StaffContext,
    @Param('term', new ZodPipe(TierTerm)) term: z.infer<typeof TierTerm>,
    @Param('pct', new ZodPipe(TierPct)) pct: z.infer<typeof TierPct>,
  ) {
    await this.promos.replaceAppleCode(me, term, pct);
    return { ok: true };
  }

  @Post(':term/:pct/manual-code')
  @HttpCode(200)
  @RequirePermission('promo.manage')
  async manual(
    @CurrentStaff() me: StaffContext,
    @Param('term', new ZodPipe(TierTerm)) term: z.infer<typeof TierTerm>,
    @Param('pct', new ZodPipe(TierPct)) pct: z.infer<typeof TierPct>,
    @Body(new ZodPipe(z.object({ code: z.string().trim().min(3).max(64) }))) body: { code: string },
  ) {
    await this.promos.addManualAppleCode(me, term, pct, body.code);
    return { ok: true };
  }
}

const SettingUpdate = z.object({
  value: z.unknown(),
  version: z.number().int().min(0),
  reason: z.string().trim().max(200).optional(),
});
const AlertTypeUpdate = z.object({
  active: z.boolean().optional(),
  severity: z.enum(['info', 'normal', 'urgent']).optional(),
  escalates: z.boolean().optional(),
  labelDe: z.string().trim().min(2).max(80).optional(),
  labelEn: z.string().trim().min(2).max(80).optional(),
});

/** US-41: settings, kill switches and provider health (settings.edit). */
@Controller('ops/v1')
export class OpsSettingsController {
  constructor(
    @Inject(SettingsAdminService) private readonly settings: SettingsAdminService,
    @Inject(ProviderHealthService) private readonly health: ProviderHealthService,
  ) {}

  @Get('settings')
  @RequirePermission('settings.edit')
  list() {
    return this.settings.list();
  }

  @Put('settings/:key')
  @RequirePermission('settings.edit')
  update(
    @CurrentStaff() me: StaffContext,
    @Param('key') key: string,
    @Body(new ZodPipe(SettingUpdate)) body: z.infer<typeof SettingUpdate>,
  ) {
    return this.settings.update(me, key, body);
  }

  @Get('settings/:key/history')
  @RequirePermission('settings.edit')
  history(@Param('key') key: string) {
    return this.settings.history(key);
  }

  @Patch('alert-types/:code')
  @RequirePermission('settings.edit')
  async alertType(
    @CurrentStaff() me: StaffContext,
    @Param('code') code: string,
    @Body(new ZodPipe(AlertTypeUpdate)) body: z.infer<typeof AlertTypeUpdate>,
  ) {
    await this.settings.updateAlertType(me, code, body);
    return { ok: true };
  }

  @Get('providers/health')
  @RequirePermission('settings.edit')
  async providerHealth() {
    return { checks: await this.health.checks() };
  }
}

/** US-42: the audit trail and the state of its copy in the locked bucket (audit.read). */
@Controller('ops/v1/audit')
export class OpsAuditController {
  constructor(
    @Inject(AuditViewService) private readonly view: AuditViewService,
    @Inject(AuditStreamService) private readonly stream: AuditStreamService,
  ) {}

  @Get()
  @RequirePermission('audit.read')
  list(
    @CurrentStaff() me: StaffContext,
    @Query('action') action?: string,
    @Query('entity') entity?: string,
    @Query('entityId') entityId?: string,
    @Query('before') before?: string,
    @Query('reads') reads?: string,
  ) {
    return this.view.list(me, {
      action: action?.slice(0, 64) || undefined,
      entity: entity?.slice(0, 40) || undefined,
      entityId: entityId && z.uuid().safeParse(entityId).success ? entityId : undefined,
      before: before && /^\d{1,18}$/.test(before) ? before : undefined,
      reads: reads === 'false' ? false : undefined,
    });
  }

  @Post('verify')
  @HttpCode(200)
  @RequirePermission('audit.read')
  verify() {
    return this.stream.verify();
  }
}

/** AD-20: summary for the Zammad ticket sidebar link. */
@Controller('ops/v1/customers')
export class OpsCustomerSummaryController {
  constructor(@Inject(CustomersService) private readonly customers: CustomersService) {}

  @Get('summary')
  @RequirePermission('customer.read_masked')
  summary(@CurrentStaff() me: StaffContext, @Query('email') email = '') {
    if (!z.email().safeParse(email.trim()).success) return { found: false };
    return this.customers.summary(me, email);
  }
}

const AssignWithdrawal = z.object({ contractNo: z.string().trim().min(4).max(12) });
const Resolve = z.object({ note: z.string().trim().min(3).max(500) });

/** § 356a / § 312k review queue: unmatched or undecided withdrawals and cancellations. */
@Controller('ops/v1/legal-requests')
export class OpsLegalRequestsController {
  constructor(@Inject(LegalRequestsService) private readonly legal: LegalRequestsService) {}

  @Get()
  @RequirePermission('billing.refund')
  list(@CurrentStaff() me: StaffContext, @Query('filter') filter = 'review') {
    const ok = (LEGAL_FILTERS as readonly string[]).includes(filter);
    return this.legal.list(me, ok ? (filter as LegalFilter) : 'review');
  }

  @Post('withdrawals/:id/assign')
  @HttpCode(200)
  @RequirePermission('billing.refund')
  async assign(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(AssignWithdrawal)) body: z.infer<typeof AssignWithdrawal>,
  ) {
    await this.legal.assignWithdrawal(me, id, body.contractNo);
    return { ok: true };
  }

  @Post(':kind/:id/resolve')
  @HttpCode(200)
  @RequirePermission('billing.refund')
  async resolve(
    @CurrentStaff() me: StaffContext,
    @Param('kind') kind: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Resolve)) body: z.infer<typeof Resolve>,
  ) {
    if (kind !== 'withdrawals' && kind !== 'cancellations') throw new ForbiddenException();
    await this.legal.resolve(
      me,
      kind === 'withdrawals' ? 'withdrawal' : 'cancellation',
      id,
      body.note,
    );
    return { ok: true };
  }
}
