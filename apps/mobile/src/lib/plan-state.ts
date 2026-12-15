import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { api } from './api';
import type { SubscriptionSummary } from './portal';
import { useOptionalProfile } from './profile';

/**
 * The plan as a screen needs it (design 2026-12-15 §A0): the subscription (undefined while loading or
 * offline) and `noPlanYet`, true only for an account that never had a contract and has none now. Former
 * customers never count: their history and screens stay as they are.
 */
export function usePlanState(): {
  sub: SubscriptionSummary | null | undefined;
  noPlanYet: boolean | undefined;
  reload: () => Promise<void>;
} {
  const newAccount = useOptionalProfile()?.newAccount ?? false;
  const [sub, setSub] = useState<SubscriptionSummary | null | undefined>(undefined);
  const reload = useCallback(async () => {
    const s = await api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription')
      .then((r) => r.subscription)
      .catch(() => undefined);
    setSub(s);
  }, []);
  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );
  return { sub, noPlanYet: sub === undefined ? undefined : newAccount && sub === null, reload };
}
