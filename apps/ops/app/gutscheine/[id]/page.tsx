import { requireStaff } from '@/lib/page';
import { opsServer } from '@/lib/server';
import type { Partners } from '../../partner/partners';
import { PromoDetail, type PromoStats } from './detail';
import type { PromoList } from '../promos';

export const dynamic = 'force-dynamic';

export default async function PromoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireStaff();
  const { id } = await params;
  const [list, stats, partners] = await Promise.all([
    opsServer<PromoList>('/ops/v1/promo-codes'),
    opsServer<PromoStats>(`/ops/v1/promo-codes/${encodeURIComponent(id)}/stats`),
    opsServer<Partners>('/ops/v1/partners'),
  ]);
  return (
    <PromoDetail
      me={me}
      forbidden={list.status === 403}
      promo={list.data?.promos.find((p) => p.id === id) ?? null}
      stats={stats.data}
      partners={partners.data?.partners ?? []}
    />
  );
}
