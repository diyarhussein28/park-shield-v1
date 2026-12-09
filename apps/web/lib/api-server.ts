import 'server-only';
import { DEFAULT_LEGAL_CONTEXT, type DecalTemplate, type LegalContext } from '@parkshield/shared';
import { cookies, headers } from 'next/headers';

const API = process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000';

/** Server-side API call on behalf of the visitor (forwards their cookies; never cached). */
export async function serverApi<T>(path: string): Promise<{ status: number; data: T | null }> {
  const cookie = (await cookies()).toString();
  try {
    const res = await fetch(`${API}${path}`, {
      headers: cookie ? { cookie } : {},
      cache: 'no-store',
    });
    return { status: res.status, data: res.ok ? ((await res.json()) as T) : null };
  } catch {
    return { status: 503, data: null };
  }
}

/**
 * Runtime legal settings (renewal rule) for the AGB, the withdrawal policy and the checkout. Public and
 * cached for a few minutes; without the API (website preview) the default rule is shown.
 */
export async function legalContext(): Promise<LegalContext> {
  try {
    const res = await fetch(`${API}/v1/legal/context`, { next: { revalidate: 300 } });
    if (res.ok) return (await res.json()) as LegalContext;
  } catch {
    // fall through to the default
  }
  return DEFAULT_LEGAL_CONTEXT;
}

export interface PushDevice {
  id: string;
  platform: 'ios' | 'android' | 'desktop' | null;
  label: string | null;
  createdAt: string;
  lastOkAt: string | null;
}

export interface ChannelsOverview {
  email: { address: string };
  /** Browser push devices from before 2026-11-21; alerts no longer use web push. */
  push: { publicKey: string; devices: PushDevice[] };
  /** Devices of the native app (managed by the app: registered at sign-in, removed at sign-out). */
  app: {
    devices: {
      id: string;
      platform: 'ios' | 'android';
      appVersion: string | null;
      lastSeenAt: string;
    }[];
  };
  sms: { phone: string; verifiedAt: string; enabled: boolean } | null;
  /** Channels that can be set up right now (kill switches). */
  available: { sms: boolean };
}

export interface QuietRule {
  id: string;
  vehicleId: string | null;
  days: number[];
  start: string;
  end: string;
  urgentBypass: boolean;
}

export interface QuietHours {
  timezone: string;
  rules: QuietRule[];
}

export type VehicleModeKind = 'sensitive_spot' | 'short_stop';

export interface VehicleMode {
  mode: VehicleModeKind;
  startsAt: string;
  endsAt: string;
}

export interface Protection {
  percent: number;
  /** channel = app push set up, phone = mobile number verified (escalation SMS). */
  steps: { email: boolean; channel: boolean; phone: boolean; decal: boolean };
}

export interface HistoryAlert {
  id: string;
  vehicle: { id: string; nickname: string };
  type: { code: string; de: string; en: string };
  severity: string;
  isTest: boolean;
  status: string;
  ownerReply: 'coming' | 'in_30_min' | 'not_nearby' | null;
  createdAt: string;
  message: string | null;
  muted: 'quiet_hours' | 'sensitive_spot' | null;
  deliveries: { channel: string; status: string; reason: string | null }[];
  reported: boolean;
  canBlock: boolean;
  /** Protected Mode: free text of an unconfirmed sender, shown only on request. */
  hiddenContent: boolean;
  verifiedSender: boolean;
  /** Phase 2: photos that still exist and the alert's view page (valid 30 days). */
  photos?: { count: number; viewPath: string | null };
}

export interface VehicleProtection {
  active: boolean;
  source: 'auto' | 'manual' | null;
  activeUntil: string | null;
}

export interface DeliveryHelp {
  attempts: {
    alertId: string;
    at: string;
    nickname: string;
    type: { de: string; en: string };
    isTest: boolean;
    channel: string;
    status: string;
    reason: string | null;
  }[];
  setup: {
    pushDevices: number;
    pushFailing: number;
    appDevices: number;
    appFailing: number;
    sms: boolean;
    quietHours: number;
    decalTested: boolean;
    switchedOff: string[];
    smsUsage: { used: number; limit: number };
  };
}

export interface Usage {
  sms: { used: number; limit: number; capReached?: boolean };
}

/** GET /v1/me/profile: name and address, and the verified mobile number (required since 2026-11-21). */
export interface ProfileSummary {
  email: string;
  complete: boolean;
  newAccount: boolean;
  /** Masked, e.g. +49 151 ••• 89. */
  phone: string | null;
  phoneVerified: boolean;
}

/** GET /v1/vehicles/:id/print-options: both prices before the owner confirms. */
export interface PrintOptions {
  selfPrint: { priceCents: number };
  shipped: { priceCents: number; free: boolean; welcomePrint: boolean };
  /** What gets printed: the owner's vehicle label and design (docs/billing-unified.md §2). */
  personalization?: { label: string; labelValid: boolean; template: DecalTemplate; cta: string };
  /** The sign-up postal address, to prefill the confirmation step. */
  addressPrefill?: PostalAddressInput | null;
}

/** Shipping address as the order API takes it (Germany only). */
export interface PostalAddressInput {
  name: string;
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  country: 'DE';
}

/** Where the subscription was bought (docs/billing-unified.md). */
export type BillingProvider = 'stripe' | 'app_store' | 'play_store';
export type UnifiedStatus =
  'ACTIVE' | 'CANCEL_SCHEDULED' | 'BILLING_ISSUE' | 'PAUSED' | 'EXPIRED' | 'REFUNDED' | 'WITHDRAWN';

/** Google Play „Pause“ (GET /v1/billing/subscription → `paused`): no protection until the date. */
export interface PausedSubscription {
  provider: 'app_store' | 'play_store';
  pausedUntil: string;
  contractNo: string | null;
  managementUrl: string;
}

export interface Me {
  id?: string;
  email: string;
  preferredLang: 'de' | 'en';
  summaryFrequency: 'off' | 'weekly' | 'monthly';
  timezone: string;
}

export interface SubscriptionSummary {
  plan: 'standard';
  status: 'active' | 'past_due';
  contractNo: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: string | null;
  interval: 'year' | 'month';
  renewalMode: 'annual' | 'monthly_after_first_term';
  /** § 356a BGB: set while the contract can still be withdrawn. */
  withdrawalOpenUntil: string | null;
  provider?: BillingProvider;
  unifiedStatus?: UnifiedStatus;
  willRenew?: boolean;
  /** Store subscriptions: the store's subscription management page. */
  managementUrl?: string | null;
  stickerValueCents?: number;
  /** Store subscriptions: refunds and withdrawals go through Apple or Google. */
  refundRoute?: 'apple' | 'google' | null;
}

/** Tag lifecycle: assigned codes work as soon as the sticker is on the car. */
export type TokenStatus = 'in_stock' | 'assigned' | 'revoked';

export interface Vehicle {
  id: string;
  nickname: string;
  plate: string | null;
  makeModel: string | null;
  color: string | null;
  createdAt: string;
  decal: {
    tokenId: string;
    codeHint: string;
    status: TokenStatus;
    cta: string;
    template: DecalTemplate;
    activatedAt: string | null;
    lastTestAt: string | null;
    testWindowUntil: string | null;
  } | null;
}

export interface OrderSummary {
  id: string;
  status:
    | 'pending_payment'
    | 'paid'
    | 'in_production'
    | 'shipped'
    | 'delivered'
    | 'returned'
    | 'canceled'
    | 'refunded';
  included: boolean;
  trackingNumber: string | null;
  createdAt: string;
  product: string;
  vehicleId: string | null;
  nickname: string | null;
}

export interface InvoiceSummary {
  id: string;
  number: string;
  createdAt: string;
  totalCents: number;
  pdfUrl: string | null;
}

/** US-40: credit note (Gutschrift) for a refund. */
export interface CreditNote {
  id: string;
  number: string;
  kind: string;
  amountCents: number;
  createdAt: string;
}

export interface PublicCoupon {
  code: string;
  pct: number;
  terms: ('year' | 'lifetime')[];
}

/** The campaign lookup's result: the coupon, unknown / switched off, or the visitor's rate limit (429). */
export type CampaignLookup =
  { status: 'ok'; coupon: PublicCoupon } | { status: 'missing' } | { status: 'busy' };

/**
 * Campaign page of a store coupon: the public lookup, which counts one anonymous click per call. No
 * cookies are forwarded and nothing is cached, so every visit is counted (and a coupon switched off is
 * gone at once). The visitor's `x-forwarded-for` (set by Caddy) is passed on like the scanner page does:
 * the API trusts this server as a proxy and rate-limits the visitor's truncated IP, not this server's one
 * (otherwise every visitor shared one bucket, review C2). A 429 is `busy`, never "does not exist".
 */
export async function publicCoupon(code: string): Promise<CampaignLookup> {
  const forwarded = (await headers()).get('x-forwarded-for');
  try {
    const res = await fetch(`${API}/v1/promo/public/${encodeURIComponent(code)}`, {
      headers: forwardedHeaders(forwarded),
      cache: 'no-store',
    });
    if (res.ok) return { status: 'ok', coupon: (await res.json()) as PublicCoupon };
    return res.status === 429 ? { status: 'busy' } : { status: 'missing' };
  } catch {
    return { status: 'busy' };
  }
}

/** The headers a server-side call forwards for the visitor's rate limit (pure, exported for reuse). */
export function forwardedHeaders(forwarded: string | null): Record<string, string> {
  return forwarded ? { 'x-forwarded-for': forwarded } : {};
}
