import { DEMO_NICKNAME, DEMO_VEHICLE_ID } from '@parkshield/shared/demo';
import { lang } from './i18n';

/**
 * The demo data (design 2026-12-18): the same account for every visitor, as it looks right after
 * subscribing — the yearly plan, one car with its sticker (the free sticker already on its way), push
 * on, no SMS number, no alerts yet. The shapes are the real API answers (captured from the API on
 * 2026-12-18), so the real screens render them unchanged.
 */
const DAY = 86_400_000;
const at = (offsetDays: number) => new Date(Date.now() + offsetDays * DAY).toISOString();

const decal = () => ({
  tokenId: 'demo',
  codeHint: 'DEMO',
  status: 'assigned',
  cta: 'Kontaktieren Sie mich',
  template: 'classic',
  activatedAt: at(-2),
  lastTestAt: at(-2),
  testWindowUntil: null,
  serial: 'PS-000001',
  changeOver: null,
});

const vehicle = () => ({
  id: DEMO_VEHICLE_ID,
  nickname: DEMO_NICKNAME[lang()],
  plate: 'B-PS 2026',
  makeModel: null,
  color: null,
  createdAt: at(-2),
  decal: decal(),
});

const EMAIL = 'demo@park-shield.de';

const FIXTURES: Record<string, () => unknown> = {
  '/v1/me': () => ({
    id: '00000000-0000-4000-8000-0000000000de',
    email: EMAIL,
    customerNo: 'PS-DEMO',
    preferredLang: lang(),
    summaryFrequency: 'monthly',
    escalationMinutes: null,
    timezone: 'Europe/Berlin',
    passkeys: [],
  }),
  '/v1/me/profile': () => ({
    email: EMAIL,
    complete: true,
    newAccount: false,
    profile: {
      firstName: 'Alex',
      lastName: 'Muster',
      street: 'Musterstraße 1',
      postalCode: '10115',
      city: 'Berlin',
      country: 'DE',
      source: 'signup',
      completedAt: at(-2),
    },
    phone: null,
    phoneVerified: false,
  }),
  '/v1/me/usage': () => ({ sms: { used: 0, limit: 20, capReached: false } }),
  '/v1/me/protection': () => ({
    percent: 100,
    steps: { email: true, channel: true, phone: false, decal: true },
  }),
  '/v1/me/deliveries': () => ({
    attempts: [],
    setup: {
      pushDevices: 0,
      pushFailing: 0,
      appDevices: 1,
      appFailing: 0,
      sms: false,
      quietHours: 0,
      decalTested: true,
      switchedOff: [],
      smsUsage: { used: 0, limit: 20, capReached: false },
    },
  }),
  '/v1/billing/subscription': () => ({
    subscription: {
      plan: 'standard',
      lifetime: false,
      status: 'active',
      provider: 'stripe',
      unifiedStatus: 'ACTIVE',
      willRenew: true,
      managementUrl: null,
      stickerValueCents: 300,
      refundRoute: null,
      contractNo: 'PS-DEMO',
      complimentary: null,
      currentPeriodEnd: at(363),
      cancelAtPeriodEnd: false,
      canceledAt: null,
      interval: 'year',
      renewalMode: 'annual',
      withdrawalOpenUntil: at(12),
    },
    hadSubscription: true,
    paused: null,
    ended: null,
  }),
  '/v1/billing/invoices': () => ({ invoices: [] }),
  '/v1/billing/credit-notes': () => ({ creditNotes: [] }),
  '/v1/orders': () => ({
    orders: [
      {
        id: '00000000-0000-4000-8000-00000000003d',
        status: 'shipped',
        included: true,
        totalCents: 0,
        paidPrint: false,
        newCode: false,
        trackingNumber: null,
        createdAt: at(-2),
        shippedAt: at(-1),
        deliveredAt: null,
        product: 'uv_vinyl_sticker',
        vehicleId: DEMO_VEHICLE_ID,
        nickname: DEMO_NICKNAME[lang()],
      },
    ],
    includedAvailable: false,
    freeReplacements: 0,
    printPriceCents: 300,
  }),
  '/v1/vehicles': () => ({ vehicles: [vehicle()] }),
  [`/v1/vehicles/${DEMO_VEHICLE_ID}`]: vehicle,
  // „Bin gleich zurück“ stays off in the demo.
  [`/v1/vehicles/${DEMO_VEHICLE_ID}/status`]: () => ({ enabled: false, status: null }),
  [`/v1/vehicles/${DEMO_VEHICLE_ID}/print-options`]: () => ({
    selfPrint: { priceCents: 0 },
    shipped: { priceCents: 300, free: false, welcomePrint: false, stock: false },
    personalization: {
      label: DEMO_NICKNAME[lang()],
      labelValid: true,
      template: 'classic',
      cta: 'Kontaktieren Sie mich',
    },
    addressPrefill: null,
  }),
  [`/v1/vehicles/${DEMO_VEHICLE_ID}/protection`]: () => ({
    active: false,
    source: null,
    activeUntil: null,
  }),
  [`/v1/vehicles/${DEMO_VEHICLE_ID}/new-code`]: () => ({
    freeAvailable: false,
    paidAvailable: false,
    nextEligibleAt: at(8),
    lastIssuedAt: at(-2),
    cooldownDays: 10,
    priceCents: 300,
    freePerYear: 1,
    freeUsed: 0,
    hasActiveCode: true,
    reason: 'cooldown',
    firstLock: false,
  }),
  [`/v1/vehicles/${DEMO_VEHICLE_ID}/mode`]: () => ({ mode: null }),
  '/v1/quiet-hours': () => ({ timezone: 'Europe/Berlin', rules: [] }),
  '/v1/channels': () => ({
    order: ['native_push', 'webpush', 'email', 'sms'],
    email: { address: EMAIL },
    push: { publicKey: '', devices: [] },
    app: {
      devices: [
        {
          id: '00000000-0000-4000-8000-0000000000a1',
          platform: 'ios',
          appVersion: null,
          lastSeenAt: at(0),
        },
      ],
    },
    sms: null,
    available: { sms: true },
  }),
  // „Verlauf“ in the Warnungen tab: no history yet, as right after subscribing.
  '/v1/alerts': () => ({ alerts: [] }),
  '/v1/app/config': () => ({ lockAfterSeconds: 300, couponsEnabled: false }),
  '/v1/portal/documents': () => ({ welcomeLetter: false }),
};

/** The demo answer of a GET path (without its query), or undefined when the demo has none. */
export function demoFixture(path: string): unknown {
  const make = FIXTURES[path.split('?')[0]!];
  return make ? make() : undefined;
}
