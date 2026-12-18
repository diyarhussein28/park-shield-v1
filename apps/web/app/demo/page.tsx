import { DemoSticker } from './demo-sticker';
import { pageMetadata } from '@/lib/meta';
import { storeLinks } from '@/lib/store-links';

export const generateMetadata = () =>
  pageMetadata('meta.demo', { robots: { index: false, follow: false } });
// The store links are runtime settings of the server (APP_STORE_URL, PLAY_STORE_URL).
export const dynamic = 'force-dynamic';

/**
 * Where the QR code of the in-app demo sticker leads (2026-12-18): someone who scans it with another phone
 * learns that it is a demo and what ParkShield does. No API call, nothing is counted or sent.
 */
export default function DemoPage() {
  return <DemoSticker {...storeLinks()} />;
}
