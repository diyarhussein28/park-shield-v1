import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { z } from 'zod';
import { secureState } from '../account/secure-state';
import { AllowProvisional, CurrentUser, SessionGuard } from '../auth/guards';
import type { AnyAuthContext, AuthContext } from '../auth/session.service';
import type { Db } from '../core/core.module';
import type { FieldCrypto } from '../core/crypto';
import { SettingsService } from '../core/settings.service';
import { CRYPTO, DB } from '../core/tokens';
import { ZodPipe } from '../core/zod.pipe';
import { maskPhone } from '../channels/channels.service';
import { EmailChangeService } from './email-change.service';
import { ProfileInput, ProfileService, type Profile } from './profile.service';

const EmailChangeStart = z.object({ email: z.string().trim().email().max(254) });
const EmailChangeVerify = z.object({ code: z.string().regex(/^\d{6}$/) });

/** Default of `app.lock_after_seconds` (settings registry); the database value wins. */
export const LOCK_AFTER_SECONDS_DEFAULT = 300;

@Controller('v1')
@UseGuards(SessionGuard)
export class ProfileController {
  constructor(
    @Inject(ProfileService) private readonly profiles: ProfileService,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(DB) private readonly db: Db,
    @Inject(CRYPTO) private readonly crypto: FieldCrypto,
    @Inject(EmailChangeService) private readonly emailChange: EmailChangeService,
  ) {}

  private async view(user: AnyAuthContext, profile: Profile | null) {
    // The mobile number (required since 2026-11-21) is the verified SMS channel, shown masked.
    const sms = await this.db
      .selectFrom('contact_channels')
      .select('address_enc')
      .where('user_id', '=', user.userId)
      .where('type', '=', 'sms')
      .where('verified_at', 'is not', null)
      .executeTakeFirst();
    const contract = await this.db
      .selectFrom('subscriptions')
      .select('id')
      .where('user_id', '=', user.userId)
      // Complimentary access is claimed at sign-in, before the profile (docs/complimentary-access.md).
      .where('provider', '<>', 'complimentary')
      .limit(1)
      .executeTakeFirst();
    return {
      // Null for a provisional account (pay first): it has no e-mail until „Konto sichern“.
      email: user.email,
      // Pay first (design 2026-12-20, §5.3), additive: the app gates on `secure` (account/secure-state.ts).
      provisional: user.provisional === true,
      secure: await secureState(this.db, user.userId),
      complete: Boolean(profile),
      // Never had a contract: completing the profile is part of the sign-up (the app shows the
      // sign-up steps; the profile source becomes `signup`).
      newAccount: !contract,
      profile: profile && {
        firstName: profile.firstName,
        lastName: profile.lastName,
        street: profile.street,
        postalCode: profile.postalCode,
        city: profile.city,
        country: profile.country,
        source: profile.source,
        completedAt: profile.completedAt,
      },
      phone: sms?.address_enc ? maskPhone(this.crypto.decrypt(sms.address_enc)) : null,
      // Old accounts without a verified number must add one ("Konto vervollständigen").
      phoneVerified: Boolean(sms),
    };
  }

  @Get('me/profile')
  @AllowProvisional()
  async get(@CurrentUser() user: AnyAuthContext) {
    return this.view(user, await this.profiles.get(user.userId));
  }

  @Put('me/profile')
  async put(@CurrentUser() user: AuthContext, @Body(new ZodPipe(ProfileInput)) body: ProfileInput) {
    return this.view(user, await this.profiles.save(user.userId, body));
  }

  /**
   * Konto → „E-Mail ändern“: a code to the new address; the account keeps the old one until
   * `verify` (email-change.service.ts). The mobile number is changed with `/v1/channels/phone`.
   */
  @Post('me/email/change')
  @HttpCode(200)
  startEmailChange(
    @CurrentUser() user: AuthContext,
    @Body(new ZodPipe(EmailChangeStart)) body: z.infer<typeof EmailChangeStart>,
  ) {
    return this.emailChange.start(user, body.email);
  }

  @Post('me/email/change/verify')
  @HttpCode(200)
  verifyEmailChange(
    @CurrentUser() user: AuthContext,
    @Body(new ZodPipe(EmailChangeVerify)) body: z.infer<typeof EmailChangeVerify>,
  ) {
    return this.emailChange.verify(user, body.code);
  }

  @Delete('me/email/change')
  @HttpCode(200)
  async cancelEmailChange(@CurrentUser() user: AuthContext) {
    await this.emailChange.cancel(user);
    return { ok: true };
  }

  /** What the native app needs from the settings (signed in only; a provisional session too). */
  @Get('app/config')
  @AllowProvisional()
  async appConfig() {
    return {
      lockAfterSeconds: await this.settings.get<number>(
        'app.lock_after_seconds',
        LOCK_AFTER_SECONDS_DEFAULT,
      ),
      couponsEnabled: Boolean(await this.settings.get('promo.store_enabled', false)),
      monthlyEnabled: Boolean(await this.settings.get('plans.monthly_enabled', false)),
      trialEnabled: Boolean(await this.settings.get('trial.enabled', false)),
      // The paywall names the day of our reminder (billing/trials.service.ts).
      trialReminderDays: Number(await this.settings.get('trial.reminder_days', 2)),
    };
  }
}
