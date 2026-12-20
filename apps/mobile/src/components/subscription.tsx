import {
  LIFETIME_PRICE_CENTS,
  PLAN_PRICE_CENTS,
  STORE_LIFETIME_PRICE_CENTS,
  STORE_PLAN_PRICE_CENTS,
  type PlanTerm,
} from '@parkshield/shared/plans';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, StyleSheet, Text, View } from 'react-native';
import type { PurchasesPackage } from 'react-native-purchases';
import { ApiError, api } from '@/lib/api';
import { useOptionalAuth } from '@/lib/auth';
import {
  STICKER_VALUE_CENTS,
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
import { space, type as typeScale } from '@/theme/tokens';
import { CouponField } from './coupon-field';
import { Badge, Check, Choice, Field } from './form';
import { Icon } from './icons';
import { LifetimeOffer } from './lifetime-offer';
import { Collapsible } from './list';
import { Banner, Button, Card, P, Title, useTheme } from './ui';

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
  const key = storeErrorKey(err);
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
}

export type CheckoutState =
  | 'idle'
  | 'confirming'
  | 'failed'
  | 'canceled'
  | 'failed_store'
  // iOS coupon: Apple's code sheet was opened; whether anything was bought is known only after a sync.
  | 'ios_pending';

/**
 * § 312j BGB checkout (P3, P7) as one plan card like the website's (owner 2026-11-28): the plan with
 * its price and features, then price, term and renewal right above the buttons, together with the
 * versioned immediate-start declaration (required, never pre-ticked) and the sticker notice (B3, no extra
 * checkbox), then the yellow „Zahlungspflichtig bestellen“ and the Lifetime button. AGB and privacy links
 * stay visible under the card; the withdrawal notice and the voucher code fold away under „Details“.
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
}: {
  onPaid: () => void;
  /** Pay first: a purchase without a verified e-mail continues on „Konto sichern“. */
  onSecure?: () => void;
  /** Pay first not possible without an account (switch off, no store billing): the e-mail sign-up. */
  onNeedAccount?: () => void;
  /** The plan's feature list in the card; the paywall shows its own four benefits instead. */
  showFeatures?: boolean;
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
  const [busyTerm, setBusyTerm] = useState<PlanTerm>('year');
  const [sticker, setSticker] = useState<'keep' | 'replace' | null>(null);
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
  // Without a full session the store is not asked before the tap: both buttons stay (decision 4).
  const lifetimeOffered = !store || sessionless || Boolean(lifePkg) || Boolean(lifeOffer);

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
        setState('idle');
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
  const submitStore = async (term: PlanTerm, account?: string, fresh?: Loaded) => {
    let known = fresh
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
    if (!account && !offer && (!known || known === 'error')) {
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
    const chosen = account ? await loadPackages(term) : (known as PurchasesPackage);
    if (!chosen) throw notOffered();
    const r = await purchaseYearly(chosen, id);
    if (r === 'canceled') setState('canceled');
    else if (account) await afterPurchase();
    else await confirm(syncStore);
  };

  /** Pay first, no full session: the provisional account and the store, or the e-mail sign-up. */
  const submitWithoutAccount = async (term: PlanTerm) => {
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
  const submitAsFull = async (term: PlanTerm, fresh: Loaded | null) => {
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
        setState('idle');
        // Pay first: found by this sync, so „Konto sichern“ follows without another one.
        if (sessionless) await afterPurchase(false);
        else onPaid();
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

  const submitStripe = async (term: PlanTerm) => {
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
  const trackBuy = (term: PlanTerm) =>
    track(term === 'lifetime' ? 'paywall_buy_lifetime' : 'paywall_buy_year');

  const submit = async (term: PlanTerm = 'year') => {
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

  if (state === 'confirming') return <Banner tone="info">{t('payChecking')}</Banner>;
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
      {/* One card like the website's pricing card (owner 2026-11-28): the plan, then everything § 312j
          BGB needs directly above the buttons, then both buttons. */}
      <View
        testID="plan-card"
        style={[s.card, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
      >
        <PlanHeader price={price} />
        {showFeatures && <PlanFeatures />}
        <View style={[s.rule, { backgroundColor: c.border }]} />
        {/* Price, term and renewal stay visible directly above „Zahlungspflichtig bestellen“. */}
        <View style={s.facts} testID="pay-facts">
          <Text style={[typeScale.caption, { color: c.muted }]}>
            {`${t('paywallYearly')} · ${pt('checkout.summaryTerm')}`}
          </Text>
          <Text style={[typeScale.caption, { color: c.muted }]}>
            <Text style={{ fontWeight: '700', color: c.fg }}>{pt('checkout.summaryRenewal')}:</Text>{' '}
            {texts.renewalRule}
          </Text>
          {/* TODO [LEGAL REVIEW] price breakdown (B2) */}
          <Text style={[typeScale.caption, { color: c.muted }]}>{stickerValueText()}</Text>
        </View>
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
          />
        )}
        {/* TODO [LEGAL REVIEW: mandatory immediate-start consent] text comes from legal_texts */}
        <Check
          label={texts.immediateStart.text}
          checked={immediate}
          onChange={setImmediate}
          disabled={busy}
          testID="immediate-start"
        />
        {/* TODO [LEGAL REVIEW] § 312g Abs. 2 Nr. 1 BGB: info line next to the consent, no checkbox (B3). */}
        <View testID="sticker-notice">
          <Text style={[typeScale.caption, { color: c.muted }]}>{t('stickerNotice')}</Text>
        </View>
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
        {/* § 312j BGB: the button names the obligation to pay and the price. */}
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
        <Button
          variant="accent"
          label={
            yearOffer?.platform === 'ios'
              ? t('couponIosBuy')
              : t('payButton', { price: yearPayPrice })
          }
          onPress={() => void submit('year')}
          busy={busy && busyTerm === 'year'}
          disabled={
            busy ||
            !immediate ||
            Boolean(iosStep) ||
            // Without a full session the package loads after the tap (decision 4); on a paywall that
            // opened without one, a package the store did not give is read again by the tap (F1).
            (store && !sessionless && !yearOffer && (!pkg || (pkg === 'error' && !loginFirst)))
          }
          testID="pay"
        />
        {lifetimeOffered && (
          <LifetimeOffer
            price={lifePayPrice}
            yearCents={yearCents}
            firstYearCents={yearOffer ? (couponCents.year ?? yearOffer.priceCents) : yearCents}
            lifetimeCents={lifeOffer ? (couponCents.lifetime ?? lifeOffer.priceCents) : lifeCents}
            onPress={() => void submit('lifetime')}
            busy={busy && busyTerm === 'lifetime'}
            disabled={busy || !immediate || Boolean(iosStep)}
          />
        )}
        {/* QA 2026-11-25: the hint keeps its space once the box is ticked, so nothing below it jumps. */}
        <View
          testID="immediate-required"
          style={{ opacity: immediate ? 0 : 1 }}
          accessibilityElementsHidden={immediate}
          importantForAccessibility={immediate ? 'no-hide-descendants' : 'auto'}
        >
          <Text style={[typeScale.caption, { color: c.muted, textAlign: 'center' }]}>
            {pt('checkout.immediateRequired')}
          </Text>
        </View>
      </View>
      <View style={s.secure}>
        <Icon name="lock" size={16} color={c.muted} />
        <Text style={[typeScale.caption, { color: c.muted, flexShrink: 1 }]}>
          {store
            ? Platform.OS === 'ios'
              ? t('payStoreSecureIos')
              : t('payStoreSecureAndroid')
            : t('paySecure')}
        </Text>
      </View>
      <P muted>
        <Text style={s.link} accessibilityRole="link" onPress={() => void openInBrowser('/agb')}>
          {pt('common.footer.terms')}
        </Text>{' '}
        ·{' '}
        <Text
          style={s.link}
          accessibilityRole="link"
          onPress={() => void openInBrowser('/datenschutz')}
        >
          {pt('common.footer.privacy')}
        </Text>
      </P>
      {store && (
        <Button
          variant="ghost"
          label={t('restorePurchases')}
          onPress={() => void restore()}
          busy={restoring}
          disabled={sessionless ? !payFirstOn || busy : !userId}
          testID="restore"
        />
      )}
      <Collapsible title={t('paywallDetails')} center testID="pay-details">
        <P muted>
          {pt('checkout.withdrawalNotice')}{' '}
          <Text
            style={s.link}
            accessibilityRole="link"
            onPress={() => void openInBrowser('/widerruf')}
          >
            {pt('checkout.withdrawalLink')}
          </Text>
          . {texts.terms.text}
        </P>
        {!store && (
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
      </Collapsible>
    </View>
  );
}

/**
 * The top of the plan card, like the website's: „ParkShield“, „Alles inklusive, für ein Fahrzeug“ and
 * the price set large with „/ Jahr inkl. 19 % MwSt.“ (the store's own price when the store sells it).
 */
function PlanHeader({ price }: { price: string }) {
  const c = useTheme();
  const line = pt('landing.priceInclVat', { price });
  const at = line.indexOf(price);
  return (
    <View
      accessible
      accessibilityLabel={`${t('planName')} · ${t('planPriceLine', { price })}`}
      testID="price-line"
      style={{ gap: 2 }}
    >
      <Text style={[typeScale.title, { color: c.fg }]}>{t('planName')}</Text>
      <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
        {pt('landing.planFor')}
      </Text>
      {/* Price and „/ Jahr inkl. 19 % MwSt.“ side by side (the small text wraps on its own, never
          under the big line height of the price). */}
      <View style={s.priceRow}>
        {at > 0 && (
          <Text style={[typeScale.body, { color: c.muted }]}>{line.slice(0, at).trim()}</Text>
        )}
        <Text style={[typeScale.title, s.price, { color: c.fg }]}>{price}</Text>
        <Text style={[typeScale.body, s.priceSuffix, { color: c.muted }]}>
          {at < 0 ? line : line.slice(at + price.length).trim()}
        </Text>
      </View>
    </View>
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
          {store && <P muted>{t('storeWithdrawText', { store: name })}</P>}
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

/** The store's refund route for a store subscriber (A6): Apple „Problem melden“, Google Play orders. */
export function StoreRefundCard({ sub }: { sub: SubscriptionSummary }) {
  const url = refundRouteUrl(sub);
  if (!isStoreProvider(sub.provider) || !url) return null;
  const name = storeName(sub.provider);
  return (
    <Card>
      <View testID="store-refund" style={s.part}>
        <P>{t('storeWithdrawText', { store: name })}</P>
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
  card: { borderRadius: 22, borderWidth: 1, padding: space.lg, gap: space.md },
  rule: { height: StyleSheet.hairlineWidth },
  facts: { gap: 4 },
  price: { fontSize: 40, lineHeight: 46 },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    columnGap: space.sm,
    marginTop: space.sm,
  },
  priceSuffix: { flexShrink: 1, marginBottom: 6 },
  link: { textDecorationLine: 'underline', fontWeight: '700' },
  secure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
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
