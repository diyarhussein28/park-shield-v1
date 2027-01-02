import {
  LIFETIME_PRICE_CENTS,
  PLAN_PRICE_CENTS,
  STORE_LIFETIME_PRICE_CENTS,
  STORE_PLAN_PRICE_CENTS,
  STORE_MONTH_PRICE_CENTS,
  type PlanTerm,
  type StorePlanTerm,
} from '@parkshield/shared/plans';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { SafeAreaView } from 'react-native-safe-area-context';
import { IS_TEST_SERVER } from '@/lib/config';
import { ApiError, api } from '@/lib/api';
import { useOptionalAuth } from '@/lib/auth';
import {
  STICKER_VALUE_CENTS,
  isLifetimePlan,
  isStoreProvider,
  refundRouteUrl,
  storeErrorKey,
  storeManageUrl,
  type BillingProvider,
} from '@/lib/billing';
import { loadSignupMode, notePayFirstOff, payFirstActive, useSignupMode } from '@/lib/pay-first';
import { setFlag } from '@/lib/prefs';
import {
  isStoreBillingAvailable,
  lifetimePackage,
  loginPurchases,
  purchaseYearly,
  restoreStorePurchases,
  yearlyPackage,
} from '@/lib/purchases';
import { getSession, getSessionKind, type SessionKind } from '@/lib/session';
import {
  buyCoupon,
  checkCoupon,
  copyAppleCode,
  couponErrorKey,
  releaseCoupon,
  storePriceInfo,
  syncAppleRedemption,
  type CouponCheck,
  type CouponOffer,
} from '@/lib/coupons';
import { track } from '@/lib/funnel';
import { useStoreOffers, type StoreTrial } from '@/lib/store-offers';
import { lang, t, type Key } from '@/lib/i18n';
import {
  errorText,
  euro,
  longDate,
  openInBrowser,
  payInApp,
  type EndedSubscription,
  type PausedSubscription,
  type PortalMe,
  type SubscriptionSummary,
} from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { firstSentence } from '@/lib/text';
import { radius, space, touch, type as typeScale } from '@/theme/tokens';
import { useReducedMotion } from './celebration';
import { CouponField, couponPriceLines } from './coupon-field';
import { Badge, Check, Choice, Field } from './form';
import { Icon } from './icons';
import { LifetimeNoTrial, TrialTimeline } from '@/components/trial';
import { Banner, Button, Card, Chip, P, Title, YELLOW_CHIP, useTheme } from './ui';

/** The one plan's price (19,99 € incl. VAT), formatted for the app's language. */
export const planPrice = () => euro(PLAN_PRICE_CENTS, lang());

/**
 * The price before the store's own price string is loaded: 19,99 € where the app buys through the App
 * Store or Google Play, else the web price (Stripe fallback, test environments).
 */
export const appPlanPrice = () =>
  isStoreBillingAvailable() ? euro(STORE_PLAN_PRICE_CENTS, lang()) : planPrice();

/**
 * The price the customer will actually pay here: the store's own price (App Store 19,99 €) when the
 * purchase goes through the store, else the web price. Every price on the paywall uses this one.
 */
export function usePlanPrice(): string {
  const [price, setPrice] = useState(appPlanPrice);
  useEffect(() => {
    if (!isStoreBillingAvailable()) return;
    let on = true;
    void yearlyPackage()
      .then((p) => on && p && setPrice(p.product.priceString))
      .catch(() => undefined);
    return () => {
      on = false;
    };
  }, []);
  return price;
}

/** „Im Preis enthalten: personalisierter Aufkleber … im Wert von 3,00 €.“ (B2). */
export const stickerValueText = (cents: number = STICKER_VALUE_CENTS) =>
  t('stickerValueLine', { price: euro(cents, lang()) });

/** The text for a failed store purchase or restore: the store's reason when known, else generic. */
export const storePurchaseErrorText = (err: unknown) => {
  const code = storeErrorKey(err);
  // Google Play reports a declined card with the same code as blocked purchases (device test 2027-01-01).
  const key =
    code === 'storeErrNotAllowed' && Platform.OS === 'android' ? 'storeErrDeclined' : code;
  return key
    ? t(key, { store: storeName(Platform.OS === 'ios' ? 'app_store' : 'play_store') })
    : errorText(err);
};

/** Why the last plan ended: withdrawn, refunded, expired, or moved to another ParkShield account. */
export const endedText = (e: EndedSubscription) => {
  const date = longDate(e.endedAt);
  if (e.reason === 'withdrawn') return t('endedWithdrawn', { date });
  if (e.reason === 'refunded') return t('endedRefunded', { date });
  if (e.reason === 'moved') return t('endedMoved', { date, store: storeName(e.provider) });
  return t('endedExpired', { date });
};

/** „Apple“ / „Google Play“ for a store subscription. */
export const storeName = (p: BillingProvider | null | undefined) =>
  p === 'play_store' ? t('storeNameGoogle') : t('storeNameApple');

/** „Gekauft im App Store / bei Google Play / auf park-shield.de“. */
export const providerText = (p: BillingProvider | null | undefined) =>
  p === 'complimentary'
    ? t('providerComplimentary')
    : p === 'app_store'
      ? t('providerAppStore')
      : p === 'play_store'
        ? t('providerPlayStore')
        : t('providerWeb');

/** Opens the store's subscription management (A6: our backend cannot cancel store subscriptions). */
export const openStoreManagement = (sub: SubscriptionSummary) => {
  const url = storeManageUrl(sub);
  if (url) void Linking.openURL(url);
};

/** „Ihr Tarif enthält“: everything is included in the one plan (owner decision 2026-11-21). */
export const PLAN_FEATURES: Key[] = [
  'planF1',
  'planF2',
  'planF3',
  'planF4',
  'planF5',
  'planF6',
  'planF7',
];

export function PlanFeatures() {
  const c = useTheme();
  return (
    <View style={s.features} testID="plan-features">
      {PLAN_FEATURES.map((k) => (
        <View key={k} style={s.feature}>
          <View style={[s.check, { backgroundColor: c.successBg }]}>
            <Icon name="check" size={14} color={c.successFg} />
          </View>
          <Text style={[typeScale.label, { color: c.fg, fontWeight: '400', flex: 1 }]}>{t(k)}</Text>
        </View>
      ))}
    </View>
  );
}

/** „Jährlich“ / „Lifetime“ / „Gratiszugang“ for the plan card's eyebrow (canvas 6.2). */
export const planTerm = (sub: SubscriptionSummary) =>
  sub.provider === 'complimentary'
    ? t('complimentaryBadge')
    : sub.lifetime || sub.interval === 'lifetime'
      ? t('planTermLifetime')
      : sub.interval === 'month'
        ? t('planTermMonth')
        : t('planTermYear');

/**
 * The head of the plan card (web: SubscriptionInfo; canvas 6.2): „ParkShield · Jährlich“ with the status
 * chip, then the most important line large (renews on / ends on, Lifetime, the free access), then the
 * contract number and where it was bought.
 */
export function SubscriptionInfo({ sub }: { sub: SubscriptionSummary }) {
  const c = useTheme();
  const end = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null;
  const active = sub.status === 'active';
  const main =
    sub.provider === 'complimentary' ? (
      <View testID="complimentary-term">
        <Text style={[typeScale.heading, { color: c.fg }]}>
          {end ? t('complimentaryUntil', { date: longDate(end) }) : t('complimentaryUnlimited')}
        </Text>
      </View>
    ) : sub.lifetime ? (
      <Text style={[typeScale.heading, { color: c.fg }]}>{t('lifetimeActive')}</Text>
    ) : active && sub.trialEndsAt && !sub.cancelAtPeriodEnd ? (
      <Text testID="trial-until" style={[typeScale.heading, { color: c.fg }]}>
        {t('trialUntil', { date: longDate(sub.trialEndsAt) })}
      </Text>
    ) : end ? (
      <Text style={[typeScale.heading, { color: c.fg }]}>
        {sub.cancelAtPeriodEnd
          ? pt('account.endsOn', { date: end })
          : pt('account.renewsOn', { date: end })}
      </Text>
    ) : null;
  return (
    <View style={s.info}>
      <View style={s.line}>
        <Text accessibilityRole="header" style={[s.eyebrow, { color: c.tileBlueFg }]}>
          {`${t('planName')} · ${planTerm(sub)}`}
        </Text>
        <Badge tone={active ? 'ok' : 'warn'} dot={active}>
          {active ? pt('account.statusActive') : pt('account.statusPastDue')}
        </Badge>
      </View>
      {main}
      {sub.contractNo && <P muted>{pt('account.contractNo', { contractNo: sub.contractNo })}</P>}
      <P muted>{providerText(sub.provider)}</P>
    </View>
  );
}

/** Stripe's page for the payment method, inside the app (back through /app/zurueck). */
export async function openPaymentPortal() {
  await payInApp((appReturn) =>
    api<{ url: string }>('/v1/billing/portal', { body: { appReturn } }),
  );
}

export function PastDue({ sub }: { sub?: SubscriptionSummary | null }) {
  const store = isStoreProvider(sub?.provider);
  return (
    <Banner tone="warn">
      <P>{pt('account.pastDueNotice')}</P>
      <Button
        label={
          store
            ? t('storeManageButton', { store: storeName(sub?.provider) })
            : pt('account.paymentMethod')
        }
        variant="secondary"
        onPress={() => (store && sub ? openStoreManagement(sub) : void openPaymentPortal())}
      />
    </Banner>
  );
}

interface CheckoutTexts {
  immediateStart: { version: number; text: string };
  terms: { version: number; text: string };
  renewalRule: string;
  /** Missing from a server without the monthly plan. */
  renewalRuleMonthly?: string;
}

export type CheckoutState =
  | 'idle'
  | 'confirming'
  // The server confirmed the purchase: only the confirmation stays until the next screen has landed.
  | 'paid'
  | 'failed'
  | 'canceled'
  | 'failed_store'
  // iOS coupon: Apple's code sheet was opened; whether anything was bought is known only after a sync.
  | 'ios_pending';

/**
 * § 312j BGB checkout (P3, P7) as the paywall approved by the owner and the lawyer (2026-12-20): two plan
 * cards (yearly chosen when it opens, Lifetime where it is sold), the term line for the chosen plan right
 * under them, „Vertrag, Verlängerung und Widerruf“ (renewal rule, sticker value and notice, withdrawal and
 * AGB, all word for word in a bottom sheet), the versioned immediate-start declaration (required, never
 * pre-ticked; its first sentence, the rest after „Mehr lesen“), then one „Zahlungspflichtig bestellen“ for
 * the chosen plan with its price (blue yearly, yellow Lifetime). Under it the payment line and „Gutscheincode
 * · AGB · Datenschutz“, the code field opening in place, and „Käufe wiederherstellen“ (store).
 *
 * In a real build with the store key (A2) the subscription is an Apple / Google in-app purchase
 * through RevenueCat: first `/v1/billing/store/prepare` (gates and the consent, exactly as on the
 * website), then the store sheet, then `/v1/billing/store/sync`. In Expo Go and without a key the
 * Stripe page opens inside the app (test-only fallback). Only a real success says „Zahlung erhalten“;
 * a cancelled or closed payment says that nothing was charged.
 */
/** iOS after Apple's code sheet: when the app checks for the purchase by itself (first at once). */
export const IOS_RECHECK_MS = [0, 3_000, 6_000];

/** The server refused a new provisional account (switch off, too many): the e-mail-first order. */
class EmailFirst extends Error {}

/** What a read of the session's own state found (`CheckoutForm`'s `load`). */
interface Loaded {
  userId: string | null;
  live: SubscriptionSummary | null;
  paused: PausedSubscription | null;
  resubscribe: boolean;
  pkg: PurchasesPackage | 'error' | null;
  lifePkg: PurchasesPackage | null;
  /** A coupon checked for another account: checked again (`kept`), refused, or `dropped` (no account). */
  coupon: 'kept' | 'refused' | 'dropped' | null;
}

/** RevenueCat's „product not available“ code: the store offers no package for the term (yet). */
const notOffered = () => Object.assign(new Error('store_package_missing'), { code: '5' });

/**
 * Pay first (plan 2026-12-20, task 12): a caller that passes `onSecure` / `onNeedAccount` (the paywall)
 * also sells without a full session. Nothing happens on opening it: RevenueCat stays unconfigured (rule
 * A1) and the prices come from `STORE_*_PRICE_CENTS` until the store's own load after the tap
 * (decision 4). With the switch on and store billing, the pay, coupon or restore tap creates the
 * provisional account once (`startProvisional`), then `store/prepare`, the RevenueCat login and the
 * store sheet; a purchase sets the device flag `mustSecure` and goes on to „Konto sichern“ at once,
 * before any sync answered. Switch off, a build without store billing, or the server refusing a new
 * account: the tap leads to the e-mail sign-up (`onNeedAccount`). A full session, and a caller without
 * these props, work exactly as before.
 *
 * The form follows the session while it stays mounted (task 13): a sign-in from the paywall's
 * „Anmelden“, then back, reads the account's own state again; and every pay, restore or coupon tap
 * checks the session first, so a full session always buys through today's path, never the pay-first one.
 */
export function CheckoutForm({
  onPaid: paidDone,
  onSecure,
  onNeedAccount,
  showFeatures = true,
  preferTrial = false,
  onConfirming,
}: {
  onPaid: () => void;
  /** Pay first: a purchase without a verified e-mail continues on „Konto sichern“. */
  onSecure?: () => void;
  /** Pay first not possible without an account (switch off, no store billing): the e-mail sign-up. */
  onNeedAccount?: () => void;
  /** The plan's feature list above the plans; the paywall shows its own four benefits instead. */
  showFeatures?: boolean;
  /**
   * Opened from „Kostenlos testen“: until the customer chooses, a plan that has the trial is selected, so
   * nobody pays the yearly price who came to try it for free.
   */
  preferTrial?: boolean;
  /**
   * True from „Zahlung erhalten“ (the payment is being confirmed, or is confirmed) until the form leaves
   * that state: the paywall then hides what belongs to choosing (demo, „Später“).
   */
  onConfirming?: (on: boolean) => void;
}) {
  const c = useTheme();
  const store = isStoreBillingAvailable();
  const router = useRouter();
  const auth = useOptionalAuth();
  const aware = Boolean(onSecure || onNeedAccount);
  // The session this form sells to: undefined while read; a caller without the pay-first props is
  // treated as before (a full session).
  const [kind, setKind] = useState<SessionKind | null | undefined>(undefined);
  /** No full session: the pay-first rules decide what a tap does. */
  const sessionless = aware && kind !== undefined && kind !== 'full';
  const signupMode = useSignupMode({ enabled: sessionless && store });
  /** Pay first possible here: store billing and the switch on, or a provisional account already made. */
  const payFirstOn =
    sessionless && store && (kind === 'provisional' || payFirstActive(signupMode, store));
  // The restored purchase belongs to another (verified) account: sign in as that one.
  const [ownedElsewhere, setOwnedElsewhere] = useState(false);
  /** One purchase or restore at a time (a double tap before the busy state shows). */
  const inFlight = useRef(false);
  const [promo, setPromo] = useState('');
  const [immediate, setImmediate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [texts, setTexts] = useState<CheckoutTexts | null | 'error'>(null);
  const [resubscribe, setResubscribe] = useState(false);
  const [live, setLive] = useState<SubscriptionSummary | null>(null);
  // Google Play „Pause“: the contract runs on; resume it in Play, never a second purchase.
  const [paused, setPaused] = useState<PausedSubscription | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [pkg, setPkg] = useState<PurchasesPackage | null | 'error'>(null);
  // Lifetime (2026-11-26): the store's non-consumable; null = the store offers none (no button).
  const [lifePkg, setLifePkg] = useState<PurchasesPackage | null>(null);
  const [busyTerm, setBusyTerm] = useState<StorePlanTerm>('year');
  const [sticker, setSticker] = useState<'keep' | 'replace' | null>(null);
  // The paywall's plan choice (owner and lawyer 2026-12-20): yearly when it opens (null = no tap yet).
  const [chosen, setPlan] = useState<StorePlanTerm | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  // „Mehr lesen“ under the immediate-start declaration.
  const [consentOpen, setConsentOpen] = useState(false);
  // „Gutscheincode“ in the links row; the store coupon field says whether coupons are on.
  const [codeOpen, setCodeOpen] = useState(false);
  const [couponsOn, setCouponsOn] = useState(false);
  const [stickerMissing, setStickerMissing] = useState(false);
  const [state, setState] = useState<CheckoutState>('idle');
  // Anonymous step counts (2026-12-18): paid, cancelled at the store or Stripe, failed.
  const onPaid = () => {
    track('purchase_done');
    paidDone();
  };
  useEffect(() => {
    if (state === 'canceled') track('purchase_cancelled');
    if (state === 'failed' || state === 'failed_store') track('purchase_failed');
  }, [state]);
  const confirmingNow = state === 'confirming' || state === 'paid';
  const onConfirmingRef = useRef(onConfirming);
  useEffect(() => {
    onConfirmingRef.current = onConfirming;
  });
  useEffect(() => {
    onConfirmingRef.current?.(confirmingNow);
  }, [confirmingNow]);
  // Store coupon (design §11): the checked coupon, the store's own prices of its offers (Android) and
  // the iOS step that shows Apple's code before Apple's sheet.
  const [coupon, setCoupon] = useState<CouponCheck | null>(null);
  const [couponPrices, setCouponPrices] = useState<Partial<Record<CouponOffer['term'], string>>>(
    {},
  );
  const [couponCents, setCouponCents] = useState<Partial<Record<CouponOffer['term'], number>>>({});
  // iOS after Apple's sheet: a check found no purchase yet (neutral, never „bestätigt“).
  const [iosNotYet, setIosNotYet] = useState(false);
  const [iosChecking, setIosChecking] = useState(false);
  const [iosStep, setIosStep] = useState<{ offer: CouponOffer; appUserId: string } | null>(null);
  // The store user of Apple's sheet: „Kauf prüfen“ hands its transactions to RevenueCat first.
  const iosAppUser = useRef<string | null>(null);

  // Pay first: the account the tap buys for. The id already known (a provisional session read at
  // mount), else the provisional account, created once (a cancelled sheet keeps it for the retry).
  const accountId = useRef<string | null>(null);
  const creating = useRef<Promise<string> | null>(null);
  /** The account id of the session the form shows (`userId`, for callbacks of an older render). */
  const userIdRef = useRef<string | null>(null);

  // Leaving the screen gives the reserved coupon slot back, unless a purchase may be on its way (the store
  // sheet completed or Apple's sheet was opened): then the reservation waits for the match (review I5).
  const couponRef = useRef<CouponCheck | null>(null);
  const keepReservation = useRef(false);
  // A cancelled store sheet gave the slot back: the next attempt checks the coupon again.
  const released = useRef(false);
  useEffect(() => {
    couponRef.current = coupon;
  }, [coupon]);
  useEffect(
    () => () => {
      if (couponRef.current && !keepReservation.current) void releaseCoupon(couponRef.current.code);
    },
    [],
  );
  /**
   * The account a coupon was checked (and reserved) for: a sign-in under the open form checks it again
   * for the account signed in then (`load`).
   */
  const couponOwner = useRef<string | null>(null);
  const changeCoupon = (
    next: CouponCheck | null,
    owner: string | null = accountId.current ?? userIdRef.current,
  ) => {
    setIosStep(null);
    setCouponPrices({});
    setCouponCents({});
    keepReservation.current = false;
    released.current = false;
    couponOwner.current = next ? owner : null;
    setCoupon(next);
  };
  useEffect(() => {
    if (!coupon) return;
    let on = true;
    for (const o of coupon.offers)
      void storePriceInfo(o).then((p) => {
        if (!on || !p) return;
        setCouponPrices((prev) => ({ ...prev, [o.term]: p.text }));
        setCouponCents((prev) => ({ ...prev, [o.term]: p.cents }));
      });
    return () => {
      on = false;
    };
  }, [coupon]);
  useEffect(() => {
    if (iosStep?.offer.platform === 'ios') void copyAppleCode(iosStep.offer.ios.appleCode);
  }, [iosStep]);

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  /** The session kind of the newest read: the same kind is not read again. */
  const requested = useRef<SessionKind | null | undefined>(undefined);
  /** The session kind the form shows (the newest read that was applied). */
  const applied = useRef<SessionKind | null | undefined>(undefined);
  /**
   * The paywall opened without a full session (set by the first read): only such a form logs RevenueCat
   * in before it reads the packages (a sign-in under it), and keeps the pay button enabled when the store
   * gave none (the tap reads them again). A form that opened with a full session reads them at once and
   * disables the button on a store error, as before pay first (final review F1).
   */
  const startedSessionless = useRef<boolean | undefined>(undefined);
  const [loginFirst, setLoginFirst] = useState(false);
  const loads = useRef(0);
  /**
   * Reads what the form needs for this session (`k`) and shows it. Resolves with it, or null when the
   * texts could not be read or a newer read (or leaving the screen) overtook it.
   */
  const load = async (k: SessionKind | null): Promise<Loaded | null> => {
    const run = ++loads.current;
    requested.current = k;
    const current = () => alive.current && loads.current === run;
    // Without a session the account's own reads would only answer 401.
    const signedIn = k !== null;
    // RevenueCat only for a full session; pay first logs it in after a tap (rule A1).
    const packagesFor = store && k === 'full';
    startedSessionless.current ??= aware && k !== 'full';
    const viaLogin = startedSessionless.current;
    const readPackages = () =>
      Promise.all([
        yearlyPackage()
          .then((p) => p ?? ('error' as const))
          .catch(() => 'error' as const),
        lifetimePackage().catch(() => null),
      ]);
    // A caller without the pay-first props (abo.tsx), and a paywall that opened with a full session: at
    // once, as before (RevenueCat runs already).
    let packages = packagesFor && !viaLogin ? readPackages() : null;
    const showPackages = () =>
      void packages?.then(([year, life]) => {
        if (!current()) return;
        setPkg(year);
        setLifePkg(life);
      });
    showPackages();
    try {
      const [tx, sub, me] = await Promise.all([
        api<CheckoutTexts>(`/v1/legal/checkout-texts?locale=${lang()}`),
        signedIn
          ? api<{
              subscription?: SubscriptionSummary | null;
              hadSubscription?: boolean;
              paused?: PausedSubscription | null;
            }>('/v1/billing/subscription').catch(() => ({
              subscription: null,
              hadSubscription: false,
              paused: null,
            }))
          : { subscription: null, hadSubscription: false, paused: null },
        signedIn ? api<PortalMe>('/v1/me').catch(() => null) : null,
      ]);
      if (!current()) return null;
      const id = me?.id ?? null;
      // The paywall: RevenueCat for this account before its packages. A sign-in under the open form
      // gets here before the AuthProvider has logged it in, and the store SDK throws while it is not set
      // up. Idempotent for an account already logged in. Never for an account the server still calls
      // provisional, whatever kind was saved (rule A1: no provisional id without a tap; review F3).
      const login =
        packagesFor && viaLogin && id && me?.provisional !== true
          ? loginPurchases(id).catch(() => undefined)
          : Promise.resolve();
      if (packagesFor && viaLogin) {
        packages = login.then(readPackages);
        showPackages();
      }
      // A coupon checked for another account (the provisional one before a sign-in) is checked again
      // for this one; without an account it goes. Its old reservation cannot be given back: it belongs
      // to a session that is no longer on this phone, so it expires on its own.
      const held = couponRef.current;
      let coupon: Loaded['coupon'] = null;
      let again: CouponCheck | null = null;
      let refusal: unknown = null;
      if (held && couponOwner.current !== id) {
        if (id) {
          await login; // Android reads the coupon's store prices through RevenueCat
          try {
            again = await checkCoupon(held.code);
            coupon = 'kept';
          } catch (err) {
            refusal = err;
            coupon = 'refused';
          }
        } else coupon = 'dropped';
        if (!current()) return null;
      }
      // Everything at once: the form never shows the new account with the old account's coupon.
      const previous = applied.current;
      applied.current = k;
      userIdRef.current = id;
      setLoginFirst(viaLogin);
      setTexts(tx);
      setResubscribe(Boolean(sub.hadSubscription));
      setLive(sub.subscription ?? null);
      setPaused(sub.paused ?? null);
      setUserId(id);
      setKind(k);
      // A provisional account made by an earlier tap is not this session's.
      if (previous !== undefined && previous !== k) accountId.current = null;
      if (coupon === 'kept') changeCoupon(again, id);
      else if (coupon) changeCoupon(null);
      if (coupon === 'refused') {
        const key = couponErrorKey(refusal);
        setError(key ? t(key) : errorText(refusal));
      }
      const [year, life] = packages ? await packages : [null, null];
      return {
        userId: id,
        live: sub.subscription ?? null,
        paused: sub.paused ?? null,
        resubscribe: Boolean(sub.hadSubscription),
        pkg: year,
        lifePkg: life,
        coupon,
      };
    } catch {
      if (current()) setTexts('error');
      return null;
    }
  };
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
  });
  // The session this form sells to, read again whenever the auth state turns full or stops being full
  // while the form stays mounted (a sign-in from the paywall's „Anmelden“, then back here).
  const fullNow =
    auth && auth.account !== undefined ? auth.account && auth.provisional === false : undefined;
  useEffect(() => {
    let on = true;
    const follow = (k: SessionKind | null) => {
      if (on && k !== requested.current) void loadRef.current(k);
    };
    if (aware) void getSessionKind().then(follow);
    else follow('full');
    return () => {
      on = false;
    };
  }, [store, aware, fullNow]);

  // The store's own price (19,99 €, the same as Stripe) when the store is used; without a full session
  // the store price from the shared constants until the store's own load after the tap (decision 4).
  const sessionlessStore = sessionless && store;
  const price =
    store && pkg && pkg !== 'error'
      ? pkg.product.priceString
      : sessionlessStore
        ? euro(STORE_PLAN_PRICE_CENTS, lang())
        : planPrice();
  const lifePrice =
    store && lifePkg
      ? lifePkg.product.priceString
      : euro(sessionlessStore ? STORE_LIFETIME_PRICE_CENTS : LIFETIME_PRICE_CENTS, lang());
  // The real amounts behind the comparison texts (the store's prices when it sells the plan).
  const yearCents =
    store && pkg && pkg !== 'error'
      ? Math.round(pkg.product.price * 100)
      : store
        ? STORE_PLAN_PRICE_CENTS
        : PLAN_PRICE_CENTS;
  const lifeCents =
    store && lifePkg
      ? Math.round(lifePkg.product.price * 100)
      : store
        ? STORE_LIFETIME_PRICE_CENTS
        : LIFETIME_PRICE_CENTS;
  const yearOffer = store ? coupon?.offers.find((o) => o.term === 'year') : undefined;
  const lifeOffer = store ? coupon?.offers.find((o) => o.term === 'lifetime') : undefined;
  // With a coupon the buttons carry the discounted price (Android: the store's own string).
  const yearPayPrice = yearOffer
    ? (couponPrices.year ?? euro(yearOffer.priceCents, lang()))
    : price;
  const lifePayPrice = lifeOffer
    ? (couponPrices.lifetime ?? euro(lifeOffer.priceCents, lang()))
    : lifePrice;
  // Without a full session the store is not asked before the tap: both plans stay (decision 4).
  const lifetimeOffered = !store || sessionless || Boolean(lifePkg) || Boolean(lifeOffer);
  // The monthly plan and the trials need the store's own answer for this account, so only a full session
  // sees them (pay first asks the store nothing before the tap).
  const offers = useStoreOffers(
    store && kind === 'full' && pkg && pkg !== 'error' && texts && texts !== 'error' ? pkg : null,
  );
  const monthPkg = texts && texts !== 'error' && texts.renewalRuleMonthly ? offers.monthly : null;
  const monthPrice = monthPkg?.product.priceString ?? euro(STORE_MONTH_PRICE_CENTS, lang());
  const plan: StorePlanTerm =
    chosen ?? (preferTrial && !offers.yearTrial && offers.monthTrial ? 'month' : 'year');
  /** The plan the button buys: Lifetime and monthly only while they are offered. */
  const selectedTerm: StorePlanTerm =
    (plan === 'lifetime' && lifetimeOffered) || (plan === 'month' && monthPkg) ? plan : 'year';
  /** A coupon and the trial are two offers of one product: the coupon the customer chose wins. */
  const trialFor = (term: StorePlanTerm): StoreTrial | null =>
    term === 'month' ? offers.monthTrial : term === 'year' && !yearOffer ? offers.yearTrial : null;

  const check = (sessionId: string | null) =>
    api<{ status: 'active' | 'pending' }>('/v1/billing/checkout/confirm', {
      body: sessionId ? { sessionId } : {},
    }).catch(() => ({ status: 'pending' as const }));

  const syncStore = () =>
    api<{ status: 'active' | 'pending' | 'owned_elsewhere' }>('/v1/billing/store/sync', {
      body: {},
    }).catch(() => ({
      status: 'pending' as const,
    }));

  const ensureAccount = (): Promise<string> => {
    const known = accountId.current ?? userId;
    if (known) return Promise.resolve(known);
    creating.current ??= (async () => {
      let id: string | undefined;
      if (await getSession()) {
        // A provisional session whose id the mount could not read.
        id = (await api<{ id?: string }>('/v1/me')).id;
      } else if (auth) {
        try {
          id = (await auth.startProvisional()).userId;
        } catch (err) {
          // 404 `pay_first_off` (switched off since the mode was read) or 429: the e-mail-first order.
          if (
            err instanceof ApiError &&
            err.status === 404 &&
            err.body?.error === 'pay_first_off'
          ) {
            notePayFirstOff();
            throw new EmailFirst();
          }
          if (err instanceof ApiError && err.status === 429) throw new EmailFirst();
          throw err;
        }
      }
      if (!id) throw new Error('no_user');
      accountId.current = id;
      setUserId(id);
      setKind((k) => (k === null ? 'provisional' : k));
      return id;
    })().finally(() => {
      creating.current = null;
    });
    return creating.current;
  };

  /**
   * The session at the tap: a form that shows no full session while one exists now (a sign-in from the
   * paywall's „Anmelden“, then back here before the form followed) reads that account's state first.
   * undefined: the form shows the session as it is; null: the account's state could not be read.
   */
  const fullSince = async (): Promise<Loaded | null | undefined> => {
    if (!sessionless || (await getSessionKind()) !== 'full') return undefined;
    return load('full');
  };

  /**
   * RevenueCat runs for the account now: the store's own packages and prices (decision 4). For `term`
   * (the tapped button) a store error propagates (its own text); the other one only updates a price.
   */
  const loadPackages = async (term?: PlanTerm) => {
    const [year, life] = await Promise.all([
      term === 'year' ? yearlyPackage() : yearlyPackage().catch(() => null),
      term === 'lifetime' ? lifetimePackage() : lifetimePackage().catch(() => null),
    ]);
    if (year) setPkg(year);
    setLifePkg(life);
    return term === 'lifetime' ? life : year;
  };

  /**
   * Pay first, after the store sheet (or a sync) found the purchase: the device flag first (an app
   * killed now still lands on „Konto sichern“), the sync in the background, then „Konto sichern“ at
   * once, never waiting for the server.
   */
  const afterPurchase = async (sync = true) => {
    setState('idle');
    track('purchase_done');
    await setFlag('mustSecure', true);
    if (sync) void syncStore();
    (onSecure ?? paidDone)();
  };

  // Back from Stripe or the store with success: confirm right away instead of waiting for the webhook.
  const confirm = async (probe: () => Promise<{ status: string }>) => {
    setState('confirming');
    for (let i = 0; i < 6; i++) {
      if ((await probe()).status === 'active') {
        // Never back to the form while the next screen lands (owner's recording 2026-12-20: the plan
        // cards and the ticked box flashed up for a second after „Zahlung erhalten“).
        setState('paid');
        onPaid();
        return;
      }
      await new Promise((ok) => setTimeout(ok, 2000));
    }
    setState(probe === syncStore ? 'failed_store' : 'failed');
  };

  /**
   * `account`: pay first, the provisional account the tap made sure of (RevenueCat after `prepare`).
   * `fresh`: the full session's state read at this tap (fullSince), newer than the form's.
   */
  const submitStore = async (term: StorePlanTerm, account?: string, fresh?: Loaded) => {
    let known =
      term === 'month'
        ? monthPkg
        : fresh
          ? term === 'lifetime'
            ? fresh.lifePkg
            : fresh.pkg
          : term === 'lifetime'
            ? lifePkg
            : pkg;
    // A term the coupon does not offer is bought at the normal price, without the coupon.
    let offer = coupon?.offers.find((o) => o.term === term);
    if (offer && coupon && released.current) {
      // The slot was given back after a cancelled sheet: reserve it again (throws a coupon error if gone).
      const again = await checkCoupon(coupon.code);
      released.current = false;
      setCoupon(again);
      offer = again.offers.find((o) => o.term === term);
      if (!offer) throw new ApiError(409, { error: 'promo_unavailable' });
    }
    if (!texts || texts === 'error') return;
    if (term === 'month' && !known) throw notOffered();
    if (!account && !offer && term !== 'month' && (!known || known === 'error')) {
      // The paywall: the store's packages could not be read (e.g. RevenueCat was not ready right after
      // a sign-in under the open form). The tap logs RevenueCat in and reads them again; still none:
      // the store's own error text, and the tap may be repeated. A paywall that opened with a full
      // session keeps the button disabled instead, as before (review F1).
      const owner = fresh?.userId ?? userId;
      if (!startedSessionless.current || !owner) return;
      await loginPurchases(owner);
      known = await loadPackages(term);
      if (!known) throw notOffered();
    }
    // Proof of what was agreed, stored before the store sheet opens (same as the web checkout).
    const prepared = await api<{ appUserId: string }>('/v1/billing/store/prepare', {
      body: {
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        immediateStartVersion: texts.immediateStart.version,
        termsVersion: texts.terms.version,
      },
    });
    const id = prepared.appUserId || account || fresh?.userId || userId;
    if (!id) throw new Error('no_user');
    // Pay first: RevenueCat hears of the account only now, after the consents (rule A1).
    if (account) await loginPurchases(id);
    if (offer) {
      if (offer.platform === 'ios') {
        setIosStep({ offer, appUserId: id });
        return;
      }
      await finishCoupon(offer, id);
      return;
    }
    const chosen =
      account && term !== 'month' ? await loadPackages(term) : (known as PurchasesPackage);
    if (!chosen) throw notOffered();
    const trial = trialFor(term);
    const r = trial?.option
      ? await purchaseYearly(chosen, id, trial.option)
      : await purchaseYearly(chosen, id);
    if (r !== 'canceled' && trial) track('trial_started');
    if (r === 'canceled') setState('canceled');
    else if (account) await afterPurchase();
    else await confirm(syncStore);
  };

  /** Pay first, no full session: the provisional account and the store, or the e-mail sign-up. */
  const submitWithoutAccount = async (term: StorePlanTerm) => {
    const payFirst =
      store &&
      (kind === 'provisional' || payFirstActive(signupMode ?? (await loadSignupMode()), store));
    if (!payFirst) {
      onNeedAccount?.();
      return;
    }
    await submitStore(term, await ensureAccount());
  };

  /**
   * Signed in under the open form (fullSince): today's path for that account. Nothing is bought on this
   * tap, and each case says so on screen, when its state was unreadable (the texts error), it already has
   * a plan or a Play pause (the form shows it now), Stripe asks the sticker question first, or the button
   * carried a coupon price checked for the session before: the form checked the coupon again for this
   * account (`couponSessionChanged`, the button shows the price that will be charged), shows why it no
   * longer applies (the `promo_*` text set by `load`), or removed it because the account could not be
   * read (`promo_unavailable`, the button shows the normal price; review F2). A coupon checked for this
   * very account (nothing changed for it) buys on this tap.
   */
  const submitAsFull = async (term: StorePlanTerm, fresh: Loaded | null) => {
    if (!fresh || fresh.live || fresh.paused) return;
    if (!store && fresh.resubscribe) {
      setStickerMissing(true);
      return;
    }
    if (coupon && fresh.coupon) {
      if (fresh.coupon === 'kept') setInfo(t('couponSessionChanged'));
      else if (fresh.coupon === 'dropped') setInfo(t('promo_unavailable'));
      return;
    }
    trackBuy(term);
    await (store ? submitStore(term, undefined, fresh) : submitStripe(term));
  };

  // The coupon purchase: Android's store sheet (then the sync polling), or Apple's code sheet (then a neutral
  // step: only a sync that finds the purchase says so; review I2).
  const finishCoupon = async (offer: CouponOffer, id: string) => {
    const r = await buyCoupon(offer, id);
    if (r === 'canceled') {
      // Design §6: a cancelled store sheet gives the slot back at once.
      if (coupon) void releaseCoupon(coupon.code);
      released.current = true;
      setState('canceled');
      return;
    }
    keepReservation.current = true;
    if (r === 'sheet_opened') {
      setIosNotYet(false);
      setState('ios_pending');
      return;
    }
    if (sessionless) await afterPurchase();
    else await confirm(syncStore);
  };

  // iOS: a sync after Apple's sheet (button „Kauf prüfen“, or the app coming back to the front). Answers
  // whether the purchase was found (null: a check was already running).
  const checking = useRef(false);
  const checkIosPurchase = async (showNotYet = true): Promise<boolean | null> => {
    if (checking.current) return null;
    checking.current = true;
    setIosChecking(true);
    try {
      const id = iosAppUser.current ?? userId;
      if (id) await syncAppleRedemption(id);
      if ((await syncStore()).status === 'active') {
        // Pay first: found by this sync, so „Konto sichern“ follows without another one.
        if (sessionless) {
          setState('idle');
          await afterPurchase(false);
        } else {
          // As after the sheet: only the confirmation until the next screen has landed.
          setState('paid');
          onPaid();
        }
        return true;
      }
      if (showNotYet) setIosNotYet(true);
      return false;
    } finally {
      checking.current = false;
      setIosChecking(false);
    }
  };
  const checkIosRef = useRef(checkIosPurchase);
  useEffect(() => {
    checkIosRef.current = checkIosPurchase;
  });
  // Back in the app after Apple's sheet the transaction may reach the store a few seconds later: the app
  // checks again by itself (IOS_RECHECK_MS) before it shows „Wir finden noch keinen Kauf“, so the customer
  // normally never has to tap „Kauf prüfen“ (owner request 2026-12-10).
  const autoRun = useRef(0);
  useEffect(() => {
    if (state !== 'ios_pending') return;
    let alive = true;
    const run = async () => {
      // A newer return to the app (or leaving this step) stops an older series of checks.
      const me = ++autoRun.current;
      const current = () => alive && autoRun.current === me;
      for (const [i, wait] of IOS_RECHECK_MS.entries()) {
        if (wait) await new Promise((r) => setTimeout(r, wait));
        if (!current()) return;
        const found = await checkIosRef.current(i === IOS_RECHECK_MS.length - 1);
        if (found || !current()) return;
      }
    };
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void run();
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, [state]);

  const continueIos = async () => {
    if (!iosStep) return;
    setBusy(true);
    setError(null);
    try {
      const step = iosStep;
      setIosStep(null);
      iosAppUser.current = step.appUserId;
      await finishCoupon(step.offer, step.appUserId);
    } catch (err) {
      setError(storePurchaseErrorText(err));
    } finally {
      setBusy(false);
    }
  };

  const submitStripe = async (term: StorePlanTerm) => {
    if (!texts || texts === 'error') return;
    const lifetime = term === 'lifetime';
    const body = {
      plan: 'standard',
      ...(lifetime ? { term: 'lifetime' } : {}),
      immediateStart: true,
      immediateStartVersion: texts.immediateStart.version,
      termsVersion: texts.terms.version,
      ...(promo.trim() && !lifetime ? { promoCode: promo.trim() } : {}),
    };
    const r = await payInApp((appReturn) =>
      resubscribe
        ? api<{ url: string }>('/v1/portal/subscriptions/renew', {
            body: { ...body, stickerStillAttached: sticker === 'keep', appReturn },
          })
        : api<{ url: string }>('/v1/billing/checkout', { body: { ...body, appReturn } }),
    );
    if (r.result === 'success') await confirm(() => check(r.sessionId));
    else if (r.result === 'canceled') setState('canceled');
    // Closed by hand: almost always not paid. One quiet check, no „thank you“ (P3).
    else if ((await check(null)).status === 'active') onPaid();
    else setState('canceled');
  };

  /** Anonymous step count (2026-12-18): a pay tap that may buy (not one that only follows a sign-in). */
  const trackBuy = (term: StorePlanTerm) => track(`paywall_buy_${term}`);

  const submit = async (term: StorePlanTerm = 'year') => {
    if (!immediate || !texts || texts === 'error') return;
    if (!store && resubscribe && !sticker) {
      setStickerMissing(true);
      return;
    }
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setBusyTerm(term);
    setError(null);
    setInfo(null);
    setOwnedElsewhere(false);
    setState('idle');
    try {
      const fresh = await fullSince();
      if (fresh !== undefined) await submitAsFull(term, fresh);
      else {
        trackBuy(term);
        await (sessionless
          ? submitWithoutAccount(term)
          : store
            ? submitStore(term)
            : submitStripe(term));
      }
    } catch (err) {
      if (err instanceof EmailFirst) {
        onNeedAccount?.();
        return;
      }
      track('purchase_failed');
      const couponKey = couponErrorKey(err);
      setError(couponKey ? t(couponKey) : store ? storePurchaseErrorText(err) : errorText(err));
    } finally {
      setBusy(false);
      inFlight.current = false;
    }
  };

  // „Käufe wiederherstellen“ (App Store rule): the store re-sends the purchases, our API reads them.
  // Pay first without a session: a provisional account first (an Android reinstall: P′, spec §6.3).
  const restore = async () => {
    if (sessionless ? !payFirstOn : !userId) return;
    if (inFlight.current) return;
    inFlight.current = true;
    setRestoring(true);
    setError(null);
    setInfo(null);
    setOwnedElsewhere(false);
    try {
      // Signed in under the open form (fullSince): today's restore for that account.
      const fresh = await fullSince();
      const withoutAccount = sessionless && fresh === undefined;
      if (withoutAccount) track('restore_tap');
      const id =
        fresh !== undefined ? fresh?.userId : withoutAccount ? await ensureAccount() : userId;
      if (!id) return;
      await restoreStorePurchases(id);
      const { status } = await syncStore();
      if (status === 'active') {
        if (withoutAccount) await afterPurchase(false);
        else onPaid();
      } else if (status === 'owned_elsewhere' && withoutAccount) {
        // An existing customer's purchase: it stays theirs; signing in as them takes it back.
        setOwnedElsewhere(true);
      } else setInfo(t('restoreNone'));
    } catch (err) {
      if (err instanceof EmailFirst) {
        onNeedAccount?.();
        return;
      }
      setError(storePurchaseErrorText(err));
    } finally {
      setRestoring(false);
      inFlight.current = false;
    }
  };

  /** After `owned_elsewhere`: the sign-in as the purchase's owner restores once (spec §7.1 rule 4). */
  const signInAsOwner = async () => {
    await setFlag('restoreAfterSignIn', true);
    router.push('/anmelden');
  };

  /** Pay first: the coupon check needs the account and RevenueCat (its store prices) first. */
  const beforeCoupon = async (): Promise<boolean | void> => {
    try {
      // Signed in under the open form: the coupon is checked for that account (the form follows it).
      const fresh = await fullSince();
      if (fresh !== undefined) return fresh !== null;
      const id = await ensureAccount();
      await loginPurchases(id);
      void loadPackages();
    } catch (err) {
      if (err instanceof EmailFirst) {
        onNeedAccount?.();
        return false;
      }
      throw err;
    }
  };

  if (confirmingNow)
    return (
      <Banner tone="info" testID="pay-checking">
        {t('payChecking')}
      </Banner>
    );
  if (texts === null) return <P muted>{pt('checkout.textsLoading')}</P>;
  if (texts === 'error') return <Banner tone="err">{pt('checkout.textsMissing')}</Banner>;

  // A4: never a second subscription. Say where it was bought and how to manage it.
  if (live) {
    return (
      <View style={s.form} testID="already-subscribed">
        <Banner tone="ok">{t('alreadySubscribed')}</Banner>
        <P>{providerText(live.provider)}</P>
        {isStoreProvider(live.provider) ? (
          <>
            <P muted>{t('storeManageText', { store: storeName(live.provider) })}</P>
            <Button
              variant="secondary"
              label={t('storeManageButton', { store: storeName(live.provider) })}
              onPress={() => openStoreManagement(live)}
            />
          </>
        ) : (
          <P muted>{t('manageWeb')}</P>
        )}
      </View>
    );
  }

  if (paused) {
    return (
      <View style={s.form} testID="subscription-paused">
        <Banner tone="warn">{pt('account.pausedTitle')}</Banner>
        <P>{pt('account.pausedText', { date: new Date(paused.pausedUntil) })}</P>
        <Button
          label={pt('account.pausedResume')}
          onPress={() => void Linking.openURL(paused.managementUrl)}
        />
      </View>
    );
  }

  const storeMissing = store && pkg === 'error';
  const lifetime = selectedTerm === 'lifetime';
  const monthly = selectedTerm === 'month';
  const trial = trialFor(selectedTerm);
  const yearTrial = trialFor('year');
  const monthTrial = trialFor('month');
  const planPeriodPrice = monthly
    ? t('pricePerMonth', { price: monthPrice })
    : t('payButtonYearSub', { price });
  // § 312j BGB: the button's accessible name is the full order label with the price, as before; an iOS
  // coupon buys through Apple's code sheet (the tap shows the code first), named as before.
  const iosCoupon = selectedTerm === 'year' && yearOffer?.platform === 'ios';
  const payLabel = lifetime
    ? t('lifetimePayButton', { price: lifePayPrice })
    : iosCoupon
      ? t('couponIosBuy')
      : trial
        ? `${t('payButtonMain')} – ${t('trialThen', { days: trial.days, price: planPeriodPrice })}`
        : monthly
          ? `${t('payButtonMain')} – ${planPeriodPrice}`
          : t('payButton', { price: yearPayPrice });
  const payDisabled =
    lifetime || monthly
      ? busy || !immediate || Boolean(iosStep)
      : busy ||
        !immediate ||
        Boolean(iosStep) ||
        // Without a full session the package loads after the tap (decision 4); on a paywall that opened
        // without one, a package the store did not give is read again by the tap (F1).
        (store && !sessionless && !yearOffer && (!pkg || (pkg === 'error' && !loginFirst)));
  const [consentFirst, consentRest] = firstSentence(texts.immediateStart.text);
  // A year coupon: the regular price after the first year stays above the button (§ 312j BGB), worded
  // exactly as in the coupon field.
  const yearCouponLine =
    coupon && yearOffer
      ? couponPriceLines(
          [yearOffer],
          { year: price, lifetime: lifePrice },
          couponPrices,
          yearCents,
        )[0]?.text
      : undefined;
  /** A code field exists here: the store coupon (when the server has coupons on) or Stripe's promo code. */
  const codeLink = store ? couponsOn : true;
  // The field stays while a coupon is applied or a code is typed (a tap on the link then keeps it open).
  const hasCode = store ? Boolean(coupon) : promo.trim() !== '';
  const codeShown = codeOpen || hasCode;
  return (
    <View style={s.form}>
      {state === 'failed' && <Banner tone="warn">{pt('account.confirmFailed')}</Banner>}
      {state === 'failed_store' && <Banner tone="warn">{t('storeConfirmFailed')}</Banner>}
      {state === 'ios_pending' && (
        <View style={s.facts} testID="coupon-ios-pending">
          <Banner tone="info">{iosNotYet ? t('couponIosNotYet') : t('couponIosPending')}</Banner>
          <Button
            variant="secondary"
            label={t('couponIosCheckPurchase')}
            onPress={() => void checkIosPurchase(true)}
            busy={iosChecking}
            disabled={iosChecking}
            testID="coupon-ios-check"
          />
        </View>
      )}
      {state === 'canceled' && (
        <Banner tone="info" testID="pay-canceled">
          {t('payCanceled')}
        </Banner>
      )}
      {showFeatures && <PlanFeatures />}
      {/* The plan choice (owner and lawyer 2026-12-20): yearly when the paywall opens; Lifetime only
          where the store (or Stripe) sells it. The prices are the ones the button charges. */}
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={t('groupPlan')}
        testID="plan-choice"
        style={[s.plans, (yearTrial || monthTrial) && s.plansBadged]}
      >
        <PlanOption
          testID="plan-year"
          checked={selectedTerm === 'year'}
          title={t('planCardYearlyTitle', { price: yearPayPrice })}
          sub={
            yearTrial
              ? t('trialThen', {
                  days: yearTrial.days,
                  price: t('payButtonYearSub', { price }),
                })
              : t('planCardYearlySub')
          }
          discountBadge={
            yearOffer ? t('couponDiscountBadge', { pct: coupon?.pct ?? 0 }) : undefined
          }
          trialBadge={yearTrial ? t('trialBadge', { days: yearTrial.days }) : undefined}
          onPress={() => setPlan('year')}
          disabled={busy}
        />
        {monthPkg && (
          <PlanOption
            testID="plan-month"
            checked={monthly}
            title={t('planCardMonthlyTitle', { price: monthPrice })}
            sub={
              monthTrial
                ? t('trialThen', {
                    days: monthTrial.days,
                    price: t('pricePerMonth', { price: monthPrice }),
                  })
                : t('planCardMonthlySub')
            }
            trialBadge={monthTrial ? t('trialBadge', { days: monthTrial.days }) : undefined}
            onPress={() => setPlan('month')}
            disabled={busy}
          />
        )}
        {lifetimeOffered && (
          <PlanOption
            testID="plan-lifetime"
            checked={lifetime}
            title={t('planCardLifetimeTitle', { price: lifePayPrice })}
            sub={t('planCardLifetimeSub')}
            chip={t('planCardLifetimeChip')}
            discountBadge={
              lifeOffer ? t('couponDiscountBadge', { pct: coupon?.pct ?? 0 }) : undefined
            }
            onPress={() => setPlan('lifetime')}
            disabled={busy}
          />
        )}
      </View>
      {/* The trial: when it ends, what is charged then, and how to avoid it (§ 312j BGB). */}
      {trial && (
        <TrialTimeline
          days={trial.days}
          reminderDays={offers.reminderDays}
          price={monthly ? monthPrice : price}
        />
      )}
      {lifetime && (yearTrial || monthTrial) && (
        <LifetimeNoTrial year={Boolean(yearTrial)} month={Boolean(monthTrial)} />
      )}
      {/* Never on the live server: testers see why a plan offers no trial (iPhone finding 2027-01-02). */}
      {IS_TEST_SERVER && offers.missing !== '' && (
        <Text testID="trial-test-note" style={[typeScale.caption, { color: c.muted }]}>
          {t('footerDevNote', { text: offers.missing })}
        </Text>
      )}
      {/* § 312j BGB: price, term and renewal stay visible directly under the plans, before the button. */}
      <View testID="pay-facts" style={s.facts}>
        {selectedTerm === 'year' && yearCouponLine && (
          <Text testID="pay-facts-coupon" style={[typeScale.caption, { color: c.muted }]}>
            {yearCouponLine}
          </Text>
        )}
        {/* PAngV § 6: the price includes VAT. Yearly: the plan header's wording before 2026-12-20, with
            the regular yearly price (the store's own where the store sells it). */}
        <Text testID="pay-facts-vat" style={[typeScale.caption, { color: c.muted }]}>
          {lifetime
            ? t('lifetimePriceInclVat', { price: lifePayPrice })
            : monthly
              ? t('monthlyPriceInclVat', { price: monthPrice })
              : pt('landing.priceInclVat', { price })}
        </Text>
        <Text testID="pay-facts-term" style={[typeScale.caption, { color: c.muted }]}>
          {lifetime
            ? t('lifetimeNoRenew')
            : monthly
              ? t('monthlyTerm')
              : `${pt('checkout.summaryTerm')} · ${t('paywallYearly')}`}
        </Text>
      </View>
      {/* Every contract text word for word, one tap away in a sheet (owner and lawyer 2026-12-20). */}
      <Pressable
        testID="pay-details"
        accessibilityRole="button"
        accessibilityLabel={t('paywallDetails')}
        onPress={() => setDetailsOpen(true)}
        style={({ pressed }) => [
          s.fold,
          { backgroundColor: c.glass, borderColor: c.glassBorder, opacity: pressed ? 0.85 : 1 },
        ]}
      >
        <Text style={[typeScale.label, s.flex, { color: c.fg }]}>{t('paywallDetails')}</Text>
        <Icon name="chevronRight" size={18} color={c.tileBlueFg} />
      </Pressable>
      {/* TODO [LEGAL REVIEW: mandatory immediate-start consent] text comes from legal_texts */}
      {/* The first sentence, the rest after „Mehr lesen“; screen readers always get the whole text. */}
      <Check
        label={texts.immediateStart.text}
        text={
          consentRest ? (
            <>
              {consentOpen ? texts.immediateStart.text : consentFirst}{' '}
              <Text
                testID="consent-more"
                accessibilityRole="button"
                accessibilityState={{ expanded: consentOpen }}
                onPress={() => setConsentOpen((o) => !o)}
                style={[s.inlineLink, { color: c.tileBlueFg }]}
              >
                {consentOpen ? t('consentLess') : t('consentMore')}
              </Text>
            </>
          ) : undefined
        }
        checked={immediate}
        onChange={setImmediate}
        disabled={busy}
        testID="immediate-start"
      />
      {!store && resubscribe && (
        <>
          <Choice
            legend={pt('checkout.stickerQuestion')}
            options={['keep', 'replace'] as const}
            value={sticker}
            disabled={busy}
            onChange={(v) => {
              setSticker(v);
              setStickerMissing(false);
            }}
            label={(v) => (v === 'keep' ? pt('checkout.stickerYes') : pt('checkout.stickerNo'))}
          />
          {sticker === 'replace' && <P muted>{pt('checkout.stickerNoHint')}</P>}
          {stickerMissing && <Banner tone="err">{pt('checkout.stickerRequired')}</Banner>}
        </>
      )}
      {storeMissing && <Banner tone="warn">{t('storeUnavailable')}</Banner>}
      {error && <Banner tone="err">{error}</Banner>}
      {info && <Banner tone="info">{info}</Banner>}
      {ownedElsewhere && (
        <View style={s.facts} testID="restore-owned-elsewhere">
          <Banner tone="warn">
            {t('storeErrOtherAccount', {
              store: storeName(Platform.OS === 'ios' ? 'app_store' : 'play_store'),
            })}
          </Banner>
          <Button
            variant="secondary"
            label={t('obHaveAccount')}
            onPress={() => void signInAsOwner()}
            testID="restore-sign-in"
          />
        </View>
      )}
      {iosStep && iosStep.offer.platform === 'ios' && (
        <View style={s.facts} testID="coupon-ios-step">
          <Text style={[typeScale.label, { color: c.fg }]}>{t('couponIosCodeTitle')}</Text>
          <Text
            selectable
            style={[typeScale.title, { color: c.fg, letterSpacing: 1 }]}
            testID="coupon-ios-code"
          >
            {iosStep.offer.ios.appleCode}
          </Text>
          <Text style={[typeScale.caption, { color: c.muted }]}>
            {t('couponIosCopied')} · {t('couponIosHint')}
          </Text>
          <Button
            variant="accent"
            label={t('couponIosContinue')}
            onPress={() => void continueIos()}
            busy={busy}
            disabled={busy}
            testID="coupon-ios-continue"
          />
        </View>
      )}
      {/* § 312j BGB: one button for the chosen plan, naming the obligation to pay and the price. */}
      <PayButton
        label={payLabel}
        main={iosCoupon ? t('couponIosBuy') : t('payButtonMain')}
        sub={
          lifetime
            ? t('payButtonOnceSub', { price: lifePayPrice })
            : trial
              ? t('trialThen', { days: trial.days, price: planPeriodPrice })
              : monthly
                ? planPeriodPrice
                : t('payButtonYearSub', { price: yearPayPrice })
        }
        accent={lifetime}
        onPress={() => void submit(selectedTerm)}
        busy={busy && busyTerm === selectedTerm}
        disabled={payDisabled}
      />
      {/* Under the button: once the box is ticked it goes without leaving an empty block (simulator
          screen test 2026-12-20, D3); nothing above it moves. */}
      {!immediate && (
        <View testID="immediate-required">
          <Text style={[typeScale.caption, { color: c.muted, textAlign: 'center' }]}>
            {pt('checkout.immediateRequired')}
          </Text>
        </View>
      )}
      <View style={s.secure}>
        <Icon name="lock" size={16} color={c.muted} />
        <Text style={[typeScale.caption, { color: c.muted, flexShrink: 1 }]}>
          {/* Lifetime is paid once: no „Abo“ to manage (owner's recording 2026-12-20). */}
          {store
            ? Platform.OS === 'ios'
              ? t(lifetime ? 'payStoreSecureIosLifetime' : 'payStoreSecureIos')
              : t(lifetime ? 'payStoreSecureAndroidLifetime' : 'payStoreSecureAndroid')
            : t('paySecure')}
        </Text>
      </View>
      <View style={s.links}>
        {codeLink && (
          <>
            <SmallLink
              label={t('couponLabel')}
              onPress={() => setCodeOpen(hasCode || !codeShown)}
              expanded={codeShown}
              testID="coupon-link"
            />
            <Text style={[typeScale.caption, { color: c.muted }]}>·</Text>
          </>
        )}
        <SmallLink
          label={pt('common.footer.terms')}
          role="link"
          onPress={() => void openInBrowser('/agb')}
        />
        <Text style={[typeScale.caption, { color: c.muted }]}>·</Text>
        <SmallLink
          label={pt('common.footer.privacy')}
          role="link"
          onPress={() => void openInBrowser('/datenschutz')}
        />
      </View>
      {/* The code field opens here from „Gutscheincode“; it stays while a coupon or code is in it. */}
      {store && (
        <CouponField
          applied={coupon}
          onChange={changeCoupon}
          full={{ year: price, lifetime: lifePrice }}
          fullYearCents={yearCents}
          storePrices={couponPrices}
          disabled={busy}
          // Without a full session /v1/app/config is not readable: the signup mode says whether
          // coupons are on (decision 5), and the check first needs the account.
          enabled={sessionless ? payFirstOn && signupMode?.couponsEnabled === true : undefined}
          beforeCheck={sessionless ? beforeCoupon : undefined}
          open={codeOpen}
          onOpenChange={setCodeOpen}
          onEnabledChange={setCouponsOn}
        />
      )}
      {!store && codeShown && (
        <Field
          label={pt('checkout.promoLabel')}
          optional={pt('common.optional')}
          value={promo}
          onChangeText={setPromo}
          editable={!busy}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={40}
          ltr
        />
      )}
      {store && (
        <SmallLink
          label={t('restorePurchases')}
          onPress={() => void restore()}
          busy={restoring}
          disabled={sessionless ? !payFirstOn || busy : !userId}
          testID="restore"
        />
      )}
      <PayDetailsSheet
        visible={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        lifetime={lifetime}
        monthly={monthly}
        texts={texts}
      />
    </View>
  );
}

/**
 * One plan of the paywall's choice (canvas `.opt`): a radio, „Jährlich · 19,99 €“ with its sub line, and
 * an optional yellow chip. The chosen one has a blue rim, a soft blue ring and a filled dot.
 */
function PlanOption({
  title,
  sub,
  chip,
  discountBadge,
  trialBadge,
  checked,
  onPress,
  disabled,
  testID,
}: {
  title: string;
  sub: string;
  chip?: string;
  /** A coupon applied to this term (e.g. the Christmas campaign): a small "−25 %" corner badge. */
  discountBadge?: string;
  /** The store's free trial for this plan: a solid yellow corner badge. */
  trialBadge?: string;
  checked: boolean;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}) {
  const c = useTheme();
  return (
    <View style={[s.ring, { borderColor: checked ? c.tileBlue : 'transparent' }]}>
      {(discountBadge || trialBadge) && (
        <View
          style={[s.optBadge, { backgroundColor: discountBadge ? YELLOW_CHIP.bg : c.accent }]}
          pointerEvents="none"
        >
          <Text
            style={[
              typeScale.caption,
              { color: discountBadge ? YELLOW_CHIP.fg : c.accentFg, fontWeight: '700' },
            ]}
          >
            {discountBadge ?? trialBadge}
          </Text>
        </View>
      )}
      <Pressable
        testID={testID}
        accessibilityRole="radio"
        accessibilityLabel={[title, sub, chip, discountBadge].filter(Boolean).join(', ')}
        accessibilityState={{ checked, disabled: Boolean(disabled) }}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          s.opt,
          {
            backgroundColor: checked ? c.planCardBg : c.glass,
            borderColor: checked ? c.highlight : c.glassBorder,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <View style={[s.radio, { borderColor: checked ? c.highlight : c.muted }]}>
          {checked && <View style={[s.radioDot, { backgroundColor: c.highlight }]} />}
        </View>
        <View style={s.optText}>
          <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]}>{title}</Text>
          <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>{sub}</Text>
        </View>
        {chip ? (
          <View style={s.optChip}>
            <Chip tone="yellow">{chip}</Chip>
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

/**
 * The paywall's one order button: „Zahlungspflichtig bestellen“ large, the price small under it; blue for
 * the yearly plan, the logo's yellow for Lifetime. The accessible name is the full § 312j label.
 */
function PayButton({
  label,
  main,
  sub,
  accent,
  onPress,
  busy,
  disabled,
}: {
  label: string;
  main: string;
  sub: string;
  accent: boolean;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  const c = useTheme();
  const fg = accent ? c.accentFg : c.actionFg;
  return (
    <Pressable
      testID="pay"
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled || busy), busy: Boolean(busy) }}
      disabled={disabled || busy}
      onPress={onPress}
      style={({ pressed }) => [
        s.pay,
        {
          backgroundColor: accent ? c.accent : c.action,
          opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {busy ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          <Text style={[typeScale.body, s.payMain, { color: fg }]}>{main}</Text>
          <Text style={[typeScale.caption, s.paySub, { color: fg }]}>{sub}</Text>
        </>
      )}
    </Pressable>
  );
}

/** A small text link with a touch target of at least 24 pt (the links row, „Käufe wiederherstellen“). */
function SmallLink({
  label,
  onPress,
  role = 'button',
  expanded,
  busy,
  disabled,
  testID,
}: {
  label: string;
  onPress: () => void;
  role?: 'button' | 'link';
  expanded?: boolean;
  busy?: boolean;
  disabled?: boolean;
  testID?: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole={role}
      accessibilityState={{
        disabled: Boolean(disabled || busy),
        busy: Boolean(busy),
        ...(expanded === undefined ? {} : { expanded }),
      }}
      disabled={disabled || busy}
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [s.smallLink, { opacity: disabled ? 0.5 : pressed ? 0.7 : 1 }]}
    >
      {busy ? (
        <ActivityIndicator color={c.tileBlueFg} />
      ) : (
        <Text style={[typeScale.caption, s.smallLinkText, { color: c.tileBlueFg }]}>{label}</Text>
      )}
    </Pressable>
  );
}

/**
 * „Vertrag, Verlängerung und Widerruf“ as a bottom sheet (owner and lawyer 2026-12-20): term and renewal
 * (the server's rule, or for Lifetime that nothing renews), the sticker, and the withdrawal, every text
 * word for word. Closes with the ✕, a tap on the dimmed page, or Android's back.
 */
function PayDetailsSheet({
  visible,
  onClose,
  lifetime,
  monthly,
  texts,
}: {
  visible: boolean;
  onClose: () => void;
  lifetime: boolean;
  monthly: boolean;
  texts: CheckoutTexts;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const body = [typeScale.label, { color: c.muted, fontWeight: '400' as const, lineHeight: 22 }];
  return (
    <Modal
      visible={visible}
      animationType={reduced ? 'none' : 'slide'}
      transparent
      onRequestClose={onClose}
    >
      <View style={[s.scrim, { backgroundColor: c.scrim }]}>
        <Pressable
          style={s.flex}
          accessibilityRole="button"
          accessibilityLabel={t('close')}
          onPress={onClose}
          testID="pay-details-backdrop"
        />
        <View
          testID="pay-details-sheet"
          accessibilityViewIsModal
          style={[s.sheet, { backgroundColor: c.surface, borderColor: c.sheetRim }]}
        >
          <SafeAreaView edges={['bottom']} style={s.sheetInner}>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no-hide-descendants"
              style={[s.grabber, { backgroundColor: c.grabber }]}
            />
            <ScrollView contentContainerStyle={s.sheetBody}>
              <View style={s.sheetHead}>
                <Text
                  accessibilityRole="header"
                  style={[typeScale.heading, s.flex, { color: c.fg }]}
                >
                  {t('paywallDetails')}
                </Text>
                <Pressable
                  testID="pay-details-close"
                  accessibilityRole="button"
                  accessibilityLabel={t('close')}
                  hitSlop={8}
                  onPress={onClose}
                  style={[s.close, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
                >
                  <Icon name="close" size={20} color={c.fg} />
                </Pressable>
              </View>
              <View style={s.lsec} testID="pay-details-renewal">
                <Text style={[typeScale.label, { color: c.fg }]}>{t('payDetailsRenewal')}</Text>
                <Text style={body}>
                  {lifetime
                    ? t('lifetimeNoRenew')
                    : (monthly && texts.renewalRuleMonthly) || texts.renewalRule}
                </Text>
              </View>
              <View
                style={[s.lsec, s.lsecRule, { borderTopColor: c.separator }]}
                testID="pay-details-sticker"
              >
                <Text style={[typeScale.label, { color: c.fg }]}>{t('payDetailsSticker')}</Text>
                {/* TODO [LEGAL REVIEW] price breakdown (B2) */}
                <Text style={body}>{stickerValueText()}</Text>
                {/* TODO [LEGAL REVIEW] § 312g Abs. 2 Nr. 1 BGB: info line next to the consent, no checkbox (B3). */}
                {/* (In this sheet since 2026-12-20, owner and lawyer; still no checkbox.) */}
                <Text style={body}>{t('stickerNotice')}</Text>
              </View>
              <View
                style={[s.lsec, s.lsecRule, { borderTopColor: c.separator }]}
                testID="pay-details-withdrawal"
              >
                <Text style={[typeScale.label, { color: c.fg }]}>{t('payDetailsWithdrawal')}</Text>
                <Text style={body}>
                  {pt('checkout.withdrawalNotice')}{' '}
                  <Text
                    style={[s.inlineLink, { color: c.tileBlueFg }]}
                    accessibilityRole="link"
                    onPress={() => void openInBrowser('/widerruf')}
                  >
                    {pt('checkout.withdrawalLink')}
                  </Text>
                  . {texts.terms.text}
                </Text>
              </View>
            </ScrollView>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

/**
 * „Vertrag“ (owner decision 2026-11-21): one card instead of separate withdrawal and cancel cards.
 * While the withdrawal period runs (`withdrawalOpenUntil` in the future) „Vertrag widerrufen“ stays on
 * it, as visible as „Vertrag hier kündigen“ (§ 356a BGB: permanently available, prominently placed,
 * on the interface where the contract was concluded); afterwards only the cancel part remains.
 *
 * Store subscriptions (A6, Apple/Google are the seller): both buttons stay, but „Vertrag hier
 * kündigen“ leads to the store's subscription management and „Vertrag widerrufen“ to the store's
 * refund route (our refund calculation is for website subscriptions only). The screens behind
 * `onWithdraw` / `onCancel` show the same, with our own forms kept below.
 */
export function ContractCard({
  sub,
  onWithdraw,
  onCancel,
  now = new Date(),
}: {
  sub: SubscriptionSummary;
  onWithdraw: () => void;
  onCancel: () => void;
  now?: Date;
}) {
  const withdrawal =
    sub.withdrawalOpenUntil && new Date(sub.withdrawalOpenUntil) > now
      ? sub.withdrawalOpenUntil
      : null;
  const store = isStoreProvider(sub.provider);
  const name = storeName(sub.provider);
  return (
    <Card>
      <Title>{t('contractTitle')}</Title>
      {/* TODO [LEGAL REVIEW] § 356a BGB withdrawal button wording, placement and the date shown. */}
      {withdrawal && (
        <View style={s.part} testID="contract-withdraw">
          <P>{t('withdrawUntil', { date: longDate(withdrawal) })}</P>
          {store && <P muted>{storeWithdrawText(sub)}</P>}
          <Button
            variant="secondary"
            label={t('withdrawButton')}
            onPress={onWithdraw}
            testID="withdraw"
          />
        </View>
      )}
      {/* TODO [LEGAL REVIEW] § 312k BGB cancellation text (annual renewal, end of the paid year). */}
      {sub.provider === 'complimentary' ? (
        <View style={s.part} testID="contract-complimentary">
          <P>{t('complimentaryNothingToCancel')}</P>
        </View>
      ) : sub.lifetime ? (
        <View style={s.part} testID="contract-lifetime">
          <P>{t('lifetimeNothingToCancel')}</P>
        </View>
      ) : store ? (
        <View style={s.part} testID="contract-cancel-store">
          {sub.cancelAtPeriodEnd && sub.currentPeriodEnd && (
            <P>{pt('account.endsOn', { date: new Date(sub.currentPeriodEnd) })}</P>
          )}
          <P muted>{t('storeManageText', { store: name })}</P>
          <Button
            variant="secondary"
            label={t('cancelButton')}
            onPress={() => openStoreManagement(sub)}
            accessibilityHint={t('storeCancelButton', { store: name })}
            testID="cancel"
          />
        </View>
      ) : sub.cancelAtPeriodEnd ? (
        sub.currentPeriodEnd && (
          <P>{pt('account.endsOn', { date: new Date(sub.currentPeriodEnd) })}</P>
        )
      ) : (
        <View style={s.part} testID="contract-cancel">
          <P>{pt('account.cancelText')}</P>
          <Button
            variant="secondary"
            label={t('cancelButton')}
            onPress={onCancel}
            testID="cancel"
          />
        </View>
      )}
    </Card>
  );
}

/**
 * „Über Widerruf und Erstattung entscheidet {store}“ for a store purchase. A legal text: Lifetime keeps the
 * lawyer-approved wording too; a Lifetime variant („Diesen Tarif“) waits for the lawyer (2026-12-21,
 * LEGAL_REVIEW.md §25).
 */
export const storeWithdrawText = (sub: SubscriptionSummary) =>
  t('storeWithdrawText', { store: storeName(sub.provider) });

/** „Belege für Ihr Abo“ from the store, or for Lifetime „für Ihren Kauf“ (2026-12-20). */
export const storeReceiptsText = (sub: SubscriptionSummary | null | undefined) =>
  t(isLifetimePlan(sub) ? 'storeReceiptsLifetime' : 'storeReceipts', {
    store: storeName(sub?.provider),
  });

/** The store's refund route for a store subscriber (A6): Apple „Problem melden“, Google Play orders. */
export function StoreRefundCard({ sub }: { sub: SubscriptionSummary }) {
  const url = refundRouteUrl(sub);
  if (!isStoreProvider(sub.provider) || !url) return null;
  const name = storeName(sub.provider);
  return (
    <Card>
      <View testID="store-refund" style={s.part}>
        <P>{storeWithdrawText(sub)}</P>
        <Button
          label={t('storeRefundButton', { store: name })}
          onPress={() => void Linking.openURL(url)}
        />
      </View>
    </Card>
  );
}

/** The store's subscription management for a store subscriber (A6, „Vertrag hier kündigen“). */
export function StoreManageCard({ sub }: { sub: SubscriptionSummary }) {
  if (!isStoreProvider(sub.provider)) return null;
  const name = storeName(sub.provider);
  return (
    <Card>
      <View testID="store-manage" style={s.part}>
        <P>{t('storeManageText', { store: name })}</P>
        <Button
          label={t('storeManageButton', { store: name })}
          onPress={() => openStoreManagement(sub)}
        />
      </View>
    </Card>
  );
}

const s = StyleSheet.create({
  part: { gap: 8 },
  info: { gap: 6 },
  line: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  eyebrow: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  form: { gap: 12 },
  flex: { flex: 1 },
  facts: { gap: 4 },
  // The plan cards (canvas `.opt`): the ring hangs outside the card, so the cards line up with the page.
  plans: { gap: 2, marginHorizontal: -4, marginVertical: -4 },
  // Room for the corner badges above each card.
  plansBadged: { gap: 8, marginTop: 4 },
  ring: { borderWidth: 4, borderRadius: 24 },
  opt: {
    minHeight: touch.min,
    borderWidth: 1.5,
    borderRadius: 20,
    paddingHorizontal: space.lg,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  optText: { flex: 1, flexShrink: 1, gap: 2 },
  optChip: { flexShrink: 1, maxWidth: '45%' },
  optBadge: {
    position: 'absolute',
    top: -8,
    right: 10,
    zIndex: 1,
    borderRadius: 999,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  fold: {
    minHeight: touch.min,
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: 14,
    paddingVertical: space.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inlineLink: { fontWeight: '600' },
  pay: {
    minHeight: 62,
    borderRadius: radius.pill,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  payMain: { fontWeight: '700', fontSize: 18, textAlign: 'center' },
  paySub: { fontWeight: '600', textAlign: 'center' },
  secure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    columnGap: 6,
  },
  smallLink: { minHeight: 32, alignSelf: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  smallLinkText: { fontWeight: '600', textAlign: 'center' },
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderTopWidth: 1,
  },
  sheetInner: { flexShrink: 1 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: space.md },
  sheetBody: { paddingHorizontal: 22, paddingTop: space.md, paddingBottom: space.xxl },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginBottom: space.xs },
  close: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lsec: { paddingVertical: space.md, gap: space.xs },
  lsecRule: { borderTopWidth: 1 },
  features: { gap: 8 },
  feature: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
