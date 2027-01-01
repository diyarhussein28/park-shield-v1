import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { WelcomePrintReminderService } from '../orders/welcome-print-reminder.service';
import { STORE_BILLING, type StoreSubscriber } from '../providers/ports';
import { type FakeStore, parseSubscriber } from '../providers/revenuecat';
import {
  completeProfile,
  createHarness,
  linkSmsDirect,
  mailbox,
  registerAppDevice,
  resetState,
  setSetting,
  signIn,
  type Harness,
} from '../test/harness';
import {
  isPaidPeriod,
  StoreSyncService,
  TRIAL_PAID_TOPIC,
  type SyncHint,
} from './store-sync.service';
import { TokensService } from '../vehicles/tokens.service';
import { SettingsService } from '../core/settings.service';
import { MailService } from '../mail/mail.service';
import { APP_PUSH } from '../providers/ports';
import { BillingService } from './billing.service';
import { TrialsService } from './trials.service';

const DAY = 86_400_000;
const ADDRESS = {
  name: 'Mara Muster',
  line1: 'Musterweg 1',
  postalCode: '50667',
  city: 'Köln',
  country: 'DE',
};
let h: Harness;
let start = new Date();
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(async () => {
  start = new Date(Date.now() - 60_000);
  await resetState(h);
});

const store = () => h.app.get<FakeStore>(STORE_BILLING);
const sync = (userId: string, hint?: SyncHint) => h.app.get(StoreSyncService).sync(userId, hint);

const trial = (userId: string, over: Partial<StoreSubscriber> = {}): StoreSubscriber => ({
  appUserId: userId,
  store: 'play_store',
  productId: 'parkshield_monthly',
  transactionId: 'GPA.1',
  originalPurchaseAt: start,
  periodStart: start,
  periodEnd: new Date(start.getTime() + 7 * DAY),
  willRenew: true,
  interval: 'month',
  trial: true,
  billingIssueAt: null,
  refundedAt: null,
  managementUrl: null,
  sandbox: true,
  priceCents: 0,
  ...over,
});
const paid = (userId: string, over: Partial<StoreSubscriber> = {}) =>
  trial(userId, {
    trial: false,
    priceCents: 199,
    transactionId: 'GPA.1..0',
    periodStart: new Date(start.getTime() + 7 * DAY),
    periodEnd: new Date(start.getTime() + 37 * DAY),
    ...over,
  });

/** Worker-only services, built on the test app's providers. */
const trials = () =>
  new TrialsService(
    h.db,
    h.env,
    h.app.get(SettingsService),
    h.app.get(MailService),
    h.app.get(BillingService),
    h.app.get(APP_PUSH),
  );

async function owner(email = 'trial@example.de') {
  const s = await signIn(h, email);
  await completeProfile(h, s);
  await linkSmsDirect(h, email);
  const get = async (url: string) =>
    (await h.app.inject({ method: 'GET', url, headers: { cookie: s.cookie } })).json();
  const post = (url: string, payload: object) =>
    h.app.inject({ method: 'POST', url, headers: s.headers, payload });
  return { s, userId: (await get('/v1/me')).id as string, get, post };
}
type Owner = Awaited<ReturnType<typeof owner>>;

async function startTrial(o: Owner, over: Partial<StoreSubscriber> = {}) {
  await store().set(o.userId, trial(o.userId, over));
  await sync(o.userId, { type: 'INITIAL_PURCHASE', eventId: 'e1' });
}
async function pay(o: Owner, over: Partial<StoreSubscriber> = {}) {
  await store().set(o.userId, paid(o.userId, over));
  await sync(o.userId, { type: 'RENEWAL', eventId: 'e2' });
}
async function addCar(o: Owner): Promise<string> {
  const r = await o.post('/v1/vehicles', { nickname: 'Golf', plate: 'K-PS 123' });
  expect(r.statusCode).toBeLessThan(300);
  return r.json().id;
}
const order = (o: Owner, id: string) =>
  o.post(`/v1/vehicles/${id}/order-print`, { address: ADDRESS, personalizationConfirmed: true });
const row = () => h.db.selectFrom('subscriptions').selectAll().executeTakeFirstOrThrow();
const payments = () => h.db.selectFrom('payment_notifications').selectAll().execute();
const pushes = async () =>
  (
    await h.db
      .selectFrom('outbox_events')
      .selectAll()
      .where('topic', '=', TRIAL_PAID_TOPIC)
      .execute()
  ).length;

/** In-house stickers on hand (`stock.assign_range`), as ops creates them. */
async function stock(): Promise<void> {
  await h.db.transaction().execute(async (trx) => {
    const b = await trx
      .insertInto('token_batches')
      .values({ kind: 'inhouse_nfc', chip: 'NTAG215', quantity: 3 } as never)
      .returning('id')
      .executeTakeFirstOrThrow();
    await h.app.get(TokensService).issueStock(trx, b.id, 3);
  });
  await setSetting(h, 'fulfillment.mode', 'from_stock');
  await setSetting(h, 'stock.assign_range', { from: 1, to: 9_999_999 });
}

describe('what counts as a payment', () => {
  const base = trial('u', { trial: false, priceCents: 199 });
  it.each([
    ['a charged period', {}, true],
    ['a price the store reported in another currency', { priceCents: null }, true],
    ['the trial', { trial: true, priceCents: 0 }, false],
    ['the trial without a price', { trial: true, priceCents: null }, false],
    ['a zero price', { priceCents: 0 }, false],
    ['a failed charge', { billingIssueAt: new Date() }, false],
    ['a refund', { refundedAt: new Date() }, false],
  ])('%s', (_n, over, want) => expect(isPaidPeriod({ ...base, ...over })).toBe(want));

  it('reads the trial and the month from RevenueCat, never from dates', () => {
    const body = (product: string, period_type?: string) => ({
      subscriber: {
        entitlements: {
          pro: { product_identifier: product, expires_date: '2027-01-08T00:00:00Z' },
        },
        subscriptions: {
          [product]: {
            expires_date: '2027-01-08T00:00:00Z',
            purchase_date: '2027-01-01T00:00:00Z',
            original_purchase_date: '2027-01-01T00:00:00Z',
            store: 'play_store',
            is_sandbox: true,
            unsubscribe_detected_at: null,
            billing_issues_detected_at: null,
            ...(period_type ? { period_type } : {}),
          },
        },
        management_url: null,
      },
    });
    const parse = (p: string, t?: string) => parseSubscriber('u', body(p, t), 'pro');
    expect(parse('parkshield_monthly', 'trial')).toMatchObject({ trial: true, interval: 'month' });
    expect(parse('parkshield_monthly:monthly', 'normal')).toMatchObject({
      trial: false,
      interval: 'month',
    });
    expect(parse('parkshield_yearly', 'intro')).toMatchObject({ trial: false, interval: 'year' });
    expect(parse('parkshield_yearly')).toMatchObject({ trial: false, interval: 'year' });
  });
});

describe('the free trial', () => {
  it('protects at once, sells no sticker, reports no payment', async () => {
    const o = await owner();
    await startTrial(o);
    expect((await o.get('/v1/billing/subscription')).subscription).toMatchObject({
      status: 'active',
      interval: 'month',
      trialEndsAt: trial(o.userId).periodEnd.toISOString(),
    });
    const car = await addCar(o);
    expect((await o.get(`/v1/vehicles/${car}`)).decal).toBeTruthy();
    expect((await o.get('/v1/orders')).includedAvailable).toBe(false);
    expect((await o.get(`/v1/vehicles/${car}/print-options`)).shipped).toMatchObject({
      trial: true,
      welcomePrint: false,
    });
    const r = await order(o, car);
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ error: 'trial_active' });
    const paidCode = await o.post(`/v1/vehicles/${car}/new-code/order`, {
      address: ADDRESS,
      personalizationConfirmed: true,
    });
    expect(paidCode.json()).toMatchObject({ error: 'trial_active' });
    expect(await h.db.selectFrom('decal_orders').select('id').execute()).toHaveLength(0);
    expect(await payments()).toHaveLength(0);
    expect(await pushes()).toBe(0);
  });

  it('the confirmation names the trial, the first payment and the monthly price', async () => {
    const o = await owner();
    await startTrial(o);
    const mail = (await mailbox(h)).find((m) => m.tag === 'contract_confirmation')!;
    expect(mail.text).toContain('Kostenlose Testphase');
    expect(mail.text.replace(/\s/g, ' ')).toContain('1,99 € pro Monat');
    expect(mail.text).toContain('Der Vertrag läuft einen Monat');
    expect(mail.text).not.toContain('12 Monate');
  });

  it('takes no sticker from the stock, before or after a new code', async () => {
    await stock();
    const o = await owner();
    await startTrial(o);
    await addCar(o);
    const used = await h.db
      .selectFrom('qr_tokens')
      .select('serial_no')
      .where('vehicle_id', 'is not', null)
      .execute();
    expect(used).toEqual([{ serial_no: null }]);
    const free = await h.db
      .selectFrom('qr_tokens')
      .select('id')
      .where('status', '=', 'in_stock')
      .execute();
    expect(free).toHaveLength(3);
  });

  it('a contract without a trial still gets its sticker from the stock', async () => {
    await stock();
    const o = await owner();
    await store().set(o.userId, paid(o.userId, { periodStart: start }));
    await sync(o.userId);
    await addCar(o);
    const used = await h.db
      .selectFrom('qr_tokens')
      .select('serial_no')
      .where('vehicle_id', 'is not', null)
      .executeTakeFirstOrThrow();
    expect(used.serial_no).not.toBeNull();
    expect((await row()).trial_ends_at).toBeNull();
    expect(await payments()).toHaveLength(1);
  });
});

describe('the first payment', () => {
  it('opens the free order once, also when the event comes twice', async () => {
    const o = await owner();
    await startTrial(o);
    const car = await addCar(o);
    await pay(o);
    await pay(o);
    await sync(o.userId);
    expect((await row()).first_paid_at).not.toBeNull();
    const p = await payments();
    expect(p).toHaveLength(1);
    expect(p[0]).toMatchObject({ kind: 'subscription', amount_cents: 199 });
    expect(await pushes()).toBe(1);
    expect((await o.get('/v1/billing/subscription')).subscription.trialEndsAt).toBeNull();
    expect((await o.get('/v1/orders')).includedAvailable).toBe(true);
    const [a, b] = await Promise.all([order(o, car), order(o, car)]);
    expect([a.json().free, b.json().free].sort()).toEqual([false, true]);
  });

  it('two syncs at the same moment report one payment', async () => {
    const o = await owner();
    await startTrial(o);
    await store().set(o.userId, paid(o.userId));
    await Promise.all([1, 2, 3].map(() => sync(o.userId, { type: 'RENEWAL', eventId: 'e2' })));
    expect(await payments()).toHaveLength(1);
    expect(await pushes()).toBe(1);
  });

  it('the trial code keeps working after the payment', async () => {
    const o = await owner();
    await startTrial(o);
    const car = await addCar(o);
    const before = (await o.get(`/v1/vehicles/${car}`)).decal.tokenId;
    await pay(o);
    expect((await o.get(`/v1/vehicles/${car}`)).decal.tokenId).toBe(before);
  });

  it('a second month is a renewal', async () => {
    const o = await owner();
    await startTrial(o);
    await pay(o);
    await store().set(
      o.userId,
      paid(o.userId, {
        periodStart: new Date(start.getTime() + 37 * DAY),
        periodEnd: new Date(start.getTime() + 67 * DAY),
      }),
    );
    await sync(o.userId, { type: 'RENEWAL', eventId: 'e3' });
    expect((await payments()).map((p) => p.kind).sort()).toEqual(['renewal', 'subscription']);
    expect(await pushes()).toBe(1);
  });

  it('a failed charge after the trial opens nothing until it is paid', async () => {
    const o = await owner();
    await startTrial(o);
    await pay(o, { billingIssueAt: new Date() });
    expect(await row()).toMatchObject({ status: 'past_due', first_paid_at: null });
    expect((await o.get('/v1/orders')).includedAvailable).toBe(false);
    await pay(o);
    expect((await row()).first_paid_at).not.toBeNull();
    expect(await payments()).toHaveLength(1);
  });

  it('a refund after the payment ends the protection', async () => {
    const o = await owner();
    await startTrial(o);
    await pay(o);
    await pay(o, { refundedAt: new Date() });
    expect(await row()).toMatchObject({ status: 'expired' });
    expect((await o.get('/v1/orders')).includedAvailable).toBe(false);
  });

  it('a trial that was cancelled ends without a payment, and coming back later pays once', async () => {
    const o = await owner();
    await startTrial(o, { willRenew: false });
    const past = new Date(Date.now() - 1000);
    await store().set(o.userId, trial(o.userId, { willRenew: false, periodEnd: past }));
    await sync(o.userId, { type: 'EXPIRATION', eventId: 'e4' });
    expect(await row()).toMatchObject({ status: 'expired', first_paid_at: null });
    await pay(o);
    expect(await row()).toMatchObject({ status: 'active' });
    expect(await payments()).toHaveLength(1);
  });

  it('no second free sticker after cancelling and a new trial', async () => {
    const o = await owner();
    await h.db.updateTable('users').set({ free_welcome_print_used: true }).execute();
    await startTrial(o);
    await pay(o);
    expect((await o.get('/v1/orders')).includedAvailable).toBe(false);
    await registerAppDevice(h, 'trial@example.de');
    await trials().stickerAvailable(o.userId);
    expect((await mailbox(h)).filter((m) => m.text?.includes('jetzt verfügbar'))).toHaveLength(0);
  });
});

describe('a store refund and the free sticker', () => {
  const orders = () =>
    h.db
      .selectFrom('decal_orders')
      .select(['status', 'canceled_at', 'total_gross_cents'])
      .orderBy('created_at')
      .execute();
  const refund = (o: Owner) =>
    store()
      .set(o.userId, paid(o.userId, { refundedAt: new Date() }))
      .then(() =>
        sync(o.userId, { type: 'CANCELLATION', eventId: 'rf', cancelReason: 'CUSTOMER_SUPPORT' }),
      );
  async function ordered() {
    const o = await owner();
    await startTrial(o);
    const car = await addCar(o);
    await pay(o);
    expect((await order(o, car)).json().free).toBe(true);
    return { o, car };
  }

  it('cancels the order that is not packed yet', async () => {
    const { o } = await ordered();
    await refund(o);
    expect(await orders()).toMatchObject([{ status: 'canceled', canceled_at: expect.any(Date) }]);
  });

  it('gives the free sticker back for a later payment, once', async () => {
    const { o, car } = await ordered();
    await refund(o);
    await refund(o);
    expect((await o.get('/v1/orders')).includedAvailable).toBe(false);
    await store().set(
      o.userId,
      paid(o.userId, { transactionId: 'GPA.2', originalPurchaseAt: new Date() }),
    );
    await sync(o.userId, { type: 'INITIAL_PURCHASE', eventId: 'e9' });
    expect((await order(o, car)).json().free).toBe(true);
    expect((await o.get('/v1/orders')).includedAvailable).toBe(false);
  });

  it('gives a replacement granted by ops back as a replacement', async () => {
    const o = await owner();
    await h.db
      .updateTable('users')
      .set({ free_welcome_print_used: true, free_replacements: 1 })
      .execute();
    await startTrial(o);
    const car = await addCar(o);
    await pay(o);
    expect((await order(o, car)).json().free).toBe(true);
    await refund(o);
    expect(await orders()).toMatchObject([{ status: 'canceled' }]);
    expect(
      await h.db
        .selectFrom('users')
        .select(['free_welcome_print_used', 'free_replacements'])
        .executeTakeFirstOrThrow(),
    ).toEqual({ free_welcome_print_used: true, free_replacements: 1 });
  });

  it.each(['in_production', 'packed', 'shipped'] as const)(
    'leaves an order that is already %s',
    async (status) => {
      const { o } = await ordered();
      await h.db.updateTable('decal_orders').set({ status }).execute();
      await refund(o);
      expect(await orders()).toMatchObject([{ status, canceled_at: null }]);
      expect(
        await h.db.selectFrom('users').select('free_welcome_print_used').executeTakeFirstOrThrow(),
      ).toEqual({ free_welcome_print_used: true });
    },
  );

  it('leaves a sticker the customer paid for', async () => {
    const { o } = await ordered();
    await h.db
      .updateTable('decal_orders')
      .set({ total_gross_cents: 300, paid_print: true, included_in_plan: false })
      .execute();
    await refund(o);
    expect(await orders()).toMatchObject([{ status: 'paid', canceled_at: null }]);
  });

  it('leaves the order while another contract is live', async () => {
    const { o } = await ordered();
    // One live contract per account: the store's month is over, another contract protects now.
    await h.db.updateTable('subscriptions').set({ status: 'expired' }).execute();
    await h.db
      .insertInto('subscriptions')
      .values({
        user_id: o.userId,
        plan: 'standard',
        interval: 'lifetime',
        provider: 'complimentary',
        status: 'active',
      } as never)
      .execute();
    await refund(o);
    expect(await orders()).toMatchObject([{ status: 'paid', canceled_at: null }]);
  });
});

describe('the trial reminder', () => {
  const nearEnd = {
    periodEnd: new Date(Date.now() + 1.5 * DAY),
    periodStart: new Date(Date.now() - 5.5 * DAY),
  };
  const remind = () => trials().remind();

  it('once, with the price and the date', async () => {
    const o = await owner();
    await startTrial(o, nearEnd);
    expect(await remind()).toBe(1);
    expect(await remind()).toBe(0);
    const mail = (await mailbox(h)).filter((m) => m.tag === 'trial_ending');
    expect(mail).toHaveLength(1);
    expect(mail[0]!.text.replace(/\s/g, ' ')).toContain('1,99 € pro Monat');
    expect(mail[0]!.text).toContain('Google Play');
  });

  it.each([
    ['too early', {}],
    ['cancelled', { ...nearEnd, willRenew: false }],
    ['a store sandbox trial of minutes', { periodEnd: new Date(Date.now() + 180_000) }],
  ])('not when %s', async (_n, over) => {
    const o = await owner();
    await startTrial(o, over);
    expect(await remind()).toBe(0);
  });

  it('the sticker reminder counts from the payment, not from the trial', async () => {
    const o = await owner();
    await startTrial(o);
    await h.db
      .updateTable('subscriptions')
      .set({ created_at: sql`now() - interval '6 days'` })
      .execute();
    const sweep = () => new WelcomePrintReminderService(h.db, h.app.get(APP_PUSH)).sweep();
    expect(await sweep()).toBe(0);
    await pay(o);
    expect(await sweep()).toBe(0);
    await h.db
      .updateTable('subscriptions')
      .set({ first_paid_at: sql`now() - interval '25 hours'` })
      .execute();
    expect(await sweep()).toBe(1);
  });
});

it('the app learns what to offer; both switches are off by default', async () => {
  const o = await owner();
  const mode = () => o.get('/v1/app/config');
  expect(await mode()).toMatchObject({ monthlyEnabled: false, trialEnabled: false });
  await setSetting(h, 'plans.monthly_enabled', true);
  await setSetting(h, 'trial.enabled', true);
  expect(await mode()).toMatchObject({ monthlyEnabled: true, trialEnabled: true });
});
