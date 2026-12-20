import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AllowProvisional, CurrentUser, SessionGuard } from '../auth/guards';
import type { AnyAuthContext } from '../auth/session.service';
import { truncateIp } from '../core/ip';
import { RateLimitService } from '../core/rate-limit.service';
import { ZodPipe } from '../core/zod.pipe';
import { PromoCheckService } from './promo-check.service';

const Check = z.object({
  code: z.string().trim().min(1).max(60),
  platform: z.enum(['ios', 'android']),
});
const Release = z.object({ code: z.string().trim().min(1).max(60) });

@Controller('v1')
export class PromoController {
  constructor(
    @Inject(PromoCheckService) private readonly promos: PromoCheckService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  @Post('billing/promo/check')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @AllowProvisional()
  async check(
    @CurrentUser() user: AnyAuthContext,
    @Body(new ZodPipe(Check)) body: z.infer<typeof Check>,
    @Req() req: FastifyRequest,
  ) {
    // Pay first (design 2026-12-20, §5.4): fresh provisional accounts are cheap, so the per-user check limit
    // alone could be multiplied; a provisional session also counts per network, before the code is looked up.
    if (user.provisional === true) await this.limits.enforce('promo.public_ip', truncateIp(req.ip));
    return this.promos.check(user.userId, body.code, body.platform);
  }

  @Post('billing/promo/release')
  @HttpCode(200)
  @UseGuards(SessionGuard)
  @AllowProvisional()
  release(
    @CurrentUser() user: AnyAuthContext,
    @Body(new ZodPipe(Release)) body: z.infer<typeof Release>,
  ) {
    return this.promos.release(user.userId, body.code);
  }

  /** Public campaign page data (`/g/<CODE>`): no sign-in, one anonymous click counted. */
  @Get('promo/public/:code')
  async publicLookup(@Param('code') code: string, @Req() req: FastifyRequest) {
    await this.limits.enforce('promo.public_ip', truncateIp(req.ip));
    return this.promos.publicLookup(code);
  }
}
