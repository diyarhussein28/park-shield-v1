import { Redirect, useLocalSearchParams } from 'expo-router';
import { Loading } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { setPendingCoupon } from '@/lib/coupons';

/**
 * Universal Link / App Link https://park-shield.de/app/gutschein/<CODE> (store coupons, design §11). The
 * code is kept in memory; the plan screen (/tarif) picks it up once and checks it. Signed out, the
 * normal gate leads through onboarding and sign-up to the same screen, so the code survives the sign-up.
 */
export default function AppLinkCoupon() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { signedIn } = useAuth();
  if (signedIn === undefined) return <Loading />;
  const value = Array.isArray(code) ? code[0] : code;
  if (value) setPendingCoupon(value);
  return <Redirect href={signedIn ? '/tarif' : '/'} />;
}
