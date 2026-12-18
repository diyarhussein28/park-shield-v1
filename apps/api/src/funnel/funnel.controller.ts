import { Body, Controller, HttpCode, Inject, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { FUNNEL_PLATFORMS, FUNNEL_STEPS } from '@parkshield/shared';
import { SkipCsrf } from '../auth/guards';
import { truncateIp } from '../core/ip';
import { RateLimitService } from '../core/rate-limit.service';
import { ZodPipe } from '../core/zod.pipe';
import { FunnelService } from './funnel.service';

const Step = z.object({
  step: z.enum(FUNNEL_STEPS),
  platform: z.enum(FUNNEL_PLATFORMS),
  appVersion: z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/),
});

/**
 * The app reports a sign-up step (no sign-in, no identifier). The truncated IP only feeds the rate
 * limit in Valkey; it is never written to the database.
 */
@Controller('v1/app')
@SkipCsrf()
export class FunnelController {
  constructor(
    @Inject(FunnelService) private readonly funnel: FunnelService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  @Post('funnel')
  @HttpCode(204)
  async step(@Body(new ZodPipe(Step)) body: z.infer<typeof Step>, @Req() req: FastifyRequest) {
    await this.limits.enforce('funnel.ip', truncateIp(req.ip));
    await this.funnel.count(body.step, body.platform, body.appVersion);
  }
}
