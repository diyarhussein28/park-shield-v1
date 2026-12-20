import { Body, Controller, Get, HttpCode, Inject, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { SkipCsrf } from '../auth/guards';
import { truncateIp } from '../core/ip';
import { SettingsService } from '../core/settings.service';
import { ZodPipe } from '../core/zod.pipe';
import { ProvisionalService } from './provisional.service';

const Provisional = z.object({
  platform: z.enum(['ios', 'android']),
  locale: z.enum(['de', 'en']),
});

/**
 * Pay first (design 2026-12-20, §5.1): what the app needs before it has a session. Both routes are public and
 * listed in `PUBLIC` (security/routes.test.ts); the session token comes back in the body, never as a cookie.
 */
@Controller('v1')
@SkipCsrf()
export class AccountController {
  constructor(
    @Inject(ProvisionalService) private readonly provisional: ProvisionalService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  /**
   * Whether the store build offers the purchase before the e-mail (kill switch `signup.pay_first`), and whether
   * the paywall shows the coupon field (`promo.store_enabled`; `GET /v1/app/config` needs a session).
   */
  @Get('app/signup-mode')
  async signupMode() {
    return {
      payFirst: await this.provisional.enabled(),
      couponsEnabled: Boolean(await this.settings.get('promo.store_enabled', false)),
    };
  }

  /** A provisional account with its app session; 404 `pay_first_off` while the switch is off. */
  @Post('account/provisional')
  @HttpCode(200)
  async create(
    @Body(new ZodPipe(Provisional)) body: z.infer<typeof Provisional>,
    @Req() req: FastifyRequest,
  ) {
    const created = await this.provisional.create({ ...body, ipPrefix: truncateIp(req.ip) });
    return { token: created.token, expiresAt: created.expiresAt, userId: created.userId };
  }
}
