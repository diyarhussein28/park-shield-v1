import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  type PurchasesPackage,
  type SubscriptionOption,
} from 'react-native-purchases';
import { api } from './api';
import { IS_TEST_SERVER } from './config';
import { monthlyPackage } from './purchases';

/**
 * The store's free trial of a package, only when this customer can have it (docs/superpowers/specs/
 * 2027-01-01-monthly-trial-design.md). The store decides who is eligible; the app never does.
 */
export interface StoreTrial {
  days: number;
  /** Google Play: the offer to buy. Apple applies its introductory offer to the normal purchase. */
  option?: SubscriptionOption;
}

const UNIT_DAYS: Record<string, number> = { DAY: 1, WEEK: 7, MONTH: 30, YEAR: 365 };

/** Google Play lists only the offers this account can use; the trial is the one that starts free. */
function playTrial(pkg: PurchasesPackage): StoreTrial | null {
  const option = pkg.product.subscriptionOptions?.find((o) => o.freePhase);
  const period = option?.freePhase?.billingPeriod;
  const days = period ? period.value * (UNIT_DAYS[period.unit] ?? 0) : 0;
  return option && days > 0 ? { days, option } : null;
}

/** Why a package shows no trial: only for the note on test builds. */
export type NoTrial = 'no_package' | 'off' | 'no_offer' | 'ineligible' | 'unknown' | 'error';
type TrialAnswer = { trial: StoreTrial } | { trial: null; why: NoTrial };
const none = (why: NoTrial): TrialAnswer => ({ trial: null, why });

/** Waits before the store is asked again when it gave no answer (an error, or „unknown“). */
const RETRY_MS = [500, 1_500];

async function appleTrial(pkg: PurchasesPackage): Promise<TrialAnswer> {
  const intro = pkg.product.introPrice;
  if (!intro || intro.price !== 0) return none('no_offer');
  const days = intro.periodNumberOfUnits * (UNIT_DAYS[intro.periodUnit] ?? 0) * (intro.cycles || 1);
  if (days <= 0) return none('no_offer');
  const id = pkg.product.identifier;
  let why: NoTrial = 'unknown';
  for (let n = 0; n <= RETRY_MS.length; n++) {
    if (n) await new Promise((r) => setTimeout(r, RETRY_MS[n - 1]));
    const answer = await Purchases.checkTrialOrIntroductoryPriceEligibility([id]).catch(() => null);
    const status = answer?.[id]?.status;
    if (status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE)
      return { trial: { days } };
    // A „no“ is final: the SDK keeps it for the whole app run, so asking again changes nothing.
    if (status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_INELIGIBLE)
      return none('ineligible');
    if (status === INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS)
      return none('no_offer');
    why = answer ? 'unknown' : 'error';
  }
  return none(why);
}

/**
 * `enabled` is the server's switch. Apple applies an eligible trial to every purchase whatever our switch
 * says, so on iOS an eligible trial is always shown.
 */
async function trialOf(pkg: PurchasesPackage | null, enabled: boolean): Promise<TrialAnswer> {
  if (!pkg) return none('no_package');
  try {
    if (Platform.OS === 'ios') return await appleTrial(pkg);
    if (!enabled) return none('off');
    const trial = playTrial(pkg);
    return trial ? { trial } : none('no_offer');
  } catch {
    return none('error');
  }
}

export interface StoreOffers {
  monthly: PurchasesPackage | null;
  yearTrial: StoreTrial | null;
  monthTrial: StoreTrial | null;
  /** Days before the end when our reminder goes out (`trial.reminder_days`). */
  reminderDays: number;
  /** For testers: why a plan shows no trial, e.g. „yearly: no_offer, monthly: ineligible, store: USA“. */
  missing: string;
}

const NONE: StoreOffers = {
  monthly: null,
  yearTrial: null,
  monthTrial: null,
  reminderDays: 2,
  missing: '',
};

/** The monthly plan and the trials next to the loaded yearly package; nothing until the store answered. */
export function useStoreOffers(year: PurchasesPackage | null): StoreOffers {
  const [offers, setOffers] = useState<{ for: PurchasesPackage; value: StoreOffers } | null>(null);
  useEffect(() => {
    if (!year) return;
    let on = true;
    void (async () => {
      const mode = await api<{
        monthlyEnabled?: boolean;
        trialEnabled?: boolean;
        trialReminderDays?: number;
      }>('/v1/app/config').catch(() => null);
      const monthly = mode?.monthlyEnabled ? await monthlyPackage().catch(() => null) : null;
      const [y, m] = await Promise.all([
        trialOf(year, mode?.trialEnabled === true),
        trialOf(monthly, mode?.trialEnabled === true),
      ]);
      const missing = [
        y.trial ? '' : `yearly: ${y.why}`,
        m.trial ? '' : `monthly: ${m.why}`,
      ].filter(Boolean);
      // Apple's trial exists in Germany only: an Apple Account of another country sees none (2027-01-02).
      if (IS_TEST_SERVER && missing.length) {
        const store = await Purchases.getStorefront().catch(() => null);
        missing.push(`store: ${store?.countryCode ?? '?'}`);
      }
      if (!on) return;
      setOffers({
        for: year,
        value: {
          monthly,
          yearTrial: y.trial,
          monthTrial: m.trial,
          reminderDays: mode?.trialReminderDays ?? NONE.reminderDays,
          missing: missing.join(', '),
        },
      });
    })();
    return () => {
      on = false;
    };
  }, [year]);
  return offers && offers.for === year ? offers.value : NONE;
}
