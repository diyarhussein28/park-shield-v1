import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  InternalServerErrorException,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
  UseGuards,
  BadRequestException,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import { z } from 'zod';
import { AllowProvisional, CurrentUser, SessionGuard } from '../auth/guards';
import type { AnyAuthContext, AuthContext } from '../auth/session.service';
import type { Db } from '../core/core.module';
import { ipHash, truncateIp } from '../core/ip';
import { DB, ENV, LOGGER } from '../core/tokens';
import type { Env } from '../config/env';
import { ZodPipe } from '../core/zod.pipe';
import { PAYMENTS, type Payments } from '../providers/ports';
import { AppReturn } from './app-return';
import { BillingService } from './billing.service';
import { RefundsService } from './refunds.service';

const Checkout = z.object({
  // One plan since 2026-11-21; older app builds still send plus/premium, which mean the same.
  plan: z
    .enum(['standard', 'plus', 'premium'])
    .default('standard')
    .transform((): 'standard' => 'standard'),
  /** `lifetime`: paid once instead of yearly (owner decision 2026-11-26). */
  term: z.enum(['year', 'lifetime']).optional(),
  promoCode: z.string().trim().min(1).max(40).optional(),
  // §356(4)/§357a BGB: the customer must expressly request the immediate start (US-06), and the
  // order carries the versions of the texts that were shown (consent_records).
  immediateStart: z.literal(true),
  immediateStartVersion: z.number().int().positive(),
  termsVersion: z.number().int().positive(),
  stickerStillAttached: z.boolean().optional(),
  /** Paying in the native app: its return address (see app-return.ts). */
  appReturn: AppReturn,
});
const Portal = z.object({ appReturn: AppReturn });
const ConfirmCheckout = z.object({
  sessionId: z
    .string()
    .regex(/^cs_[A-Za-z0-9_-]{8,200}$/)
    .optional(),
});

@Controller('v1')
export class BillingController {
  constructor(
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(RefundsService) private readonly refunds: RefundsService,
    @Inject(ENV) private readonly env: Env,
  ) {}

  @Get('plans')
  plans() {
    return this.billing.plans();
  }

  @Get('billing/subscription')
  @UseGuards(SessionGuard)
  @AllowProvisional()
  async subscription(@CurrentUser() user: AnyAuthContext) {
    return {
      subscription: await this.billing.summary(user.userId),
      hadSubscription: await this.billing.hadSubscription(user.userId),
      // Google Play „Pause“: no protection until `pausedUntil`; the portal offers „Fortsetzen“.
      paused: await this.billing.pausedSummary(user.userId),
      // The last contract that ended and why (withdrawn, refunded, moved to another account, expired).
      ended: await this.billing.endedSummary(user.userId),
    };
  }

  @Post('billing/checkout')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  checkout(
    @CurrentUser() user: AuthContext,
    @Body(new ZodPipe(Checkout)) body: z.infer<typeof Checkout>,
    @Req() req: FastifyRequest,
  ) {
    return this.billing.checkout(user, body, ipHash(this.env.SESSION_SECRET, truncateIp(req.ip)));
  }

  /** Back from Checkout: start the subscription without waiting for the webhook. */
  @Post('billing/checkout/confirm')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  confirmCheckout(
    @CurrentUser() user: AuthContext,
    @Body(new ZodPipe(ConfirmCheckout)) body: z.infer<typeof ConfirmCheckout>,
  ) {
    return this.billing.confirmCheckout(user, body.sessionId);
  }

  @Post('billing/portal')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  portal(
    @CurrentUser() user: AuthContext,
    @Body(new ZodPipe(Portal)) body: z.infer<typeof Portal>,
  ) {
    return this.billing.portal(user.userId, body.appReturn);
  }

  @Get('billing/invoices')
  @UseGuards(SessionGuard)
  async invoices(@CurrentUser() user: AuthContext) {
    return { invoices: await this.billing.invoices(user.userId) };
  }

  /** US-40: credit notes (Gutschriften) for refunds, next to the invoices. */
  @Get('billing/credit-notes')
  @UseGuards(SessionGuard)
  async creditNotes(@CurrentUser() user: AuthContext) {
    const rows = await this.refunds.list({ userId: user.userId });
    return {
      creditNotes: rows.map((r) => ({
        id: r.id,
        number: r.creditNoteNo,
        kind: r.kind,
        amountCents: r.refundCents,
        createdAt: r.createdAt,
      })),
    };
  }

  @Get('billing/credit-notes/:id/pdf')
  @UseGuards(SessionGuard)
  async creditNotePdf(
    @CurrentUser() user: AuthContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ) {
    const { file, number } = await this.refunds.creditNotePdf(id, user.userId);
    return reply
      .header('content-type', 'application/pdf')
      .header('content-disposition', `attachment; filename="${number}.pdf"`)
      .header('cache-control', 'no-store')
      .send(file);
  }
}

@Controller('v1/webhooks')
export class StripeWebhookController {
  constructor(
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(PAYMENTS) private readonly payments: Payments,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(DB) private readonly db: Db,
  ) {}

  @Post('stripe')
  @HttpCode(200)
  async stripe(
    @Req() req: FastifyRequest & { rawBody?: Buffer },
    @Headers('stripe-signature') signature: string | undefined,
  ) {
    let event;
    try {
      event = await this.payments.parseWebhook(req.rawBody ?? Buffer.alloc(0), signature);
    } catch {
      await this.failure('invalid_signature');
      throw new BadRequestException({ error: 'invalid_signature' });
    }
    try {
      await this.billing.handle(event);
    } catch (err) {
      this.logger.error({ eventId: event.eventId, err: String(err) }, 'billing event failed');
      await this.failure('handler_error');
      throw new InternalServerErrorException(); // non-2xx makes Stripe retry
    }
    return { received: true };
  }

  /** AD-16: provider health counts webhook failures per day. */
  private async failure(value: string) {
    await this.db
      .insertInto('provider_status_events')
      .values({ provider: 'stripe', metric: 'webhook_failure', value })
      .execute()
      .catch(() => undefined);
  }
}
