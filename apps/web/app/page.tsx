import { Landing } from '@/components/landing';
import { storeLinks } from '@/lib/store-links';

// „Bin gleich zurück“ is listed on the home page only while the feature is on: a runtime setting of the
// server (VEHICLE_STATUS_ENABLED, the same variable the API reads), not a build-time one. The store
// buttons read APP_STORE_URL / PLAY_STORE_URL at request time too.
export const dynamic = 'force-dynamic';

export default function Home() {
  return (
    <Landing beRightBack={process.env.VEHICLE_STATUS_ENABLED === 'true'} stores={storeLinks()} />
  );
}
