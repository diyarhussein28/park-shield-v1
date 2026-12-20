import { Banner } from '@/components/ui';
import { useDemo } from '@/lib/demo-mode';
import { t } from '@/lib/i18n';
import { useOptionalProfile } from '@/lib/profile';

/**
 * Pay first (spec 2026-12-20 §8): „Konto sichern“ joined an existing account (E3), but the store purchase
 * still waits to move over (`secure: 'move_purchase'`). Not blocking: the app retries the transfer once
 * per start (the gate); this says where it works. Never inside the demo (its Start shows the demo data).
 */
export function MovePurchaseBanner() {
  const profile = useOptionalProfile();
  const demo = useDemo().active;
  if (demo || profile?.secure !== 'move_purchase') return null;
  return (
    <Banner tone="info" testID="move-purchase-banner">
      {t('movePurchaseBanner')}
    </Banner>
  );
}
