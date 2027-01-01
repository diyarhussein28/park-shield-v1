import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import Purchases, {
  INTRO_ELIGIBILITY_STATUS,
  type PurchasesPackage,
  type SubscriptionOption,
} from 'react-native-purchases';
import { api } from './api';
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

async function appleTrial(pkg: PurchasesPackage): Promise<StoreTrial | null> {
  const intro = pkg.product.introPrice;
  if (!intro || intro.price !== 0) return null;
  const id = pkg.product.identifier;
  const { status } = (await Purchases.checkTrialOrIntroductoryPriceEligibility([id]))[id] ?? {};
  if (status !== INTRO_ELIGIBILITY_STATUS.INTRO_ELIGIBILITY_STATUS_ELIGIBLE) return null;
  const days = intro.periodNumberOfUnits * (UNIT_DAYS[intro.periodUnit] ?? 0) * (intro.cycles || 1);
  return days > 0 ? { days } : null;
}

/**
 * `enabled` is the server's switch. Apple applies an eligible trial to every purchase whatever our switch
 * says, so on iOS an eligible trial is always shown.
 */
export async function trialOf(
  pkg: PurchasesPackage | null,
  enabled: boolean,
): Promise<StoreTrial | null> {
  if (!pkg) return null;
  try {
    if (Platform.OS === 'ios') return await appleTrial(pkg);
    return enabled ? playTrial(pkg) : null;
  } catch {
    return null;
  }
}

export interface StoreOffers {
  monthly: PurchasesPackage | null;
  yearTrial: StoreTrial | null;
  monthTrial: StoreTrial | null;
}

const NONE: StoreOffers = { monthly: null, yearTrial: null, monthTrial: null };

/** The monthly plan and the trials next to the loaded yearly package; nothing until the store answered. */
export function useStoreOffers(year: PurchasesPackage | null): StoreOffers {
  const [offers, setOffers] = useState<{ for: PurchasesPackage; value: StoreOffers } | null>(null);
  useEffect(() => {
    if (!year) return;
    let on = true;
    void (async () => {
      const mode = await api<{ monthlyEnabled?: boolean; trialEnabled?: boolean }>(
        '/v1/app/config',
      ).catch(() => null);
      const monthly = mode?.monthlyEnabled ? await monthlyPackage().catch(() => null) : null;
      const [yearTrial, monthTrial] = await Promise.all([
        trialOf(year, mode?.trialEnabled === true),
        trialOf(monthly, mode?.trialEnabled === true),
      ]);
      if (on) setOffers({ for: year, value: { monthly, yearTrial, monthTrial } });
    })();
    return () => {
      on = false;
    };
  }, [year]);
  return offers && offers.for === year ? offers.value : NONE;
}
