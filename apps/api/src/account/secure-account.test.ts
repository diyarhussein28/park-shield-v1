import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionService } from '../auth/session.service';
import { BillingService } from '../billing/billing.service';
import { StoreSyncService } from '../billing/store-sync.service';
import { contractPdfName } from '../billing/contract-confirmation';
import { STORE_BILLING, type StoreSubscriber } from '../providers/ports';
import type { FakeStore } from '../providers/revenuecat';
import {
  createHarness,
  mailbox,
  provisionalSession,
  resetState,
  setSetting,
  type Harness,
} from '../test/harness';
import {
  ACCOUNT_SECURED_TOPIC,
  AccountSecuredService,
  type AccountSecuredPayload,
} from './account-secured.service';
import { SecureAccountService } from './secure-account.service';

/**
 * Pay first (design 2026-12-20, §5.1, §5.4, §8): „Konto sichern“. A provisional account that paid in the store
 * proves an e-mail address with a 6-digit code. Only then does the server say what the address means (E1 new,
 * E2 an empty account is replaced, E3 the person continues as the existing account), and the contract
 * confirmation goes out exactly once from the `account.secured` handler.
 */
const REVIEW = {
  REVIEW_LOGIN_EMAIL: 'Review@Example.de',
  REVIEW_LOGIN_CODE: '482916',
  REVIEW_LOGIN_PHONE: '+4915112345678',
};

let h: Harness;
beforeAll(async () => {
  h = await createHarness(REVIEW);
});
afterAll(() => h.close());
beforeEach(() => resetState(h));

const DAY = 86_400_000;
const store = () => h.app.get<FakeStore>(STORE_BILLING);
const sync = () => h.app.get(StoreSyncService);
const secured = () => h.app.get(AccountSecuredService);

type Mail = Awaited<ReturnType<typeof mailbox>>[number] & {
  attachments?: { filename: string; contentType: string; base64: string }[];
};

const request = (authorization: string, email: string, remoteAddress?: string) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/account/secure/request',
    headers: { authorization },
    payload: { email },
    ...(remoteAddress ? { remoteAddress } : {}),
  });

const verify = (authorization: string, code: string) =>
  h.app.inject({
    method: 'POST',
    url: '/v1/account/secure/verify',
    headers: { authorization },
    payload: { code, platform: 'ios' },
  });

/** The newest code mail to `email`. */
async function codeFor(email: string): Promise<string> {
  const mail = (await mailbox(h)).find((m) => m.tag === 'secure_account_code' && m.to === email);
  if (!mail) throw new Error('no secure_account_code mail');
  return /\b(\d{6})\b/.exec(mail.text)![1]!;
}

/** Request a code for `email` and send it back: the response of `verify`. */
async function secure(authorization: string, email: string) {
  expect((await request(authorization, email)).statusCode).toBe(202);
  return verify(authorization, await codeFor(email));
}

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

/** A provisional account that consented on the paywall, bought in the store sheet and was synced. */
async function paidProvisional(lang: 'de' | 'en' = 'de') {
  const p = await provisionalSession(h, { lang });
  const prepared = await h.app.inject({
    method: 'POST',
    url: '/v1/billing/store/prepare',
    headers: { authorization: p.authorization },
    payload: { platform: 'ios', immediateStartVersion: 1, termsVersion: 1 },
  });
  expect(prepared.statusCode).toBe(200);
  await store().set(p.userId, subscriber(p.userId));
  expect(await sync().sync(p.userId)).toBe('active');
  return p;
}

async function customer(
  email: string,
  o: { kind?: 'customer' | 'staff'; status?: 'active' | 'suspended' | 'pending_deletion' } = {},
) {
  return h.db
    .insertInto('users')
    .values({
      email,
      email_verified_at: new Date(),
      kind: o.kind ?? 'customer',
      status: o.status ?? 'active',
      deletion_due_at: o.status === 'pending_deletion' ? new Date(Date.now() + 30 * DAY) : null,
      preferred_lang: 'en',
    })
    .returning(['id', 'customer_no'])
    .executeTakeFirstOrThrow();
}

const securedEvents = async () =>
  (
    await h.db
      .selectFrom('outbox_events')
      .select('payload')
      .where('topic', '=', ACCOUNT_SECURED_TOPIC)
      .orderBy('id')
      .execute()
  ).map((e) => e.payload as unknown as AccountSecuredPayload);

/** Runs the queued `account.secured` events like the worker. */
async function runSecured() {
  for (const p of await securedEvents()) await secured().handle(p);
}

const userRow = (id: string) =>
  h.db
    .selectFrom('users')
    .select(['id', 'email', 'email_verified_at', 'last_login_at', 'merged_into'])
    .where('id', '=', id)
    .executeTakeFirst();

const me = (authorization: string) =>
  h.app.inject({ method: 'GET', url: '/v1/me', headers: { authorization } });

const auditOf = (action: string, entityId: string) =>
  h.db
    .selectFrom('audit_logs')
    .select(['actor_id', 'meta'])
    .where('action', '=', action)
    .where('entity_id', '=', entityId)
    .execute();

describe('„Konto sichern“: request a code', () => {
  it('answers the same for a new, an existing and a staff address', async () => {
    await customer('kunde@example.de');
    await customer('team@parkshield.de', { kind: 'staff' });
    const p = await provisionalSession(h);
    const answers = [];
    for (const email of ['neu@example.de', 'kunde@example.de', 'team@parkshield.de']) {
      const res = await request(p.authorization, email);
      answers.push({ status: res.statusCode, body: res.json() });
    }
    expect(answers).toEqual(Array(3).fill({ status: 202, body: { ok: true } }));
    const mail = (await mailbox(h)).find(
      (m) => m.tag === 'secure_account_code' && m.to === 'neu@example.de',
    )!;
    const code = await codeFor('neu@example.de');
    expect(code).toMatch(/^\d{6}$/);
    expect(mail.subject).toBe(`Ihr Code zum Sichern Ihres ParkShield-Kontos: ${code}`);
    // Nothing changed before the code: the account is still provisional.
    expect((await userRow(p.userId))!.email).toBeNull();
  });

  it('limits code mails per account and per address', async () => {
    const p = await provisionalSession(h);
    for (let i = 0; i < 5; i++)
      expect((await request(p.authorization, `adresse${i}@example.de`)).statusCode).toBe(202);
    const sixth = await request(p.authorization, 'adresse5@example.de');
    expect(sixth.statusCode).toBe(429);
    expect(sixth.json()).toMatchObject({ error: 'rate_limited', limit: 'account_secure.user' });

    for (let i = 0; i < 5; i++) {
      const other = await provisionalSession(h);
      expect((await request(other.authorization, 'ziel@example.de')).statusCode).toBe(202);
    }
    const last = await provisionalSession(h);
    const res = await request(last.authorization, 'ziel@example.de');
    expect(res.statusCode).toBe(429);
    expect(res.json()).toMatchObject({ error: 'rate_limited', limit: 'account_secure.email' });
  });

  it('shares the per-network code-mail limit with the sign-in (final review F11)', async () => {
    await setSetting(h, 'ratelimit.magic_link.ip', { max: 3, windowSeconds: 3600 });
    const NET = '203.0.113.7';
    // One sign-in code from this network …
    const signIn = await h.app.inject({
      method: 'POST',
      url: '/v1/auth/email/request',
      remoteAddress: NET,
      payload: { email: 'anmeldung@example.de', locale: 'de' },
    });
    expect(signIn.statusCode).toBe(202);
    // … and „Konto sichern“ codes of two provisional accounts on the same network: one budget.
    const p1 = await provisionalSession(h);
    const p2 = await provisionalSession(h);
    expect((await request(p1.authorization, 'eins@example.de', NET)).statusCode).toBe(202);
    expect((await request(p2.authorization, 'zwei@example.de', NET)).statusCode).toBe(202);
    const over = await request(p2.authorization, 'drei@example.de', NET);
    expect(over.statusCode).toBe(429);
    expect(over.json()).toMatchObject({ error: 'rate_limited', limit: 'magic_link.ip' });
    expect((await mailbox(h)).some((m) => m.to === 'drei@example.de')).toBe(false);
    // Another network has its own budget.
    expect((await request(p1.authorization, 'vier@example.de', '198.51.100.9')).statusCode).toBe(
      202,
    );
  });

  it('a full session cannot secure', async () => {
    const a = await customer('voll@example.de');
    const s = await h.app.get(SessionService).create(a.id, 'ParkShield App (iOS)');
    const authorization = `Bearer ${s.token}`;
    const req = await request(authorization, 'andere@example.de');
    expect(req.statusCode).toBe(409);
    expect(req.json()).toEqual({ error: 'already_secured' });
    const ver = await verify(authorization, '123456');
    expect(ver.statusCode).toBe(409);
    expect(ver.json()).toEqual({ error: 'already_secured' });
    expect(await mailbox(h)).toEqual([]);
  });

  it('the review address gets the fixed code and no mail', async () => {
    const p = await provisionalSession(h);
    expect((await request(p.authorization, 'review@example.de')).statusCode).toBe(202);
    expect(await mailbox(h)).toEqual([]);
    const res = await verify(p.authorization, REVIEW.REVIEW_LOGIN_CODE);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ outcome: 'attached' });
    expect((await userRow(p.userId))!.email).toBe('review@example.de');
  });
});

describe('„Konto sichern“: verify the code', () => {
  it('parallel wrong codes get at most 5 comparisons, and the code is gone afterwards', async () => {
    const p = await provisionalSession(h);
    await request(p.authorization, 'parallel@example.de');
    const code = await codeFor('parallel@example.de');
    const wrong = code === '000000' ? '111111' : '000000';
    const service = h.app.get(SecureAccountService);
    const compared = vi.spyOn(service as unknown as { codeHash: () => string }, 'codeHash');
    let answers: { error: string; attemptsLeft?: number }[];
    try {
      const res = await Promise.all(
        Array.from({ length: 12 }, () => verify(p.authorization, wrong)),
      );
      expect(res.every((r) => r.statusCode === 400)).toBe(true);
      answers = res.map((r) => r.json());
      // One HMAC per code that was really compared (the request's own call happened before the spy).
      expect(compared).toHaveBeenCalledTimes(5);
    } finally {
      compared.mockRestore();
    }
    expect(answers.filter((a) => a.error === 'code_wrong')).toHaveLength(4);
    expect(answers.filter((a) => a.error === 'code_expired')).toHaveLength(8);
    expect((await verify(p.authorization, code)).json()).toMatchObject({ error: 'code_expired' });
    // Never left behind without a TTL: the entry is gone, the try counter expires on its own.
    expect(await h.valkey.ttl(`account:secure:${p.userId}`)).toBe(-2);
    expect(await h.valkey.ttl(`account:secure:${p.userId}:tries`)).toBeGreaterThan(0);
  });

  it('a wrong code racing the right one never brings the spent code back', async () => {
    const p = await provisionalSession(h);
    await request(p.authorization, 'gewinnt@example.de');
    const code = await codeFor('gewinnt@example.de');
    const wrong = code === '000000' ? '111111' : '000000';
    const res = await Promise.all([
      verify(p.authorization, code),
      ...Array.from({ length: 4 }, () => verify(p.authorization, wrong)),
    ]);
    expect(res[0]!.json()).toEqual({ outcome: 'attached' });
    expect(await h.valkey.ttl(`account:secure:${p.userId}`)).toBe(-2);
    // A guess that read the entry just before it was spent may still count a try: never without a TTL.
    expect(await h.valkey.ttl(`account:secure:${p.userId}:tries`)).not.toBe(-1);
  });

  it('limits code checks per address across provisional accounts', async () => {
    await setSetting(h, 'ratelimit.account_secure.verify_email', { max: 3, windowSeconds: 3600 });
    const p1 = await provisionalSession(h);
    const p2 = await provisionalSession(h);
    await request(p1.authorization, 'eine-adresse@example.de');
    await request(p2.authorization, 'eine-adresse@example.de');
    const right = await codeFor('eine-adresse@example.de');
    const wrong = right === '000000' ? '111111' : '000000';
    expect((await verify(p1.authorization, wrong)).json()).toMatchObject({ error: 'code_wrong' });
    expect((await verify(p1.authorization, wrong)).json()).toMatchObject({ error: 'code_wrong' });
    expect((await verify(p2.authorization, wrong)).json()).toMatchObject({ error: 'code_wrong' });
    const over = await verify(p2.authorization, right);
    expect(over.statusCode).toBe(429);
    expect(over.json()).toMatchObject({
      error: 'rate_limited',
      limit: 'account_secure.verify_email',
    });
    // The subject is an HMAC of the address: the address itself is no Valkey key.
    expect(await h.valkey.keys('*eine-adresse*')).toEqual([]);
  });

  it('shares the code-mail budget per address with the sign-in', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await h.app.inject({
        method: 'POST',
        url: '/v1/auth/email/request',
        payload: { email: 'geteilt@example.de', locale: 'de' },
      });
      expect(res.statusCode).toBe(202);
    }
    const p = await provisionalSession(h);
    const res = await request(p.authorization, 'geteilt@example.de');
    expect(res.statusCode).toBe(429);
    expect(res.json()).toMatchObject({ error: 'rate_limited', limit: 'magic_link.email' });
  });

  it('counts wrong codes', async () => {
    const p = await provisionalSession(h);
    await request(p.authorization, 'tippfehler@example.de');
    const code = await codeFor('tippfehler@example.de');
    const wrong = code === '000000' ? '111111' : '000000';
    const first = await verify(p.authorization, wrong);
    expect(first.statusCode).toBe(400);
    expect(first.json()).toEqual({ error: 'code_wrong', attemptsLeft: 4 });
    for (const left of [3, 2, 1])
      expect((await verify(p.authorization, wrong)).json()).toEqual({
        error: 'code_wrong',
        attemptsLeft: left,
      });
    const fifth = await verify(p.authorization, wrong);
    expect(fifth.statusCode).toBe(400);
    expect(fifth.json()).toMatchObject({ error: 'code_expired' });
    // The code is spent: even the right one no longer works.
    expect((await verify(p.authorization, code)).json()).toMatchObject({ error: 'code_expired' });
    expect((await userRow(p.userId))!.email).toBeNull();
  });

  it('E1: attaches the address to the same account and its session becomes full', async () => {
    const p = await provisionalSession(h);
    const res = await secure(p.authorization, 'neu@example.de');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ outcome: 'attached' });

    const row = (await userRow(p.userId))!;
    expect(row.email).toBe('neu@example.de');
    expect(row.email_verified_at).toBeInstanceOf(Date);
    expect(row.last_login_at).toBeInstanceOf(Date);
    const who = await me(p.authorization);
    expect(who.json()).toMatchObject({ id: p.userId, email: 'neu@example.de', provisional: false });
    // The same token now reaches routes a provisional session may not use.
    const alerts = await h.app.inject({
      method: 'GET',
      url: '/v1/app/alerts',
      headers: { authorization: p.authorization },
    });
    expect(alerts.statusCode).toBe(200);

    expect(await securedEvents()).toEqual([{ contractUserId: p.userId, accountId: p.userId }]);
    const audit = await auditOf('user.account_secured', p.userId);
    expect(audit).toHaveLength(1);
    expect(audit[0]!.actor_id).toBe(p.userId);
    expect(audit[0]!.meta).toEqual({ outcome: 'attached' });
    expect(JSON.stringify(audit[0]!.meta)).not.toContain('@');
    // A second verify finds a full session.
    expect((await verify(p.authorization, '123456')).statusCode).toBe(409);
  });

  it('E1: the handler sends the confirmation once', async () => {
    const p = await paidProvisional();
    const res = await secure(p.authorization, 'kauf@example.de');
    expect(res.json()).toEqual({ outcome: 'attached' });
    // Securing itself sends nothing: the outbox handler does, after the commit.
    expect(await confirmations()).toHaveLength(0);

    await runSecured();
    const mails = await confirmations();
    expect(mails).toHaveLength(1);
    expect(mails[0]!.to).toBe('kauf@example.de');
    const sub = await h.db
      .selectFrom('subscriptions')
      .select(['id', 'contract_no'])
      .where('user_id', '=', p.userId)
      .executeTakeFirstOrThrow();
    expect(mails[0]!.attachments![0]!.filename).toBe(contractPdfName('de', sub.contract_no!));
    expect(Buffer.from(mails[0]!.attachments![0]!.base64, 'base64').subarray(0, 5).toString()).toBe(
      '%PDF-',
    );

    // At least once delivery and a later store sync send nothing more.
    await runSecured();
    await sync().sync(p.userId);
    expect(await confirmations()).toHaveLength(1);
    expect(await confirmationRows()).toEqual([{ subscription_id: sub.id, locale: 'de' }]);
  });

  it('the handler and a store sync racing send one confirmation', async () => {
    const p = await paidProvisional();
    expect((await secure(p.authorization, 'zeitgleich@example.de')).json()).toEqual({
      outcome: 'attached',
    });
    const [event] = await securedEvents();
    // Both callers wait for each other right before the confirmation, so they really overlap there (a store
    // sync is slower to get there than the handler and would otherwise come after it).
    const billing = h.app.get(BillingService);
    const original = billing.sendContractConfirmation.bind(billing);
    let arrived = 0;
    let release!: () => void;
    const both = new Promise<void>((r) => (release = r));
    const timeout = new Promise<void>((r) => setTimeout(r, 5_000));
    const spy = vi
      .spyOn(billing, 'sendContractConfirmation')
      .mockImplementation(async (id, opts) => {
        if (++arrived === 2) release();
        await Promise.race([both, timeout]);
        return original(id, opts);
      });
    try {
      await Promise.all([secured().handle(event!), sync().sync(p.userId)]);
    } finally {
      spy.mockRestore();
    }
    expect(arrived).toBe(2);
    expect(await confirmations()).toHaveLength(1);
    expect(await confirmationRows()).toHaveLength(1);
  });

  it('E2: replaces an empty account that only asked for a sign-in', async () => {
    const asked = await h.app.inject({
      method: 'POST',
      url: '/v1/auth/email/request',
      payload: { email: 'frueher@example.de', locale: 'de' },
    });
    expect(asked.statusCode).toBe(202);
    const a = await h.db
      .selectFrom('users')
      .select('id')
      .where('email', '=', 'frueher@example.de')
      .executeTakeFirstOrThrow();
    const p = await paidProvisional();

    const res = await secure(p.authorization, 'frueher@example.de');
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ outcome: 'replaced_empty' });
    expect(await userRow(a.id)).toBeUndefined();
    const row = (await userRow(p.userId))!;
    expect(row.email).toBe('frueher@example.de');
    expect(row.email_verified_at).toBeInstanceOf(Date);
    const contracts = await h.db
      .selectFrom('subscriptions')
      .select('user_id')
      .where('user_id', '=', p.userId)
      .execute();
    expect(contracts).toHaveLength(1);

    const audit = await auditOf('account.replaced_empty', p.userId);
    expect(audit).toHaveLength(1);
    expect(audit[0]!.meta).toEqual({ replacedUserId: a.id });
    expect((await auditOf('user.account_secured', p.userId))[0]!.meta).toEqual({
      outcome: 'replaced_empty',
    });
    expect(await securedEvents()).toEqual([{ contractUserId: p.userId, accountId: p.userId }]);
  });

  it('E2: replaces a verified account that never paid', async () => {
    const a = await customer('nie-bezahlt@example.de');
    const old = await h.app.get(SessionService).create(a.id, 'ParkShield App (Android)');
    const p = await paidProvisional();

    const res = await secure(p.authorization, 'nie-bezahlt@example.de');
    expect(res.json()).toEqual({ outcome: 'replaced_empty' });
    expect(await userRow(a.id)).toBeUndefined();
    // The replaced account's sessions went with it.
    expect((await me(`Bearer ${old.token}`)).statusCode).toBe(401);
    // P keeps its UUID, its contract and its session.
    expect((await me(p.authorization)).json()).toMatchObject({
      id: p.userId,
      email: 'nie-bezahlt@example.de',
    });
    const sub = await h.db
      .selectFrom('subscriptions')
      .select('id')
      .where('user_id', '=', p.userId)
      .executeTakeFirst();
    expect(sub).toBeDefined();
    expect((await auditOf('account.replaced_empty', p.userId))[0]!.meta).toEqual({
      replacedUserId: a.id,
    });
  });

  it('E2 never replaces an account with a store purchase on its way (consent in the last 7 days; final review F10)', async () => {
    // consent_records are append-only: the age is given at insert.
    const consentFor = (userId: string, ageDays: number) =>
      h.db
        .insertInto('consent_records')
        .values({
          user_id: userId,
          type: 'immediate_start',
          text_key: 'checkout.immediate_start',
          text_version: 1,
          text_hash: Buffer.from('test'),
          locale: 'de',
          accepted: true,
          source: 'checkout',
          accepted_at: new Date(Date.now() - ageDays * DAY),
        })
        .execute();
    // E-mail first: consented on the paywall, the store sheet is open, no contract row yet.
    const buying = await customer('kauft-gerade@example.de');
    await consentFor(buying.id, 1);
    const p = await paidProvisional();
    expect((await secure(p.authorization, 'kauft-gerade@example.de')).json()).toMatchObject({
      outcome: 'joined_existing',
    });
    expect(await userRow(buying.id)).toBeDefined();

    // A consent older than 7 days is no purchase on its way: the account is empty as before.
    const old = await customer('alt-zugestimmt@example.de');
    await consentFor(old.id, 8);
    const q = await paidProvisional();
    expect((await secure(q.authorization, 'alt-zugestimmt@example.de')).json()).toEqual({
      outcome: 'replaced_empty',
    });
    expect(await userRow(old.id)).toBeUndefined();
  });

  it('E3 before the store sync: the new contract still links the immediate-start consent (final review F7)', async () => {
    const a = await customer('vorher@example.de');
    await h.db
      .insertInto('subscriptions')
      .values({ user_id: a.id, plan: 'standard', provider: 'stripe', status: 'expired' })
      .execute();
    // Consented and bought in the store, but „Konto sichern“ ran before the purchase was synced.
    const p = await provisionalSession(h);
    const prepared = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/store/prepare',
      headers: { authorization: p.authorization },
      payload: { platform: 'ios', immediateStartVersion: 1, termsVersion: 1 },
    });
    expect(prepared.statusCode).toBe(200);
    const consent = await h.db
      .selectFrom('consent_records')
      .select(['id', 'accepted_at'])
      .where('user_id', '=', p.userId)
      .where('type', '=', 'immediate_start')
      .executeTakeFirstOrThrow();
    expect((await secure(p.authorization, 'vorher@example.de')).json()).toMatchObject({
      outcome: 'joined_existing',
    });
    // The consent followed the merge to A.
    expect(
      (
        await h.db
          .selectFrom('consent_records')
          .select('user_id')
          .where('id', '=', consent.id)
          .executeTakeFirstOrThrow()
      ).user_id,
    ).toBe(a.id);

    await store().set(p.userId, subscriber(p.userId));
    await sync().sync(p.userId);
    const row = await h.db
      .selectFrom('subscriptions')
      .select(['immediate_start_consent_id', 'withdrawal_waiver_at'])
      .where('user_id', '=', p.userId)
      .executeTakeFirstOrThrow();
    expect(row.immediate_start_consent_id).toBe(consent.id);
    expect(row.withdrawal_waiver_at).toEqual(consent.accepted_at);
  });

  it('E3: joins an account with an ended contract', async () => {
    const a = await customer('stamm@example.de');
    await h.db
      .insertInto('subscriptions')
      .values({
        user_id: a.id,
        plan: 'standard',
        provider: 'stripe',
        status: 'expired',
        current_period_end: new Date(Date.now() - 30 * DAY),
      })
      .execute();
    const p = await paidProvisional();
    // A coupon reservation of P, and one of A for the same code (only one may stay reserved per account).
    const code = await h.db
      .insertInto('promo_codes')
      .values({
        code: 'ALEX25',
        kind: 'percent_off',
        value: 25,
        channel: 'store',
        tier_pct: 25,
        terms: ['year', 'lifetime'],
        max_redemptions: 100,
      })
      .returning('id')
      .executeTakeFirstOrThrow();
    const reservation = (userId: string) => ({
      promo_code_id: code.id,
      user_id: userId,
      term: 'year',
      platform: 'ios',
      expires_at: new Date(Date.now() + DAY),
    });
    await h.db
      .insertInto('promo_reservations')
      .values([reservation(p.userId), reservation(a.id)])
      .execute();
    const consentsOfP = await h.db
      .selectFrom('consent_records')
      .select('id')
      .where('user_id', '=', p.userId)
      .execute();
    expect(consentsOfP.length).toBeGreaterThan(0);

    const res = await secure(p.authorization, 'stamm@example.de');
    expect(res.statusCode).toBe(200);
    const body = res.json<{ outcome: string; token: string; expiresAt: string }>();
    expect(Object.keys(body).sort()).toEqual(['expiresAt', 'outcome', 'token']);
    expect(body.outcome).toBe('joined_existing');
    expect(body.token).toMatch(/^[A-Za-z0-9_-]{20,100}$/);
    expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(Date.now());

    // The provisional session is over; the new one is A's.
    expect((await me(p.authorization)).statusCode).toBe(401);
    expect((await me(`Bearer ${body.token}`)).json()).toMatchObject({
      id: a.id,
      email: 'stamm@example.de',
    });
    expect((await userRow(p.userId))!.merged_into).toBe(a.id);
    expect((await userRow(p.userId))!.email).toBeNull();
    const consents = await h.db
      .selectFrom('consent_records')
      .select(['id', 'user_id'])
      .where(
        'id',
        'in',
        consentsOfP.map((c) => c.id),
      )
      .execute();
    expect(consents.every((c) => c.user_id === a.id)).toBe(true);
    const reservations = await h.db
      .selectFrom('promo_reservations')
      .select(['user_id', 'status'])
      .execute();
    expect(reservations.map((r) => r.user_id)).toEqual([a.id, a.id]);
    expect(reservations.map((r) => r.status).sort()).toEqual(['released', 'reserved']);

    expect(await securedEvents()).toEqual([{ contractUserId: p.userId, accountId: a.id }]);
    expect((await auditOf('user.account_secured', p.userId))[0]!.meta).toEqual({
      outcome: 'joined_existing',
      mergedInto: a.id,
    });

    // The confirmation of P's contract goes to A's address, once.
    await runSecured();
    await runSecured();
    const mails = await confirmations();
    expect(mails.map((m) => m.to)).toEqual(['stamm@example.de']);
    expect(await confirmationRows()).toHaveLength(1);
  });

  it('an account whose only purchase waits on a merged provisional account is not empty', async () => {
    const a = await customer('wartet@example.de');
    const earlier = await paidProvisional();
    await h.db
      .updateTable('users')
      .set({ merged_into: a.id })
      .where('id', '=', earlier.userId)
      .execute();
    const p = await provisionalSession(h);
    expect((await secure(p.authorization, 'wartet@example.de')).json()).toMatchObject({
      outcome: 'joined_existing',
    });
    expect(await userRow(a.id)).toBeDefined();
    expect((await userRow(earlier.userId))!.merged_into).toBe(a.id);
  });

  it("an account that holds another account's store contract is not empty", async () => {
    const owner = await customer('inhaber@example.de');
    const holder = await customer('halter@example.de');
    await h.db
      .insertInto('subscriptions')
      .values({
        user_id: owner.id,
        plan: 'standard',
        provider: 'app_store',
        status: 'active',
        store_held_by: holder.id,
      })
      .execute();
    const p = await provisionalSession(h);
    expect((await secure(p.authorization, 'halter@example.de')).json()).toMatchObject({
      outcome: 'joined_existing',
    });
    expect(await userRow(holder.id)).toBeDefined();
  });

  it('an address created meanwhile (a sign-in request) decides once more', async () => {
    const p = await paidProvisional();
    expect((await request(p.authorization, 'dazwischen@example.de')).statusCode).toBe(202);
    const service = h.app.get(SecureAccountService);
    const internals = service as unknown as {
      attach: (trx: unknown, userId: string, email: string) => Promise<void>;
    };
    const original = internals.attach.bind(service);
    // Between the lookup (no account) and the update, a sign-in request creates the address and commits.
    const spy = vi.spyOn(internals, 'attach').mockImplementationOnce(async (trx, userId, email) => {
      await h.db.insertInto('users').values({ email, preferred_lang: 'de' }).execute();
      return original(trx, userId, email);
    });
    try {
      const res = await verify(p.authorization, await codeFor('dazwischen@example.de'));
      expect(res.json()).toEqual({ outcome: 'replaced_empty' });
      expect(spy).toHaveBeenCalledTimes(2);
    } finally {
      spy.mockRestore();
    }
    const owners = await h.db
      .selectFrom('users')
      .select('id')
      .where('email', '=', 'dazwischen@example.de')
      .execute();
    expect(owners).toEqual([{ id: p.userId }]);
    expect(await securedEvents()).toHaveLength(1);
  });

  it('a merged provisional account has no session even if one was never revoked', async () => {
    const a = await customer('ziel-konto@example.de');
    const p = await provisionalSession(h);
    await h.db.updateTable('users').set({ merged_into: a.id }).where('id', '=', p.userId).execute();
    expect((await me(p.authorization)).statusCode).toBe(401);
  });

  it('consent records stay append-only: the owner changes only along a merge', async () => {
    const a = await customer('anderes-konto@example.de');
    const p = await paidProvisional();
    const consent = await h.db
      .selectFrom('consent_records')
      .select('id')
      .where('user_id', '=', p.userId)
      .executeTakeFirstOrThrow();
    const move = (to: string) =>
      sql`UPDATE consent_records SET user_id = ${to} WHERE id = ${consent.id}`.execute(h.db);
    // Not merged: no move to another account.
    await expect(move(a.id)).rejects.toThrow(/append-only/);
    // Merged: the consent follows; its content never changes.
    await h.db.updateTable('users').set({ merged_into: a.id }).where('id', '=', p.userId).execute();
    await move(a.id);
    await expect(
      sql`UPDATE consent_records SET text_version = 99 WHERE id = ${consent.id}`.execute(h.db),
    ).rejects.toThrow(/append-only/);
    // Back to the provisional account is no merge either.
    await expect(move(p.userId)).rejects.toThrow(/append-only/);
    // Account deletion still sets the owner to NULL.
    await sql`UPDATE consent_records SET user_id = NULL WHERE id = ${consent.id}`.execute(h.db);

    // Only a merged PROVISIONAL account's consents move: one with an e-mail keeps its own.
    const q = await paidProvisional();
    const own = await h.db
      .selectFrom('consent_records')
      .select('id')
      .where('user_id', '=', q.userId)
      .executeTakeFirstOrThrow();
    await h.db
      .updateTable('users')
      .set({ email: 'hat-adresse@example.de', email_verified_at: new Date(), merged_into: a.id })
      .where('id', '=', q.userId)
      .execute();
    await expect(
      sql`UPDATE consent_records SET user_id = ${a.id} WHERE id = ${own.id}`.execute(h.db),
    ).rejects.toThrow(/append-only/);
  });

  it('refuses staff, suspended and pending-deletion addresses only after the code', async () => {
    await customer('team@parkshield.de', { kind: 'staff' });
    await customer('gesperrt@example.de', { status: 'suspended' });
    await customer('geht@example.de', { status: 'pending_deletion' });
    const p = await paidProvisional();
    for (const email of ['team@parkshield.de', 'gesperrt@example.de', 'geht@example.de']) {
      const asked = await request(p.authorization, email);
      expect(asked.statusCode).toBe(202);
      const res = await verify(p.authorization, await codeFor(email));
      expect(res.statusCode).toBe(400);
      expect(res.json()).toEqual({ error: 'email_unavailable' });
    }
    expect(await userRow(p.userId)).toMatchObject({ email: null, merged_into: null });
    expect(await securedEvents()).toEqual([]);
    // P can still secure with another address.
    expect((await secure(p.authorization, 'richtig@example.de')).json()).toEqual({
      outcome: 'attached',
    });
  });

  it('a pending complimentary grant waits while the paid contract exists', async () => {
    await setSetting(h, 'complimentary.enabled', true);
    await h.db
      .insertInto('complimentary_grants')
      .values({ email: 'gratis@example.de', category: 'friends_family', consent_confirmed: true })
      .execute();
    const p = await paidProvisional();
    expect((await secure(p.authorization, 'gratis@example.de')).json()).toEqual({
      outcome: 'attached',
    });
    await runSecured();
    const grant = await h.db
      .selectFrom('complimentary_grants')
      .select(['status', 'subscription_id'])
      .executeTakeFirstOrThrow();
    expect(grant).toEqual({ status: 'pending', subscription_id: null });
    const providers = await h.db
      .selectFrom('subscriptions')
      .select('provider')
      .where('user_id', '=', p.userId)
      .execute();
    expect(providers).toEqual([{ provider: 'app_store' }]);
  });

  it('E3: a pending grant of the joined account waits while the merged paid contract exists', async () => {
    await setSetting(h, 'complimentary.enabled', true);
    const a = await customer('eingeladen@example.de');
    await h.db
      .insertInto('subscriptions')
      .values({ user_id: a.id, plan: 'standard', provider: 'stripe', status: 'expired' })
      .execute();
    await h.db
      .insertInto('complimentary_grants')
      .values({
        email: 'eingeladen@example.de',
        category: 'friends_family',
        consent_confirmed: true,
      })
      .execute();
    const p = await paidProvisional();
    expect((await secure(p.authorization, 'eingeladen@example.de')).json()).toMatchObject({
      outcome: 'joined_existing',
    });
    await runSecured();
    const grant = await h.db
      .selectFrom('complimentary_grants')
      .select(['status'])
      .executeTakeFirstOrThrow();
    expect(grant.status).toBe('pending');
    const comp = await h.db
      .selectFrom('subscriptions')
      .select('id')
      .where('provider', '=', 'complimentary')
      .execute();
    expect(comp).toEqual([]);
  });
});
