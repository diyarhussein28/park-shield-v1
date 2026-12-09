import { requireStaff } from '@/lib/page';
import { opsServer } from '@/lib/server';
import type { Partners } from '../partner/partners';
import { PromosView, type PromoList } from './promos';
import type { TierRow } from './tiers';

export const dynamic = 'force-dynamic';

/** Mirrors `isTestEnvironment` of the API: only there may a hand-made Apple sandbox code be entered. */
const testEnvironment = () => process.env.NODE_ENV !== 'production' || process.env.APP_ENV === 'ci';

export default async function PromosPage() {
  const me = await requireStaff();
  const [promos, partners, tiers] = await Promise.all([
    opsServer<PromoList>('/ops/v1/promo-codes'),
    opsServer<Partners>('/ops/v1/partners'),
    opsServer<TierRow[]>('/ops/v1/promo-tiers'),
  ]);
  return (
    <PromosView
      me={me}
      initial={promos.data}
      partners={partners.data?.partners ?? []}
      tiers={tiers.data}
      sandbox={testEnvironment()}
    />
  );
}
