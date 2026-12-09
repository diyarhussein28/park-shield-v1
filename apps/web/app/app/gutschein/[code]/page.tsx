import { CouponAppLink } from './coupon-app-link';
import { displayCode } from '@/lib/coupon-code';
import { pageMetadata } from '@/lib/meta';
import { storeLinks } from '@/lib/store-links';

export const generateMetadata = () =>
  pageMetadata('meta.campaignApp', { robots: { index: false, follow: false } });
// The store links are runtime settings of the server (APP_STORE_URL, PLAY_STORE_URL).
export const dynamic = 'force-dynamic';

/**
 * App link of a store coupon (`/app/gutschein/<CODE>`, Universal Link / App Link; store coupons review I1).
 * With the app installed the phone opens the app and this page is never requested, except on iOS when
 * the link is tapped on a park-shield.de page (iOS never opens a Universal Link from the same domain).
 * Then, and without the app, this page shows the code with „Code kopieren“, the app's own link scheme
 * and the store badges. No API call: no click is counted and nothing is reserved here.
 */
export default async function CouponAppLinkPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <CouponAppLink code={displayCode(code)} {...storeLinks()} />;
}
