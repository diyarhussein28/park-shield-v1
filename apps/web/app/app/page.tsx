import { AppAccount } from './app-account';
import { pageMetadata } from '@/lib/meta';
import { storeLinks } from '@/lib/store-links';

export const generateMetadata = () => pageMetadata('meta.app');
// The store links are runtime settings of the server (APP_STORE_URL, PLAY_STORE_URL), not build-time.
export const dynamic = 'force-dynamic';

/**
 * The website's only account page (owner decision 2026-11-24, app first): registration, sign-in, the
 * owner portal and the checkout live in the ParkShield app. `/anmelden` and `/konto/*` redirect here
 * (next.config.ts), so links in older e-mails and letters land on this page. Cancelling and withdrawing
 * stay possible on the website without signing in (§ 312k / § 356a BGB).
 */
export default function AppPage() {
  return <AppAccount {...storeLinks()} />;
}
