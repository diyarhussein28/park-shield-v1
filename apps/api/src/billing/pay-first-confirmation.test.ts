import { Kysely, PostgresDialect } from 'kysely';
import pg from 'pg';
import type { Logger } from 'pino';
import type { Redis } from 'ioredis';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FieldCrypto } from '../core/crypto';
import { SettingsService } from '../core/settings.service';
import { CRYPTO, LOGGER, VALKEY } from '../core/tokens';
import type { DB as Database } from '../db/types.generated';
import { ConsentsService } from '../legal/consents.service';
import { LegalTextsService } from '../legal/legal-texts.service';
import { CompanyService } from '../letters/company.service';
import { MailService } from '../mail/mail.service';
import { OrdersService } from '../orders/orders.service';
import { ProfileService } from '../profile/profile.service';
import {
  MAILER,
  PAYMENTS,
  STORE_BILLING,
  type Mailer,
  type Payments,
  type StoreSubscriber,
} from '../providers/ports';
import type { FakeStore } from '../providers/revenuecat';
import {
  createHarness,
  mailbox,
  provisionalSession,
  resetState,
  type Harness,
} from '../test/harness';
import { TagsService } from '../vehicles/tags.service';
import { TokensService } from '../vehicles/tokens.service';
import { BillingService } from './billing.service';
import { contractPdfName } from './contract-confirmation';
import { StoreSyncService } from './store-sync.service';

/**
 * Pay first (design 2026-12-20, §7.1 and §8): a provisional account buys before it has an e-mail address. Its
 * contract confirmation (§ 312f BGB) waits until the address is verified (or the account it was merged into has
 * one) and then goes out exactly once: check → send → insert run under a row lock on the subscription, so a store
 * sync and the later `account.secured` handler can never both send.
 */
let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(() => resetState(h));

const DAY = 86_400_000;
const store = () => h.app.get<FakeStore>(STORE_BILLING);
const sync = () => h.app.get(StoreSyncService);
const billing = () => h.app.get(BillingService);

type Mail = Awaited<ReturnType<typeof mailbox>>[number] & {
  attachments?: { filename: string; contentType: string; base64: string }[];
};
const confirmations = async () =>
  (await mailbox(h)).filter((m) => m.tag === 'contract_confirmation') as Mail[];
const confirmationRows = () =>
  h.db.selectFrom('contract_confirmations').select(['subscription_id', 'locale']).execute();

const subscriber = (userId: string): StoreSubscriber => {
  const start = new Date(Date.now() - 60_000);
  return {
    appUserId: userId,
    store: 'app_store',
    productId: 'parkshield_yearly',
    transactionId: '2000000123456789',
    originalPurchaseAt: start,
    periodStart: start,
    periodEnd: new Date(start.getTime() + 365 * DAY),
    willRenew: true,
    billingIssueAt: null,
    refundedAt: null,
    managementUrl: 'https://apps.apple.com/account/subscriptions',
    sandbox: true,
    priceCents: 1999,
  };
};

/** A provisional account that consented on the paywall (`prepare`) and bought in the store sheet. */
async function paidProvisional(lang: 'de' | 'en' = 'de') {
  const p = await provisionalSession(h, { lang });
  const prepared = await h.app.inject({
    method: 'POST',
    url: '/v1/billing/store/prepare',
    headers: { authorization: p.authorization },
    payload: { platform: 'ios', immediateStartVersion: 1, termsVersion: 1 },
  });
  expect(prepared.statusCode).toBe(200);
  expect(prepared.json()).toEqual({ appUserId: p.userId });
  await store().set(p.userId, subscriber(p.userId));
  return p;
}

const contractOf = (userId: string) =>
  h.db
    .selectFrom('subscriptions')
    .select(['id', 'contract_no', 'immediate_start_consent_id'])
    .where('user_id', '=', userId)
    .executeTakeFirstOrThrow();

const verify = (userId: string, email: string) =>
  h.db
    .updateTable('users')
    .set({ email, email_verified_at: new Date() })
    .where('id', '=', userId)
    .execute();

describe('contract confirmation for pay first', () => {
  it('a paid provisional account gets no confirmation and payment@ is queued once', async () => {
    const p = await paidProvisional();
    expect(await sync().sync(p.userId)).toBe('active');
    expect(await sync().sync(p.userId)).toBe('active');

    const rows = await h.db
      .selectFrom('subscriptions')
      .select(['contract_no', 'immediate_start_consent_id', 'user_id'])
      .execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.user_id).toBe(p.userId);
    expect(rows[0]!.contract_no).toMatch(/^PS-/);
    const consent = await h.db
      .selectFrom('consent_records')
      .select('id')
      .where('user_id', '=', p.userId)
      .where('type', '=', 'immediate_start')
      .executeTakeFirstOrThrow();
    expect(rows[0]!.immediate_start_consent_id).toBe(consent.id);

    expect(await confirmations()).toHaveLength(0);
    expect(await confirmationRows()).toHaveLength(0);
    const notes = await h.db.selectFrom('payment_notifications').select('kind').execute();
    expect(notes).toEqual([{ kind: 'subscription' }]);
  });

  it('POST /v1/billing/store/sync as a provisional session answers 2xx and sends no mail', async () => {
    const p = await paidProvisional();
    const res = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/store/sync',
      headers: { authorization: p.authorization },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ status: 'active' });
    expect(await mailbox(h)).toEqual([]);
    expect(await confirmationRows()).toHaveLength(0);
  });

  it('is deferred until the e-mail is verified, then sent once', async () => {
    const p = await paidProvisional();
    await sync().sync(p.userId);
    const sub = await contractOf(p.userId);

    expect(await billing().sendContractConfirmation(sub.id)).toBe('deferred');
    // An address that was never proved is not a recipient either.
    await h.db
      .updateTable('users')
      .set({ email: 'kauf@example.de' })
      .where('id', '=', p.userId)
      .execute();
    expect(await billing().sendContractConfirmation(sub.id)).toBe('deferred');
    expect(await confirmations()).toHaveLength(0);
    expect(await confirmationRows()).toHaveLength(0);

    await verify(p.userId, 'kauf@example.de');
    expect(await billing().sendContractConfirmation(sub.id)).toBe('sent');
    const mails = await confirmations();
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toBe('kauf@example.de');
    expect(mails[0]!.text).toContain(sub.contract_no!);
    expect(mails[0]!.attachments).toHaveLength(1);
    const pdf = mails[0]!.attachments![0]!;
    expect(pdf.filename).toBe(contractPdfName('de', sub.contract_no!));
    expect(pdf.contentType).toBe('application/pdf');
    expect(Buffer.from(pdf.base64, 'base64').subarray(0, 5).toString()).toBe('%PDF-');
    const recorded = await h.db
      .selectFrom('contract_confirmations')
      .select(['subscription_id', 'immediate_start_consent_id'])
      .execute();
    expect(recorded).toEqual([
      { subscription_id: sub.id, immediate_start_consent_id: sub.immediate_start_consent_id },
    ]);

    expect(await billing().sendContractConfirmation(sub.id)).toBe('already_sent');
    // The next store sync finds the confirmation and sends nothing either.
    await sync().sync(p.userId);
    expect(await confirmations()).toHaveLength(1);
    expect(await confirmationRows()).toHaveLength(1);
  });

  it('confirms a merged provisional contract to the account it joined', async () => {
    const a = await h.db
      .insertInto('users')
      .values({ email: 'alt@example.de', email_verified_at: new Date(), preferred_lang: 'en' })
      .returning(['id', 'customer_no'])
      .executeTakeFirstOrThrow();
    const p = await paidProvisional('de');
    await sync().sync(p.userId);
    const sub = await contractOf(p.userId);
    const own = await h.db
      .selectFrom('users')
      .select('customer_no')
      .where('id', '=', p.userId)
      .executeTakeFirstOrThrow();
    expect(own.customer_no).not.toBe(a.customer_no);

    await h.db.updateTable('users').set({ merged_into: a.id }).where('id', '=', p.userId).execute();
    expect(await billing().contractRecipient(h.db, p.userId)).toEqual({
      userId: a.id,
      email: 'alt@example.de',
      lang: 'en',
      customerNo: a.customer_no,
    });

    expect(await billing().sendContractConfirmation(sub.id)).toBe('sent');
    const mails = await confirmations();
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toBe('alt@example.de');
    expect(mails[0]!.subject).toContain('Your contract confirmation');
    expect(mails[0]!.text).toContain(`Customer number: ${a.customer_no}`);
    expect(mails[0]!.text).not.toContain(own.customer_no!);
    expect(mails[0]!.attachments![0]!.filename).toBe(contractPdfName('en', sub.contract_no!));
    expect(await confirmationRows()).toEqual([{ subscription_id: sub.id, locale: 'en' }]);
  });

  it('two concurrent sends make one mail and one row', async () => {
    const p = await paidProvisional();
    await sync().sync(p.userId);
    const sub = await contractOf(p.userId);
    await verify(p.userId, 'gleichzeitig@example.de');

    const outcomes = await Promise.all([
      billing().sendContractConfirmation(sub.id),
      billing().sendContractConfirmation(sub.id),
    ]);
    expect([...outcomes].sort()).toEqual(['already_sent', 'sent']);
    expect(await confirmations()).toHaveLength(1);
    expect(await confirmationRows()).toHaveLength(1);
  });

  it('answers missing for an unknown subscription or one without a contract number', async () => {
    expect(await billing().sendContractConfirmation('00000000-0000-4000-8000-000000000000')).toBe(
      'missing',
    );
    const u = await h.db
      .insertInto('users')
      .values({ email: 'ohne@example.de', email_verified_at: new Date() })
      .returning('id')
      .executeTakeFirstOrThrow();
    const s = await h.db
      .insertInto('subscriptions')
      .values({ user_id: u.id, plan: 'standard', status: 'active' })
      .returning('id')
      .executeTakeFirstOrThrow();
    expect(await billing().sendContractConfirmation(s.id)).toBe('missing');
    expect(await mailbox(h)).toEqual([]);
  });
  it('renders again when the recipient changed between rendering and the lock', async () => {
    const p = await paidProvisional();
    await sync().sync(p.userId);
    const sub = await contractOf(p.userId);
    await verify(p.userId, 'neu@example.de');
    // The first rendering still saw the old state (e.g. secured a moment later with another address).
    const spy = vi.spyOn(billing(), 'contractRecipient').mockResolvedValueOnce({
      userId: p.userId,
      email: 'vorher@example.de',
      lang: 'de',
      customerNo: null,
    });
    try {
      expect(await billing().sendContractConfirmation(sub.id)).toBe('sent');
      expect(spy).toHaveBeenCalledTimes(4);
    } finally {
      spy.mockRestore();
    }
    const mails = await confirmations();
    expect(mails.map((m) => m.to)).toEqual(['neu@example.de']);
    expect(await confirmationRows()).toHaveLength(1);
  });

  it('gives up with deferred when the recipient changes twice, and sends nothing', async () => {
    const p = await paidProvisional();
    await sync().sync(p.userId);
    const sub = await contractOf(p.userId);
    await verify(p.userId, 'wechsel@example.de');
    const b = billing();
    const original = b.contractRecipient.bind(b);
    // Outside the lock (the shared pool) every read sees another address than the one under the lock.
    const spy = vi
      .spyOn(b, 'contractRecipient')
      .mockImplementation(async (db, userId) =>
        db === h.db
          ? { userId, email: 'anders@example.de', lang: 'de', customerNo: null }
          : original(db, userId),
      );
    try {
      expect(await b.sendContractConfirmation(sub.id)).toBe('deferred');
    } finally {
      spy.mockRestore();
    }
    expect(await confirmations()).toHaveLength(0);
    expect(await confirmationRows()).toHaveLength(0);
    // Nothing was lost: the next attempt sends it.
    expect(await b.sendContractConfirmation(sub.id)).toBe('sent');
  });

  it('never borrows a second connection while the row lock is held (one-connection pool)', async () => {
    const p = await paidProvisional();
    await sync().sync(p.userId);
    const sub = await contractOf(p.userId);
    await verify(p.userId, 'eine-verbindung@example.de');
    // The confirmation's own reads and the transaction share ONE connection: a borrow under the lock
    // would wait for the connection the lock holds and fail after 2 s instead of sending.
    const pool = new pg.Pool({
      connectionString: h.env.DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: 2_000,
    });
    const one = new Kysely<Database>({ dialect: new PostgresDialect({ pool }) });
    try {
      const settings = h.app.get(SettingsService);
      const texts = new LegalTextsService(one, settings);
      const company = new CompanyService(one);
      const isolated = new BillingService(
        one,
        h.app.get<Redis>(VALKEY),
        h.env,
        h.app.get<Logger>(LOGGER),
        h.app.get<Payments>(PAYMENTS),
        new MailService(h.app.get<Mailer>(MAILER), h.env, company),
        settings,
        h.app.get(OrdersService),
        new ConsentsService(one, texts),
        texts,
        h.app.get(TagsService),
        h.app.get(TokensService),
        new ProfileService(one, h.app.get<FieldCrypto>(CRYPTO)),
        company,
      );
      expect(await isolated.sendContractConfirmation(sub.id)).toBe('sent');
      expect(await isolated.sendContractConfirmation(sub.id)).toBe('already_sent');
    } finally {
      await one.destroy();
    }
    const mails = await confirmations();
    expect(mails.map((m) => m.to)).toEqual(['eine-verbindung@example.de']);
    expect(mails[0]!.attachments).toHaveLength(1);
    expect(await confirmationRows()).toHaveLength(1);
  });
});
