import { Inject, Injectable } from '@nestjs/common';
import type { Env } from '../config/env';
import { ENV } from '../core/tokens';
import { CompanyService } from '../letters/company.service';
import { MAILER, type Mailer, type MailAttachment, type OutgoingMail } from '../providers/ports';
import { DEFAULT_FRAME, type MailFrame } from './layout';
import { renderMail, type MailLocale, type MailTemplate, type MailValues } from './templates';

const FRAME_TTL_MS = 5 * 60_000;

/**
 * Pay first (2026-12-20): a provisional account has no e-mail address yet. A mail to it is refused
 * here, before the provider is called; callers that can meet such an account either filter it out
 * or let the job fail.
 */
export class MailRecipientMissingError extends Error {
  constructor(template: string) {
    super(`mail ${template} has no recipient`);
    this.name = 'MailRecipientMissingError';
  }
}

export interface MailInput {
  /** NULL or blank (a provisional account) rejects with MailRecipientMissingError. */
  to: string | null;
  template: MailTemplate;
  locale: MailLocale;
  values?: MailValues;
  actionUrl?: string;
  replies?: { label: string; url: string }[];
  links?: { label: string; url: string }[];
  attachments?: MailAttachment[];
  replyTo?: string;
}

/**
 * Every e-mail goes through here and the one layout (mail/layout.ts). The footer's company name and
 * address come from the company settings (ops → Einstellungen → Unternehmen), cached for 5 minutes.
 */
@Injectable()
export class MailService {
  private frame: { value: MailFrame; at: number } | null = null;

  constructor(
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(ENV) private readonly env: Env,
    @Inject(CompanyService) private readonly company: CompanyService,
  ) {}

  /** Website and company data for the layout; falls back to the built-in defaults on a DB error. */
  async currentFrame(): Promise<MailFrame> {
    if (this.frame && Date.now() - this.frame.at < FRAME_TTL_MS) return this.frame.value;
    const c = await this.company
      .current()
      .then((p) => p.data)
      .catch(() => null);
    const value: MailFrame = {
      webBaseUrl: this.env.WEB_BASE_URL,
      company: c
        ? {
            name: c.name,
            street: c.street,
            postalCode: c.postalCode,
            city: c.city,
            country: c.country,
            email: c.email,
            vatId: c.vatId,
          }
        : DEFAULT_FRAME.company,
    };
    this.frame = { value, at: Date.now() };
    return value;
  }

  async send(input: MailInput): Promise<void> {
    await this.deliver(await this.prepare(input));
  }

  /**
   * Renders a mail in the one layout. May read the company data for the footer (cached 5 minutes), so
   * it runs before any lock is taken; `deliver` then hands the result to the provider.
   */
  async prepare(input: MailInput): Promise<OutgoingMail> {
    const to = input.to;
    if (to === null || to.trim() === '') throw new MailRecipientMissingError(input.template);
    const rendered = renderMail(
      input.template,
      input.locale,
      input.values ?? {},
      input.actionUrl,
      input.replies,
      input.links,
      await this.currentFrame(),
    );
    return {
      to,
      tag: input.template,
      ...rendered,
      ...(input.attachments?.length ? { attachments: input.attachments } : {}),
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
    };
  }

  /**
   * Sends a mail from `prepare`. Touches no database connection, so it is safe inside a transaction
   * that holds a row lock (contract confirmation, pay first 2026-12-20).
   */
  async deliver(mail: OutgoingMail): Promise<void> {
    await this.mailer.send(mail);
  }
}
