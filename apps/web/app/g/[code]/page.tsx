import { CampaignView } from './campaign-view';
import { publicCoupon } from '@/lib/api-server';
import { displayCode } from '@/lib/coupon-code';
import { pageMetadata } from '@/lib/meta';
import { storeLinks } from '@/lib/store-links';

export const generateMetadata = () =>
  pageMetadata('meta.campaign', { robots: { index: false, follow: false } });
// Every visit is one anonymous click (API counter): never cached, no cookies, no tracking.
export const dynamic = 'force-dynamic';

/** Campaign link of a store coupon: `https://park-shield.de/g/<CODE>` (store coupons, spec §10). */
export default async function CampaignPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const lookup = await publicCoupon(code);
  return <CampaignView lookup={lookup} code={displayCode(code)} {...storeLinks()} />;
}
