import { describe, expect, it, vi } from 'vitest';
import type { Env } from '../config/env';
import type { CompanyService } from '../letters/company.service';
import type { Mailer } from '../providers/ports';
import { MailRecipientMissingError, MailService } from './mail.service';

/** Pay first (2026-12-20): a provisional account has no e-mail; a mail to it must never reach the provider. */
function service() {
  const mailer = { send: vi.fn<Mailer['send']>().mockResolvedValue(undefined) };
  const env = { WEB_BASE_URL: 'http://localhost:3000' } as Env;
  const company = {
    current: vi.fn().mockRejectedValue(new Error('no db')),
  } as unknown as CompanyService;
  return { mail: new MailService(mailer, env, company), mailer };
}

describe('MailService.send', () => {
  it('refuses a mail without a recipient', async () => {
    const { mail, mailer } = service();
    for (const to of [null, '', '   ']) {
      await expect(
        mail.send({ to, template: 'sign_in_code', locale: 'de', values: { code: '123456' } }),
      ).rejects.toBeInstanceOf(MailRecipientMissingError);
    }
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('sends a mail with a recipient', async () => {
    const { mail, mailer } = service();
    await mail.send({
      to: 'person@example.de',
      template: 'sign_in_code',
      locale: 'de',
      values: { code: '123456' },
    });
    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(mailer.send.mock.calls[0]![0]).toMatchObject({
      to: 'person@example.de',
      tag: 'sign_in_code',
    });
  });

  it('prepare renders without sending; deliver sends exactly that mail and nothing else', async () => {
    const { mail, mailer } = service();
    await expect(
      mail.prepare({ to: null, template: 'sign_in_code', locale: 'de', values: { code: '1' } }),
    ).rejects.toBeInstanceOf(MailRecipientMissingError);
    const prepared = await mail.prepare({
      to: 'person@example.de',
      template: 'sign_in_code',
      locale: 'de',
      values: { code: '123456' },
    });
    expect(mailer.send).not.toHaveBeenCalled();
    expect(prepared).toMatchObject({ to: 'person@example.de', tag: 'sign_in_code' });
    await mail.deliver(prepared);
    expect(mailer.send).toHaveBeenCalledTimes(1);
    expect(mailer.send.mock.calls[0]![0]).toBe(prepared);
  });
});
