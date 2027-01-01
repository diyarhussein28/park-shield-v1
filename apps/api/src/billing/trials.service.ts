import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import type { Env } from '../config/env';
import type { Db } from '../core/core.module';
import { SettingsService } from '../core/settings.service';
import { DB, ENV } from '../core/tokens';
import { MailService } from '../mail/mail.service';
import { APP_PUSH, type AppPushSender } from '../providers/ports';
import { BillingService } from './billing.service';
import { STORE_NAME } from './contract-confirmation';

/** Generic texts only (FCM is Google): no name, no plate, no price. */
const PUSH = {
  sticker: {
    de: 'Ihr ParkShield-Aufkleber ist jetzt verfügbar! Sie können ihn jetzt kostenlos bestellen.',
    en: 'Your ParkShield decal is now available! You can order it for free now.',
  },
  ending: {
    de: 'Ihre kostenlose Testphase endet bald. Details finden Sie in der App.',
    en: 'Your free trial ends soon. You find the details in the app.',
  },
} as const;

const euro = (cents: number, locale: 'de' | 'en') =>
  new Intl.NumberFormat(locale === 'de' ? 'de-DE' : 'en-IE', {
    style: 'currency',
    currency: 'EUR',
  }).format(cents / 100);

/** What a store trial tells the customer: that it ends, and that the sticker is free to order after it. */
@Injectable()
export class TrialsService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(ENV) private readonly env: Env,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(APP_PUSH) private readonly push: AppPushSender,
  ) {}

  /** One e-mail and push before the first payment, only while the trial will turn into a paid contract. */
  async remind(): Promise<number> {
    const days = Number(await this.settings.get('trial.reminder_days', 2));
    const due = await this.db
      .updateTable('subscriptions')
      .set({ trial_reminded_at: sql`now()` })
      .where('status', '=', 'active')
      .where('will_renew', '=', true)
      .where('trial_ends_at', '>', sql<Date>`now()`)
      .where('trial_ends_at', '<=', sql<Date>`now() + make_interval(days => ${days})`)
      .where('first_paid_at', 'is', null)
      .where('trial_reminded_at', 'is', null)
      // Store sandboxes run a 7-day trial in minutes: no reminder for a trial shorter than its own notice.
      .where(sql<boolean>`trial_ends_at - trial_started_at > make_interval(days => ${days})`)
      .where('user_id', 'in', (eb) =>
        eb.selectFrom('users').select('id').where('email', 'is not', null),
      )
      .returning([
        'user_id',
        'contract_no',
        'trial_ends_at',
        'interval',
        'provider',
        'store_price_cents',
        'promo_code_id',
      ])
      .execute();
    for (const s of due) {
      const u = await this.db
        .selectFrom('users')
        .select(['email', 'preferred_lang'])
        .where('id', '=', s.user_id!)
        .executeTakeFirstOrThrow();
      await this.mail.send({
        to: u.email!,
        template: 'trial_ending',
        locale: u.preferred_lang,
        values: {
          endsAt: s.trial_ends_at!,
          contractNo: s.contract_no ?? '',
          price: euro(await this.billing.contractPriceCents(s), u.preferred_lang),
          interval: s.interval === 'month' ? 'month' : 'year',
          store: s.provider === 'play_store' ? STORE_NAME.play_store : STORE_NAME.app_store,
        },
        actionUrl: `${this.env.WEB_BASE_URL}/app`,
      });
      await this.notify(s.user_id!, 'ending', 'trial_ending');
    }
    return due.length;
  }

  /** After the first payment; not for somebody who had their free sticker with an earlier contract. */
  async stickerAvailable(userId: string): Promise<void> {
    const u = await this.db
      .selectFrom('users')
      .select('free_welcome_print_used')
      .where('id', '=', userId)
      .executeTakeFirst();
    if (!u || u.free_welcome_print_used) return;
    await this.notify(userId, 'sticker', 'welcome_print');
  }

  private async notify(userId: string, text: keyof typeof PUSH, kind: string): Promise<void> {
    const devices = await this.db
      .selectFrom('user_devices as d')
      .innerJoin('users as u', 'u.id', 'd.user_id')
      .select(['d.fcm_token', 'd.locale', 'u.preferred_lang'])
      .where('d.user_id', '=', userId)
      .execute();
    for (const d of devices)
      await this.push.send({
        token: d.fcm_token,
        title: 'ParkShield',
        body: PUSH[text][d.locale ?? d.preferred_lang],
        data: { kind },
        urgent: false,
        ttlSeconds: 86_400,
        collapseKey: kind,
      });
  }
}
