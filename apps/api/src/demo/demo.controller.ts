import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { SkipCsrf } from '../auth/guards';
import { truncateIp } from '../core/ip';
import { RateLimitService } from '../core/rate-limit.service';
import { ZodPipe } from '../core/zod.pipe';
import { OWNER_REPLIES } from '../notifications/ack.service';
import { DemoService } from './demo.service';

const Session = z.object({
  // An FCM registration token (letters, digits, `:`, `_`, `-`, `.`), never logged.
  pushToken: z
    .string()
    .min(20)
    .max(4096)
    .regex(/^[A-Za-z0-9:_.-]+$/),
  platform: z.enum(['ios', 'android']),
  appVersion: z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/),
  lang: z.enum(['de', 'en']).default('de'),
});
const Ack = z.object({ reply: z.enum(OWNER_REPLIES).default('coming') });

/**
 * The read-only demo of the app (design 2026-12-18). No account: a demo session (one hour) carries the
 * phone's push token; the owner side of a demo alert is reached with the `x-demo-session` header.
 */
@Controller('v1')
@SkipCsrf()
export class DemoController {
  constructor(
    @Inject(DemoService) private readonly demo: DemoService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
  ) {}

  /** Whether the app offers „Demo ansehen“ (kill switch `demo.enabled`). */
  @Get('app/demo/status')
  async status() {
    return { enabled: await this.demo.enabled() };
  }

  @Post('app/demo/session')
  async session(
    @Body(new ZodPipe(Session)) body: z.infer<typeof Session>,
    @Req() req: FastifyRequest,
  ) {
    await this.limits.enforce('demo.session_ip', truncateIp(req.ip));
    return this.demo.startSession(body);
  }

  @Get('app/demo/alerts')
  list(@Headers('x-demo-session') session: string | undefined) {
    return this.demo.list(session);
  }

  @Get('app/demo/alerts/:id')
  detail(@Headers('x-demo-session') session: string | undefined, @Param('id') id: string) {
    return this.demo.detail(session, id);
  }

  @Post('app/demo/alerts/:id/seen')
  @HttpCode(200)
  seen(@Headers('x-demo-session') session: string | undefined, @Param('id') id: string) {
    return this.demo.seen(session, id);
  }

  @Post('app/demo/alerts/:id/ack')
  @HttpCode(200)
  ack(
    @Headers('x-demo-session') session: string | undefined,
    @Param('id') id: string,
    @Body(new ZodPipe(Ack)) body: z.infer<typeof Ack>,
  ) {
    return this.demo.ack(session, id, body.reply);
  }

  /** The demo sticker: the real decal design with the demo code. */
  @Get('demo/decal.svg')
  decal(@Res() reply: FastifyReply) {
    return reply
      .header('content-type', 'image/svg+xml; charset=utf-8')
      .header('cache-control', 'public, max-age=86400')
      .send(this.demo.decalSvg());
  }
}
