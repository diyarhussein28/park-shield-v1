'use client';

import { Badge, Notice, useI18n } from '@parkshield/ui';
import { OpsShell } from '@/components/ops-shell';
import { fmt } from '@/lib/format';
import { label } from '@/lib/labels';
import type { StaffMe } from '@/lib/server';

export interface UnsecuredList {
  rows: { contractNo: string; provider: string; status: string; purchasedAt: string | null }[];
}

/** Pay first: contracts whose account has no e-mail yet. Contract number, store, status, date; nothing personal. */
export function Unsecured({ me, data }: { me: StaffMe; data: UnsecuredList | null }) {
  const { t, locale } = useI18n();
  return (
    <OpsShell
      me={me}
      back={{ href: '/kunden', label: t('opsCustomers.title') }}
      title={t('ops.unsecuredTitle')}
      intro={t('ops.unsecuredIntro')}
    >
      {!data && <Notice tone="danger">{t('ops.error')}</Notice>}
      {data && data.rows.length === 0 && <Notice tone="success">{t('ops.unsecuredEmpty')}</Notice>}
      {data && data.rows.length > 0 && (
        <div className="min-w-0 overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <caption className="sr-only">{t('ops.unsecuredCaption')}</caption>
            <thead className="bg-secondary/50 text-xs text-muted uppercase">
              <tr>
                <th scope="col" className="px-3 py-2">
                  {t('ops.unsecuredColContract')}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t('ops.unsecuredColStore')}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t('ops.unsecuredColStatus')}
                </th>
                <th scope="col" className="px-3 py-2">
                  {t('ops.unsecuredColDate')}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.rows.map((r, i) => (
                <tr key={`${r.contractNo}-${i}`} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 font-semibold wrap-anywhere">
                    {r.contractNo}
                  </th>
                  <td className="px-3 py-2">{label(t, 'provider', r.provider)}</td>
                  <td className="px-3 py-2">
                    <Badge tone={r.status === 'active' ? 'success' : 'info'}>
                      {label(t, 'sub', r.status)}
                    </Badge>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{fmt(r.purchasedAt, locale)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </OpsShell>
  );
}
