import {
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { appDevice } from '../auth/app-device';
import { AllowProvisional, CurrentUser, SessionGuard, SkipCsrf } from '../auth/guards';
import type { AnyAuthContext, ProvisionalAuthContext } from '../auth/session.service';
import { truncateIp } from '../core/ip';
import { SettingsService } from '../core/settings.service';
import { ZodPipe } from '../core/zod.pipe';
import { ProvisionalService } from './provisional.service';
import { SecureAccountService } from './secure-account.service';

const Provisional = z.object({
  platform: z.enum(['ios', 'android']),
  locale: z.enum(['de', 'en']),
});
const SecureRequest = z.object({ email: z.string().trim().email().max(254) });
const SecureVerify = z.object({
  code: z.string().regex(/^\d{6}$/),
  platform: z.enum(['ios', 'android']).optional(),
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
   * the paywall shows the coupon field (`promo.store_enabled`; `GET /v1/app/config` needs a session). The
   * welcome slides and the screens without a plan also name the free trial and the monthly price.
   */
  @Get('app/signup-mode')
  async signupMode() {
    return {
      payFirst: await this.provisional.enabled(),
      couponsEnabled: Boolean(await this.settings.get('promo.store_enabled', false)),
      monthlyEnabled: Boolean(await this.settings.get('plans.monthly_enabled', false)),
      trialEnabled: Boolean(await this.settings.get('trial.enabled', false)),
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

/** A full session has nothing to secure (409 `already_secured`); only a provisional one goes on. */
function provisionalOnly(user: AnyAuthContext): ProvisionalAuthContext {
  if (user.provisional !== true) throw new ConflictException({ error: 'already_secured' });
  return user;
}

/**
 * „Konto sichern“ (pay first, design 2026-12-20, §5.1, §8): a provisional session proves an e-mail address after
 * the store purchase. Both routes are `@AllowProvisional()` (listed in `PROVISIONAL`, security/routes.test.ts).
 */
@Controller('v1/account/secure')
@UseGuards(SessionGuard)
export class SecureAccountController {
  constructor(@Inject(SecureAccountService) private readonly secure: SecureAccountService) {}

  /**
   * Always `202 { ok: true }`, whatever the address (no enumeration); a code mail to it. 429 for the per-account,
   * per-address and per-network (`magic_link.ip`, shared with the sign-in) limits, as the sign-in answers.
   */
  @Post('request')
  @HttpCode(202)
  @AllowProvisional()
  async request(
    @CurrentUser() user: AnyAuthContext,
    @Body(new ZodPipe(SecureRequest)) body: z.infer<typeof SecureRequest>,
    @Req() req: FastifyRequest,
  ) {
    await this.secure.request(provisionalOnly(user), body.email, truncateIp(req.ip));
    return { ok: true };
  }

  /**
   * The code decides (§8): `attached` (E1) and `replaced_empty` (E2) keep the same session, now a full one;
   * `joined_existing` (E3) ends it and returns the existing account's session (`token`, `expiresAt`).
   */
  @Post('verify')
  @HttpCode(200)
  @AllowProvisional()
  async verify(
    @CurrentUser() user: AnyAuthContext,
    @Body(new ZodPipe(SecureVerify)) body: z.infer<typeof SecureVerify>,
  ) {
    const r = await this.secure.verify(provisionalOnly(user), body.code, appDevice(body.platform));
    return r.outcome === 'joined_existing'
      ? { outcome: r.outcome, token: r.token, expiresAt: r.expiresAt }
      : { outcome: r.outcome };
  }
}
