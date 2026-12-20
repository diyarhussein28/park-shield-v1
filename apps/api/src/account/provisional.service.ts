import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import { sql } from 'kysely';
import type { Logger } from 'pino';
import { appDevice } from '../auth/app-device';
import { SessionService } from '../auth/session.service';
import type { Db } from '../core/core.module';
import { RateLimitService } from '../core/rate-limit.service';
import { SettingsService } from '../core/settings.service';
import { DB, LOGGER } from '../core/tokens';

/**
 * Pay first (design 2026-12-20, §4, §5.1): the account a store purchase starts from. It has no e-mail, name or
 * device id (`email` NULL, `provisional_at` set) and gets an app session that SessionGuard lets through to the
 * `@AllowProvisional()` routes only. The app creates it at the first pay or coupon tap, never on opening the
 * paywall; retention deletes it after 24 h (7 days after a purchase consent) unless a contract row exists.
 */
@Injectable()
export class ProvisionalService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(SessionService) private readonly sessions: SessionService,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** Kill switch `signup.pay_first` (off by default): the app asks via `GET /v1/app/signup-mode`. */
  async enabled(): Promise<boolean> {
    return Boolean(await this.settings.get('signup.pay_first', false));
  }

  async create(i: {
    platform: 'ios' | 'android';
    locale: 'de' | 'en';
    ipPrefix: string;
  }): Promise<{ token: string; expiresAt: Date; userId: string }> {
    // The switch answers before any limit, so a refused call never uses up a network's quota.
    if (!(await this.enabled())) throw new NotFoundException({ error: 'pay_first_off' });
    // Per network first: one network over its limit must not use up the global cap for everyone.
    await this.limits.enforce('account_provisional.ip', i.ipPrefix);
    await this.limits.enforce('account_provisional.global', 'all');
    const user = await this.db
      .insertInto('users')
      .values({ email: null, provisional_at: sql<Date>`now()`, preferred_lang: i.locale })
      .returning('id')
      .executeTakeFirstOrThrow();
    const session = await this.sessions.create(user.id, appDevice(i.platform));
    // Ids only (hard rule 4): the account has no address to leak anyway.
    this.logger.info({ userId: user.id }, 'provisional account created');
    return { token: session.token, expiresAt: session.expiresAt, userId: user.id };
  }
}
