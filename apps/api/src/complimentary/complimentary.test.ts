import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildOpsApp } from '../apps';
import { RenewalsService } from '../billing/renewals.service';
import { loadEnv } from '../config/env';
import { createLogger } from '../core/logger';
import { SettingsService } from '../core/settings.service';
import { CancellationsService } from '../legal/cancellations.service';
import { OverviewService } from '../ops/overview.service';
import { StaffService, type StaffContext } from '../ops/staff.service';
import { WelcomeLettersService } from '../letters/welcome-letters.service';
import {
  AUDIT_DIR,
  completeProfile,
  createHarness,
  lastMail,
  mailbox,
  requestLink,
  resetState,
  setSetting,
  signIn,
  subscribe,
  verifyPhone,
  type Harness,
  type Session,
} from '../test/harness';
import { ComplimentaryService } from './complimentary.service';

let h: Harness;
let ops: NestFastifyApplication;
let staff: StaffService;

beforeAll(async () => {
  h = await createHarness();
  const env = loadEnv({
    MAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: '',
    STRIPE_SECRET_KEY: '',
    TWILIO_ACCOUNT_SID: '',
    PRINT_PARTNER: '',
    AUDIT_BUCKET: '',
    AUDIT_BUCKET_DIR: AUDIT_DIR,
    ZAMMAD_TOKEN: '',
  });
  ops = await buildOpsApp(env, createLogger(env));
  await ops.init();
  await ops.getHttpAdapter().getInstance().ready();
  staff = ops.get(StaffService);
});
afterAll(async () => {
  await ops.close();
  await h.close();
});
/** Settings are cached per process: the ops app reads them anew after a change. */
async function enable(on: boolean) {
  await setSetting(h, 'complimentary.enabled', on);
  ops.get(SettingsService).invalidate();
}
beforeEach(async () => {
  await resetState(h);
  await enable(true);
});

type Staff = { userId: string; headers: Record<string, string> };
let staffNo = 0;
async function staffAs(roles: string[]): Promise<Staff> {
  const email = `${roles[0]}-${++staffNo}@parkshield.de`;
  const { userId } = await staff.invite(null, { email, name: `${roles[0]} ${staffNo}`, roles });
  const s = await staff.createSession(userId, 'Chrome · Windows');
  return {
    userId,
    headers: { cookie: `ps_ops_session=${s.token}; ps_ops_csrf=${s.csrf}`, 'x-csrf-token': s.csrf },
  };
}
const opsPost = (s: Staff, url: string, payload: unknown = {}) =>
  ops.inject({ method: 'POST', url, headers: s.headers, payload: payload as object });

const GRANT = { category: 'friends_family', endsAt: null, consentConfirmed: true };
const grant = (s: Staff, email: string, extra: Record<string, unknown> = {}) =>
  opsPost(s, '/ops/v1/complimentary', { ...GRANT, email, ...extra });

const pub = (s: Session, method: 'GET' | 'POST', url: string, payload?: unknown) =>
  h.app.inject({
    method,
    url,
    headers: s.headers,
    ...(payload ? { payload: payload as object } : {}),
  });
const summary = async (s: Session) =>
  (await pub(s, 'GET', '/v1/billing/subscription')).json().subscription;

async function userId(email: string): Promise<string> {
  return (
    await h.db.selectFrom('users').select('id').where('email', '=', email).executeTakeFirstOrThrow()
  ).id;
}
const liveRows = (uid: string) =>
  h.db
    .selectFrom('subscriptions')
    .select(['id', 'provider', 'status', 'interval', 'current_period_end'])
    .where('user_id', '=', uid)
    .where('status', 'in', ['active', 'past_due'])
    .execute();
const grantRow = (email: string) =>
  h.db
    .selectFrom('complimentary_grants')
    .selectAll()
    .where('email', '=', email)
    .orderBy('created_at', 'desc')
    .executeTakeFirstOrThrow();

const ADDRESS = {
  name: 'Jonas Beispiel',
  line1: 'Musterweg 1',
  postalCode: '50667',
  city: 'Köln',
  country: 'DE',
};

describe('complimentary access (docs/complimentary-access.md)', () => {
  it('an invited address gets the plan by signing up, without any payment', async () => {
    const admin = await staffAs(['admin']);
    const res = await grant(admin, 'Gast@Example.DE ');
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json()).toMatchObject({ status: 'pending' });
    expect((await grantRow('gast@example.de')).status).toBe('pending');

    const s = await signIn(h, 'gast@example.de');
    const uid = await userId('gast@example.de');
    const rows = await liveRows(uid);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ provider: 'complimentary', interval: 'lifetime' });
    expect(await summary(s)).toMatchObject({
      provider: 'complimentary',
      unifiedStatus: 'ACTIVE',
      complimentary: { until: null },
      willRenew: false,
      cancelAtPeriodEnd: false,
      withdrawalOpenUntil: null,
      refundRoute: null,
      managementUrl: null,
    });
    const g = await grantRow('gast@example.de');
    expect(g).toMatchObject({ status: 'active', user_id: uid });
    expect(g.claimed_at).not.toBeNull();

    // Sign-up stays a sign-up: name and address are asked as for a new customer.
    const me = (await pub(s, 'GET', '/v1/me/profile')).json();
    expect(me.newAccount).toBe(true);

    // Nothing to buy: checkout and the store purchase sheet are refused.
    await completeProfile(h, s);
    await verifyPhone(h, s);
    const checkout = await pub(s, 'POST', '/v1/billing/checkout', {
      plan: 'standard',
      immediateStart: true,
      immediateStartVersion: 1,
      termsVersion: 1,
    });
    expect(checkout.statusCode).toBe(409);
    expect(checkout.json().error).toBe('already_subscribed');
    const prepare = await pub(s, 'POST', '/v1/billing/store/prepare', {
      platform: 'ios',
      immediateStartVersion: 1,
      termsVersion: 1,
    });
    expect(prepare.statusCode).toBe(409);

    // Signing in again changes nothing (idempotent).
    await signIn(h, 'gast@example.de');
    expect(await liveRows(uid)).toHaveLength(1);
    const audit = await h.db
      .selectFrom('audit_logs')
      .select('action')
      .where('entity', '=', 'complimentary_grants')
      .where('entity_id', '=', g.id)
      .execute();
    expect(audit.map((a) => a.action).sort()).toEqual([
      'complimentary.claimed',
      'complimentary.granted',
    ]);
  });

  it('asking for a sign-in code alone never unlocks anything', async () => {
    const admin = await staffAs(['admin']);
    await grant(admin, 'ohne-code@example.de');
    await requestLink(h, 'ohne-code@example.de');
    const uid = await userId('ohne-code@example.de');
    expect(await liveRows(uid)).toHaveLength(0);
    expect((await grantRow('ohne-code@example.de')).status).toBe('pending');
    // A staff grant to an account that never proved its address waits for the sign-in too.
    expect((await grantRow('ohne-code@example.de')).user_id).toBeNull();
  });

  it('a verified account without a plan gets it at once; other addresses get nothing', async () => {
    const admin = await staffAs(['admin']);
    const s = await signIn(h, 'bestand@example.de');
    const other = await signIn(h, 'andere@example.de');
    const res = await grant(admin, 'bestand@example.de', {
      category: 'influencer',
      endsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
      note: 'Kooperation Dezember',
    });
    expect(res.statusCode, res.body).toBe(201);
    expect(res.json().status).toBe('active');
    const rows = await liveRows(await userId('bestand@example.de'));
    expect(rows[0]).toMatchObject({ provider: 'complimentary', interval: 'year' });
    expect((await summary(s)).complimentary.until).not.toBeNull();
    expect(await summary(other)).toBeNull();
  });

  it('refuses a person with a live paid plan and never touches that plan', async () => {
    const admin = await staffAs(['admin']);
    await subscribe(h, 'zahlt@example.de');
    const res = await grant(admin, 'zahlt@example.de');
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ error: 'paid_subscription_active', provider: 'stripe' });
    const rows = await liveRows(await userId('zahlt@example.de'));
    expect(rows).toHaveLength(1);
    expect(rows[0]!.provider).toBe('stripe');
    const grants = await h.db.selectFrom('complimentary_grants').select('id').execute();
    expect(grants).toHaveLength(0);
  });

  it('blocks duplicate grants, a missing consent, past dates and staff addresses', async () => {
    const admin = await staffAs(['admin']);
    expect((await grant(admin, 'doppelt@example.de')).statusCode).toBe(201);
    const again = await grant(admin, 'DOPPELT@example.de');
    expect(again.statusCode).toBe(409);
    expect(again.json().error).toBe('grant_exists');
    expect((await grant(admin, 'ohne-ok@example.de', { consentConfirmed: false })).statusCode).toBe(
      400,
    );
    expect(
      (await grant(admin, 'alt@example.de', { endsAt: '2020-01-01T00:00:00Z' })).statusCode,
    ).toBe(400);
    const staffMail = `admin-${staffNo}@parkshield.de`;
    expect((await grant(admin, staffMail)).json().error).toBe('staff_account');
  });

  it('only staff with complimentary.manage may grant; the list is an audited read', async () => {
    const support = await staffAs(['support']);
    expect((await grant(support, 'x@example.de')).statusCode).toBe(403);
    const admin = await staffAs(['admin']);
    await grant(admin, 'liste@example.de', { category: 'partner' });
    const list = await ops.inject({
      method: 'GET',
      url: '/ops/v1/complimentary?status=pending&q=liste',
      headers: admin.headers,
    });
    expect(list.statusCode, list.body).toBe(200);
    expect(list.json().grants).toHaveLength(1);
    expect(list.json().grants[0]).toMatchObject({
      email: 'liste@example.de',
      category: 'partner',
      hasAccount: false,
      freeDecalUsed: null,
    });
    expect(list.json().counts.pending).toBe(1);
    const read = await h.db
      .selectFrom('audit_logs')
      .select(['is_read', 'meta'])
      .where('action', '=', 'complimentary.list')
      .where('actor_id', '=', admin.userId)
      .executeTakeFirstOrThrow();
    expect(read.is_read).toBe(true);
    // The search text is personal data: never written into the audit log.
    expect(JSON.stringify(read.meta)).not.toContain('liste');
  });

  it('revoke ends the access at once; reactivate brings it back', async () => {
    const admin = await staffAs(['admin']);
    const created = await grant(admin, 'widerruf@example.de');
    const id = created.json().id as string;
    const s = await signIn(h, 'widerruf@example.de');
    const uid = await userId('widerruf@example.de');
    expect(await liveRows(uid)).toHaveLength(1);

    const revoked = await opsPost(admin, `/ops/v1/complimentary/${id}/revoke`, {
      reason: 'Test',
    });
    expect(revoked.statusCode, revoked.body).toBe(200);
    expect(await liveRows(uid)).toHaveLength(0);
    expect(await summary(s)).toBeNull();
    expect(
      (await pub(s, 'POST', '/v1/vehicles', { nickname: 'Rot', plate: 'K-RT 1' })).statusCode,
    ).toBe(403);
    // Revoking twice is harmless.
    expect((await opsPost(admin, `/ops/v1/complimentary/${id}/revoke`)).statusCode).toBe(200);

    const back = await opsPost(admin, `/ops/v1/complimentary/${id}/reactivate`, {
      endsAt: null,
    });
    expect(back.statusCode, back.body).toBe(200);
    expect(back.json().status).toBe('active');
    expect(await liveRows(uid)).toHaveLength(1);
    expect((await summary(s)).provider).toBe('complimentary');
  });

  it('limited access ends at its date; an unclaimed grant past its date is never claimed', async () => {
    const admin = await staffAs(['admin']);
    const soon = new Date(Date.now() + 86_400_000).toISOString();
    await grant(admin, 'befristet@example.de', { endsAt: soon });
    const s = await signIn(h, 'befristet@example.de');
    const uid = await userId('befristet@example.de');
    await sql`UPDATE subscriptions SET current_period_end = now() - interval '1 minute'
               WHERE user_id = ${uid}`.execute(h.db);
    const svc = h.app.get(ComplimentaryService);
    const swept = await svc.sweep();
    expect(swept.expired).toBe(2); // the contract and its grant
    expect(await liveRows(uid)).toHaveLength(0);
    expect((await grantRow('befristet@example.de')).status).toBe('expired');
    expect(await summary(s)).toBeNull();

    await grant(admin, 'zu-spaet@example.de', { endsAt: soon });
    await sql`UPDATE complimentary_grants SET ends_at = now() - interval '1 minute'
               WHERE email = 'zu-spaet@example.de'`.execute(h.db);
    await signIn(h, 'zu-spaet@example.de');
    expect(await liveRows(await userId('zu-spaet@example.de'))).toHaveLength(0);
    expect((await grantRow('zu-spaet@example.de')).status).toBe('expired');
  });

  it('switched off: no new grants and no claims, access already given stays', async () => {
    const admin = await staffAs(['admin']);
    await grant(admin, 'vorher@example.de');
    await signIn(h, 'vorher@example.de');
    await grant(admin, 'wartet@example.de');
    await enable(false);
    const refused = await grant(admin, 'neu@example.de');
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error).toBe('complimentary_disabled');
    await signIn(h, 'wartet@example.de');
    expect(await liveRows(await userId('wartet@example.de'))).toHaveLength(0);
    expect(await liveRows(await userId('vorher@example.de'))).toHaveLength(1);
  });

  it('parallel claims create one contract only', async () => {
    const admin = await staffAs(['admin']);
    await grant(admin, 'parallel@example.de');
    await requestLink(h, 'parallel@example.de');
    const uid = await userId('parallel@example.de');
    await h.db
      .updateTable('users')
      .set({ email_verified_at: sql`now()` })
      .where('id', '=', uid)
      .execute();
    const svc = h.app.get(ComplimentaryService);
    const results = await Promise.all([svc.claim(uid), svc.claim(uid), svc.claim(uid)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await liveRows(uid)).toHaveLength(1);
  });

  it('same decal rules as paid: the first printed decal is free once, the next one costs 3 €', async () => {
    const admin = await staffAs(['admin']);
    await grant(admin, 'aufkleber@example.de');
    const s = await signIn(h, 'aufkleber@example.de');
    await completeProfile(h, s);
    await verifyPhone(h, s);
    const v = (
      await pub(s, 'POST', '/v1/vehicles', { nickname: 'Der Blaue', plate: 'K-AB 1234' })
    ).json();
    const options = async () =>
      (await pub(s, 'GET', `/v1/vehicles/${v.id}/print-options`)).json().shipped;
    expect(await options()).toMatchObject({ priceCents: 0, free: true, welcomePrint: true });
    const first = await pub(s, 'POST', `/v1/vehicles/${v.id}/order-print`, {
      address: ADDRESS,
      personalizationConfirmed: true,
    });
    expect(first.statusCode, first.body).toBe(200);
    expect(first.json().free).toBe(true);
    // Used once per account, like for paying customers.
    expect(await options()).toMatchObject({ priceCents: 300, free: false });
    const second = await pub(s, 'POST', `/v1/vehicles/${v.id}/order-print`, {
      address: ADDRESS,
      personalizationConfirmed: true,
    });
    expect(second.statusCode, second.body).toBe(200);
    expect(second.json().free).toBe(false);
    expect(second.json().url).toContain('session');
  });

  it('billing paths leave it out: cancellation, renewal reminders, welcome letter, paid counts', async () => {
    const admin = await staffAs(['admin']);
    await grant(admin, 'ohne-vertrag@example.de', {
      endsAt: new Date(Date.now() + 10 * 86_400_000).toISOString(),
    });
    const s = await signIn(h, 'ohne-vertrag@example.de');
    const uid = await userId('ohne-vertrag@example.de');
    const cancel = await h.app.get(CancellationsService).submit({
      channel: 'portal',
      userId: uid,
      type: 'ordinary',
      locale: 'de',
      ipHash: null,
    });
    expect(cancel.matched).toBe(false);
    expect(await liveRows(uid)).toHaveLength(1);

    await h.app.get(RenewalsService).runAll();
    const reminders = await h.db
      .selectFrom('subscriptions')
      .select('renewal_reminded_for')
      .where('user_id', '=', uid)
      .executeTakeFirstOrThrow();
    expect(reminders.renewal_reminded_for).toBeNull();

    // Paid customers and complimentary access are counted apart on the dashboard.
    await subscribe(h, 'kunde@example.de');
    const overview = await ops.get(OverviewService).overview({
      userId: admin.userId,
      permissions: new Set(['customer.read_masked']),
    } as StaffContext);
    expect(overview.customers).toMatchObject({ activeSubscriptions: 1, complimentary: 1 });

    // The welcome letter comes with the first sticker order (2026-12-18), with „Gratiszugang · 0,00 €“.
    const car = await pub(s, 'POST', '/v1/vehicles', { nickname: 'Grün', plate: 'K-GR 1' });
    expect(await h.app.get(WelcomeLettersService).check(uid)).toBe('waiting');
    await pub(s, 'POST', `/v1/vehicles/${(car.json() as { id: string }).id}/order-print`, {
      personalizationConfirmed: true,
      address: {
        name: 'Gerd Grün',
        line1: 'Gartenweg 1',
        postalCode: '50667',
        city: 'Köln',
        country: 'DE',
      },
    });
    expect(await h.app.get(WelcomeLettersService).check(uid)).toBe('created');
  });

  it('e-mails: invitation, activation, resend, end, reminder and expiry; never a contract mail', async () => {
    const admin = await staffAs(['admin']);
    const svc = h.app.get(ComplimentaryService);
    const mails = async (to: string) =>
      (await mailbox(h)).filter((m) => m.to === to).map((m) => m.tag);

    const created = await grant(admin, 'post@example.de', {
      endsAt: new Date(Date.now() + 5 * 86_400_000).toISOString(),
    });
    const id = created.json().id as string;
    expect(await mails('post@example.de')).toEqual(['complimentary_invite']);
    const invite = await lastMail(h, 'complimentary_invite');
    expect(invite?.text).toContain('post@example.de');
    expect(invite?.text).toContain('0,00 €');
    expect((await opsPost(admin, `/ops/v1/complimentary/${id}/resend`)).statusCode).toBe(200);
    expect((await grantRow('post@example.de')).invite_count).toBe(2);

    await signIn(h, 'post@example.de');
    expect(await mails('post@example.de')).toContain('complimentary_active');
    // Resending makes no sense once claimed.
    expect((await opsPost(admin, `/ops/v1/complimentary/${id}/resend`)).statusCode).toBe(409);

    // 5 days left: the reminder goes out once.
    expect((await svc.sweep()).reminded).toBe(1);
    expect((await svc.sweep()).reminded).toBe(0);
    expect(
      (await mails('post@example.de')).filter((t) => t === 'complimentary_expiring'),
    ).toHaveLength(1);

    const uid = await userId('post@example.de');
    await sql`UPDATE subscriptions SET current_period_end = now() - interval '1 minute'
               WHERE user_id = ${uid}`.execute(h.db);
    await sql`UPDATE complimentary_grants SET ends_at = now() - interval '1 minute'
               WHERE id = ${id}`.execute(h.db);
    await svc.sweep();
    expect(await mails('post@example.de')).toContain('complimentary_expired');

    // Ending an active access tells the person; ending an unclaimed invitation sends nothing.
    await grant(admin, 'ende@example.de');
    const ende = (await grantRow('ende@example.de')).id;
    await signIn(h, 'ende@example.de');
    await opsPost(admin, `/ops/v1/complimentary/${ende}/revoke`);
    expect(await mails('ende@example.de')).toContain('complimentary_revoked');
    await grant(admin, 'offen@example.de');
    const offen = (await grantRow('offen@example.de')).id;
    await opsPost(admin, `/ops/v1/complimentary/${offen}/revoke`);
    expect(await mails('offen@example.de')).toEqual(['complimentary_invite']);

    // Nothing that belongs to a paid contract.
    const all = (await mailbox(h)).map((m) => m.tag);
    for (const tag of ['contract_confirmation', 'renewal_reminder', 'payment_notification'])
      expect(all).not.toContain(tag);
  });
});
