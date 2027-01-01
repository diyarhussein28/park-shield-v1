export const MAILER = Symbol('MAILER');
export const CAPTCHA = Symbol('CAPTCHA');
export const PAYMENTS = Symbol('PAYMENTS');
export const PRINT = Symbol('PRINT');
export const PUSH = Symbol('PUSH');
export const APP_PUSH = Symbol('APP_PUSH');
export const SMS = Symbol('SMS');
export const AUDIT_BUCKET = Symbol('AUDIT_BUCKET');
export const SUPPORT_DESK = Symbol('SUPPORT_DESK');
export const STORE_BILLING = Symbol('STORE_BILLING');

/**
 * Write-once object storage for the audit stream (AD-17): S3 with Object Lock in COMPLIANCE mode.
 * `put` never replaces an object: the same content again is "exists", different content an error.
 */
export interface AuditBucket {
  put(key: string, body: Buffer, retainUntil: Date): Promise<'created' | 'exists'>;
  get(key: string): Promise<Buffer | null>;
  list(prefix: string): Promise<string[]>;
}

export interface SupportTicket {
  email: string;
  name: string | null;
  subject: string;
  body: string;
  /** e.g. "plus" for the 48 h reply promise, the topic, "signed_in". */
  tags: string[];
  locale: 'de' | 'en';
  /**
   * What the support e-mail shows (2026-11-22): exactly these fields and no other personal data.
   * Customer and contract number only when signed in.
   */
  fields: {
    topic: string;
    /** Free subject the customer typed (in-app contact form); the web form has only the topic. */
    subject?: string | null;
    message: string;
    customerNo: string | null;
    contractNo: string | null;
    /** App or website version that sent the form. */
    client: string;
    at: Date;
  };
}

/** Zammad is the only ticket store (AD-20): the contact form creates the ticket there directly. */
export interface SupportDesk {
  createTicket(ticket: SupportTicket): Promise<{ number: string }>;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

/** Web Push via VAPID (no provider account). Returns the push service's HTTP status. */
export interface PushSender {
  send(
    target: PushTarget,
    payload: string,
    opts: { ttlSeconds: number; urgency: 'normal' | 'high' },
  ): Promise<{ statusCode: number }>;
}

/**
 * One push to the native app (FCM; iOS through APNs). Privacy: only a generic text and ids. Never the
 * scanner's message, a photo, the licence plate or a name: the app loads the details from our API.
 */
export interface AppPushMessage {
  /** FCM registration token of one device. */
  token: string;
  title: string;
  body: string;
  /** String values only (FCM): alertId, type, kind. */
  data: Record<string, string>;
  /** iOS notification category / Android click action that carries the "Ich komme" action button. */
  category?: string;
  /** High priority on Android, time-sensitive on iOS. */
  urgent: boolean;
  ttlSeconds: number;
  /** A reminder replaces the first notification of the same alert. */
  collapseKey?: string;
  /** The app icon badge: alerts not opened yet (also right while the app is closed). */
  badge?: number;
  /**
   * A data-only push without a visible notification (title and body are ignored): the app refreshes a
   * screen, e.g. when „Bin gleich zurück“ ended. iOS: background push (content-available).
   */
  silent?: boolean;
  /**
   * Our own alert sound (design 2026-12-15 §B): Android channel `alerts_v2`, file `ps_alert`. Only for
   * app builds that bundle it (the dispatcher checks the device's app version).
   */
  sound?: 'alert' | 'alarm';
}

export type AppPushResult =
  { ok: true; messageId: string } | { ok: false; invalidToken: boolean; error: string };

export interface AppPushSender {
  send(msg: AppPushMessage): Promise<AppPushResult>;
}

/** Plain-text SMS through Twilio (NT-07). SMS has no buttons: replies go through the link in the text. */
export interface SmsSender {
  send(input: {
    /** E.164 with the leading "+" */
    to: string;
    body: string;
    /** Template name for the dev inbox and logs; never personal data. */
    tag: string;
  }): Promise<{ messageId: string }>;
}

export interface ShippingAddress {
  name: string;
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  country: 'DE';
}

/** A postal address as the payment provider stores it (any country). */
export interface PostalAddress {
  name: string;
  line1: string;
  line2?: string;
  postalCode: string;
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
}

export interface PrintJob {
  orderId: string;
  product: 'uv_vinyl_sticker' | 'a6_dashboard_card' | 'nfc_vinyl_sticker';
  quantity: number;
  /** Print-ready PDF: CMYK, 3 mm bleed. */
  pdf: Buffer;
  address: ShippingAddress;
}

/** Print-and-ship partner (API or daily SFTP drop, chosen in Phase 0). */
export interface PrintPartner {
  submit(job: PrintJob): Promise<{ reference: string }>;
}

/** A file attached to an e-mail (e.g. the PDF „Vertragsbestätigung“). */
export interface MailAttachment {
  filename: string;
  contentType: string;
  content: Buffer;
}

export interface OutgoingMail {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Template name; used for provider tagging and the dev inbox, never contains personal data. */
  tag: string;
  /** Where a reply goes (support mails: the customer). */
  replyTo?: string;
  attachments?: MailAttachment[];
}

export interface Mailer {
  send(mail: OutgoingMail): Promise<void>;
}

export interface Captcha {
  verify(solution: string | undefined): Promise<boolean>;
}

/** The single all-inclusive plan (owner decision 2026-11-21). */
export type PaidPlan = 'standard';

export interface CheckoutRequest {
  customerId: string;
  plan: PaidPlan;
  /** Shown on the subscription and its invoices (price breakdown incl. the sticker value). */
  description?: string;
  locale: 'de' | 'en';
  stripeCouponId?: string | null;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  /**
   * The yearly gross price the customer was shown (cents). The adapter refuses the checkout when the
   * provider's price differs, so nobody is charged another amount than displayed (PAngV).
   */
  expectedAmountCents?: number;
}

/** Error code when the configured provider price and the displayed price differ. */
export const PRICE_MISMATCH = 'price_mismatch';

/** One-time purchase (replacement decal, add-ons). Amount is gross, VAT included. */
export interface PaymentCheckoutRequest {
  customerId: string;
  amountCents: number;
  description: string;
  locale: 'de' | 'en';
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
}

export interface Invoice {
  id: string;
  number: string;
  createdAt: Date;
  totalCents: number;
  pdfUrl: string | null;
}

/** Provider-neutral billing events, produced from Stripe webhooks (or the local fake). */
export type BillingEvent =
  | {
      kind: 'checkout_completed';
      eventId: string;
      customerId: string;
      subscriptionId: string;
      metadata: Record<string, string>;
      periodStart: Date;
      periodEnd: Date;
      /** What was paid and its Stripe reference (payment intent or invoice), for payment@. */
      amountCents?: number;
      paymentRef?: string | null;
    }
  | {
      kind: 'subscription_updated';
      eventId: string;
      subscriptionId: string;
      status: 'active' | 'past_due' | 'canceled' | 'incomplete' | 'expired';
      periodStart: Date | null;
      periodEnd: Date | null;
      cancelAtPeriodEnd: boolean;
      /** Billing interval of the current period, when the provider reports it. */
      interval?: 'year' | 'month';
      /** From `invoice.paid`: the paid invoice (renewals are `subscription_cycle`). */
      invoice?: {
        id: string;
        amountPaidCents: number;
        billingReason: string;
        paymentRef: string | null;
        paidAt: Date;
      };
    }
  | {
      kind: 'payment_failed';
      eventId: string;
      subscriptionId: string;
      attemptCount: number;
      nextAttemptAt: Date | null;
    }
  | {
      kind: 'payment_completed';
      eventId: string;
      paymentIntentId: string | null;
      metadata: Record<string, string>;
      amountCents?: number;
    }
  | {
      kind: 'charge_refunded';
      eventId: string;
      paymentIntentId: string | null;
      amountRefundedCents: number;
    }
  | { kind: 'ignored'; eventId: string; type: string };

/** What was paid for a subscription period or a one-time order, and how much went back already. */
export interface Charge {
  paymentIntentId: string;
  amountCents: number;
  refundedCents: number;
}

export interface CouponInput {
  code: string;
  kind: 'percent_off' | 'amount_off';
  value: number;
  maxRedemptions: number | null;
  validUntil: Date | null;
}

export interface Payments {
  /** Latest paid charge of a subscription, or the charge of a one-time payment. */
  findCharge(ref: { subscriptionId: string } | { paymentIntentId: string }): Promise<Charge | null>;
  refund(input: {
    paymentIntentId: string;
    amountCents: number;
    metadata: Record<string, string>;
  }): Promise<{ refundId: string }>;
  /** Withdrawal (AD-12): the subscription ends now, without proration by the provider. */
  cancelNow(subscriptionId: string): Promise<void>;
  /** "Extra months" promo: the next renewal moves to `until`, free of charge. */
  extendPeriod(subscriptionId: string, until: Date): Promise<void>;
  /** AD-13: promo codes are synced to Stripe Coupons (one-off discount on the first year). */
  createCoupon(input: CouponInput): Promise<{ couponId: string }>;
  /** Stops new redemptions; existing discounts stay. */
  deleteCoupon(couponId: string): Promise<void>;
  ensureCustomer(input: { email: string; userId: string; locale: 'de' | 'en' }): Promise<string>;
  /** Prefills name and billing address from the sign-up profile before checkout. */
  updateCustomer(customerId: string, address: PostalAddress): Promise<void>;
  /** The account's e-mail changed: receipts and invoices go to the new address. */
  updateCustomerEmail(customerId: string, email: string): Promise<void>;
  /** Name and billing address the customer entered at checkout (required there); null if none. */
  billingAddress(customerId: string): Promise<PostalAddress | null>;
  /** Account deletion: removes the customer and cancels subscriptions immediately. Idempotent. */
  deleteCustomer(customerId: string): Promise<{ reference: string }>;
  createCheckout(req: CheckoutRequest): Promise<{ id: string; url: string }>;
  /**
   * The completed checkout read straight from the provider, for when the customer returns before (or
   * without) the webhook. null while the session is not paid yet. Same event shape as the webhook.
   */
  checkoutCompletion(
    ref: { sessionId: string } | { customerId: string },
  ): Promise<BillingEvent | null>;
  createPaymentCheckout(req: PaymentCheckoutRequest): Promise<{ id: string; url: string }>;
  /** Ends the subscription at `at`, or at the end of the current period when `at` is null. */
  cancelAt(subscriptionId: string, at: Date | null): Promise<{ periodEnd: Date | null }>;
  /** Takes back a scheduled cancellation: the subscription renews again. */
  resume(subscriptionId: string): Promise<void>;
  /**
   * § 309 Nr. 9 BGB: after the current (annual) period the subscription continues month by month at
   * the monthly price of the same plan. Idempotent.
   */
  scheduleMonthly(subscriptionId: string, plan: PaidPlan): Promise<void>;
  listInvoices(customerId: string): Promise<Invoice[]>;
  /** Hosted page where the customer changes the payment method (OW-11). */
  portalUrl(customerId: string, returnUrl: string): Promise<string>;
  parseWebhook(rawBody: Buffer, signature: string | undefined): Promise<BillingEvent>;
}

/** Store subscriptions (App Store / Google Play) bought in the app, read through RevenueCat. */
export type StoreProvider = 'app_store' | 'play_store';

/**
 * The ParkShield entitlement of one RevenueCat subscriber, read from the REST API (the truth after
 * every webhook). Only the app user id (our user UUID) and purchase data, never e-mail or names.
 */
export interface StoreSubscriber {
  appUserId: string;
  store: StoreProvider;
  productId: string;
  /** Latest store transaction id (Apple/Google), when RevenueCat reports it. */
  transactionId: string | null;
  originalPurchaseAt: Date;
  periodStart: Date;
  periodEnd: Date;
  /** Auto-renew still on (no unsubscribe detected). */
  willRenew: boolean;
  /** Lifetime plan (non-consumable, 2026-11-26): never expires; `periodEnd` is not used. */
  lifetime?: boolean;
  /** Billing period of the product; missing = yearly (the only period before 2027-01-01). */
  interval?: 'year' | 'month';
  /** The store says this period is the free trial (`period_type`), so nothing was paid yet. */
  trial?: boolean;
  /** Google Play „Pause“: the subscription resumes on this date (no entitlement until then). */
  autoResumeAt?: Date | null;
  billingIssueAt: Date | null;
  refundedAt: Date | null;
  managementUrl: string | null;
  sandbox: boolean;
  /** Gross price of the current period in euro cents as the store charged it (null: unknown or not EUR). */
  priceCents: number | null;
  /**
   * Other store subscriptions of the same store account next to the entitlement's product, e.g. a
   * yearly subscription that keeps renewing after a lifetime purchase (two contracts, device test
   * 2026-12-10). Never live for us: the sync keeps them as `incomplete` rows for ops.
   */
  extra?: StoreSubscriber[];
}

/**
 * An HTTP error answer of the store API, with its status for the caller and its logs. Network failures and timeouts
 * throw the platform's own errors instead.
 */
export class StoreApiError extends Error {
  override readonly name = 'StoreApiError';
  constructor(readonly status: number) {
    super(`RevenueCat ${status}`);
  }
}

export interface StoreBilling {
  /** null: the subscriber has never had the ParkShield entitlement. */
  getSubscriber(appUserId: string): Promise<StoreSubscriber | null>;
  /**
   * Pay first (2026-12-20 §9): deletes the RevenueCat customer of a provisional account that never bought. Done
   * when it is gone, also when it never existed (idempotent); throws on any other answer. Callers re-check the
   * entitlement first: never for a customer with a purchase (the store record).
   */
  deleteSubscriber(appUserId: string): Promise<void>;
}

export const APP_STORE_CODES = Symbol('APP_STORE_CODES');

export type AppleOfferType = 'subscription' | 'iap';

/** App Store Connect offer-code custom codes (store coupons). */
export interface AppStoreCodes {
  /** false: not configured (production without ASC_* keys). */
  readonly available: boolean;
  findOfferId(type: AppleOfferType, name: string): Promise<string | null>;
  createCustomCode(i: {
    type: AppleOfferType;
    offerId: string;
    code: string;
    numberOfCodes: number;
    /** YYYY-MM-DD */
    expiresOn: string;
  }): Promise<{ id: string }>;
  deactivateCustomCode(type: AppleOfferType, id: string): Promise<void>;
}
