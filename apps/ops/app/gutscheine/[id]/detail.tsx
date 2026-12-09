'use client';

import type { MessageKey } from '@parkshield/i18n';
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Field,
  Heading,
  Input,
  Notice,
  Select,
  Stack,
  Text,
  useI18n,
} from '@parkshield/ui';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';
import { OpsShell, linkButton } from '@/components/ops-shell';
import { opsApi } from '@/lib/api';
import { euro, fmt } from '@/lib/format';
import type { StaffMe } from '@/lib/server';
import type { Partners } from '../../partner/partners';
import { promoError } from '../errors';
import type { PromoList, PromoRow } from '../promos';

export interface PromoStats {
  redemptions: number;
  refunded: number;
  revenueCents: number;
  proceedsCents: number;
  commissionCents: number;
  byTerm: { year: number; lifetime: number };
  byPlatform: { ios: number; android: number };
  clicks: { day: string; clicks: number }[];
}

/** The public campaign link; the website opens the app with the coupon. */
export const campaignLink = (code: string) => `https://park-shield.de/g/${code}`;

const day = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' }) : '';

export function PromoDetail({
  me,
  forbidden,
  promo: initial,
  stats: initialStats,
  partners,
}: {
  me: StaffMe;
  forbidden: boolean;
  promo: PromoRow | null;
  stats: PromoStats | null;
  partners: Partners['partners'];
}) {
  const { t, locale } = useI18n();
  const back = { href: '/gutscheine', label: t('opsPromo.back') };
  const [promo, setPromo] = useState(initial);
  const [stats, setStats] = useState(initialStats);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const partnerId = partners.find((p) => p.name === initial?.partner)?.id ?? '';
  const [form, setForm] = useState({
    max: String(initial?.maxRedemptions ?? ''),
    validFrom: day(initial?.validFrom),
    validUntil: day(initial?.validUntil),
    onePerCustomer: Boolean(initial?.onePerCustomer),
    newCustomersOnly: Boolean(initial?.newCustomersOnly),
    partnerId,
    campaign: initial?.campaign ?? '',
  });
  const [qr, setQr] = useState<string | null>(null);
  const code = promo?.code;

  useEffect(() => {
    if (!code) return;
    let live = true;
    QRCode.toDataURL(campaignLink(code), { errorCorrectionLevel: 'Q', margin: 2, width: 240 })
      .then((url) => live && setQr(url))
      .catch(() => live && setQr(null));
    return () => {
      live = false;
    };
  }, [code]);

  if (forbidden)
    return (
      <OpsShell me={me} title={t('opsPromo.title')} back={back}>
        <Notice tone="danger">{t('ops.forbidden')}</Notice>
      </OpsShell>
    );
  if (!promo)
    return (
      <OpsShell me={me} title={t('opsPromo.title')} back={back}>
        <Notice tone="danger">{t('opsPromo.notFound')}</Notice>
      </OpsShell>
    );

  const isStore = promo.channel === 'store';
  const canManage = me.permissions.includes('promo.manage');
  const id = promo.id;
  const termsText = (promo.terms ?? [])
    .map((x) => t(`opsPromo.term_${x}` as MessageKey))
    .join(' + ');

  async function reload() {
    const [list, s] = await Promise.all([
      opsApi<PromoList>('/ops/v1/promo-codes'),
      opsApi<PromoStats>(`/ops/v1/promo-codes/${id}/stats`),
    ]);
    setPromo(list.promos.find((p) => p.id === id) ?? null);
    setStats(s);
  }

  async function run(fn: () => Promise<unknown>, ok: string) {
    setMsg(null);
    try {
      await fn();
      setMsg({ tone: 'success', text: ok });
      await reload();
    } catch (err) {
      setMsg({ tone: 'danger', text: promoError(t, err) });
    }
  }

  function save(e: FormEvent) {
    e.preventDefault();
    void run(
      () =>
        opsApi(`/ops/v1/promo-codes/${id}`, {
          method: 'PATCH',
          body: {
            maxRedemptions: Number(form.max),
            validFrom: form.validFrom ? new Date(`${form.validFrom}T00:00:00`).toISOString() : null,
            validUntil: form.validUntil
              ? new Date(`${form.validUntil}T23:59:59`).toISOString()
              : null,
            onePerCustomer: form.onePerCustomer,
            newCustomersOnly: form.newCustomersOnly,
            partnerId: form.partnerId || null,
            campaign: form.campaign.trim() || null,
          },
        }),
      t('opsPromo.saved'),
    );
  }

  const figures: [MessageKey, string | number][] = stats
    ? [
        ['opsPromo.statRedemptions', stats.redemptions],
        ['opsPromo.statRefunded', stats.refunded],
        ['opsPromo.statRevenue', euro(stats.revenueCents, locale)],
        ['opsPromo.statProceeds', euro(stats.proceedsCents, locale)],
        ['opsPromo.statCommission', euro(stats.commissionCents, locale)],
        ['opsPromo.statYear', stats.byTerm.year],
        ['opsPromo.statLifetime', stats.byTerm.lifetime],
        ['opsPromo.statIos', stats.byPlatform.ios],
        ['opsPromo.statAndroid', stats.byPlatform.android],
      ]
    : [];

  return (
    <OpsShell
      me={me}
      title={t('opsPromo.detailTitle', { code: promo.code })}
      intro={
        isStore
          ? t('opsPromo.storeValue', { pct: promo.tierPct ?? 0, terms: termsText })
          : t('opsPromo.legacyNote')
      }
      back={back}
      actions={
        isStore && canManage ? (
          <>
            {promo.active ? (
              <Button
                variant="secondary"
                onClick={() =>
                  run(
                    () => opsApi(`/ops/v1/promo-codes/${id}/deactivate`, { body: {} }),
                    t('opsPromo.deactivated', { code: promo.code }),
                  )
                }
              >
                {t('opsPromo.deactivate')}
              </Button>
            ) : (
              <Button
                onClick={() =>
                  run(
                    () => opsApi(`/ops/v1/promo-codes/${id}/activate`, { body: {} }),
                    t('opsPromo.activated', { code: promo.code }),
                  )
                }
              >
                {t('opsPromo.activate')}
              </Button>
            )}
            <a className={linkButton} href={`/ops/v1/promo-codes/${id}/redemptions.csv`}>
              {t('opsPromo.csv')}
            </a>
          </>
        ) : undefined
      }
    >
      <Stack gap={6}>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <p className="flex flex-wrap items-center gap-2">
          <span>{t('opsPromo.statusFilter')}:</span>
          <Badge tone={promo.active ? 'success' : 'warning'}>
            {promo.active ? t('opsPromo.active') : t('opsPromo.inactive')}
          </Badge>
          {promo.validUntil && (
            <span className="text-sm text-muted">
              {t('opsPromo.until', { date: fmt(promo.validUntil, locale) })}
            </span>
          )}
        </p>

        {stats && (
          <section aria-labelledby="stats-title" className="flex flex-col gap-3">
            <Heading level={2} id="stats-title" className="text-xl">
              {t('opsPromo.statsTitle')}
            </Heading>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {figures.map(([k, v]) => (
                <Card key={k} className="flex flex-col gap-1">
                  <dt className="text-sm text-muted">{t(k)}</dt>
                  <dd className="text-2xl font-semibold" data-stat={k}>
                    {v}
                  </dd>
                </Card>
              ))}
            </dl>
            <Text muted>
              {t('opsPromo.statClicks')}:{' '}
              {stats.clicks.length === 0
                ? t('opsPromo.clicksNone')
                : stats.clicks.map((c) => `${c.day} (${c.clicks})`).join(', ')}
            </Text>
          </section>
        )}

        {isStore && (
          <section aria-labelledby="link-title" className="flex flex-col gap-2">
            <Heading level={2} id="link-title" className="text-xl">
              {t('opsPromo.linkTitle')}
            </Heading>
            <Text muted>{t('opsPromo.linkHint')}</Text>
            <p className="font-mono break-all">{campaignLink(promo.code)}</p>
            <div className="flex flex-wrap items-start gap-4">
              {qr && (
                <img
                  src={qr}
                  width={240}
                  height={240}
                  alt={t('opsPromo.qrAlt', { code: promo.code })}
                />
              )}
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(campaignLink(promo.code));
                    setMsg({ tone: 'success', text: t('opsPromo.copied') });
                  } catch {
                    /* clipboard blocked: the link is shown above */
                  }
                }}
              >
                {t('opsPromo.copy')}
              </Button>
            </div>
          </section>
        )}

        {isStore && canManage && (
          <Card>
            <form
              onSubmit={save}
              className="grid gap-3 md:grid-cols-2"
              aria-label={t('opsPromo.editTitle')}
            >
              <Heading level={2} className="text-xl md:col-span-2">
                {t('opsPromo.editTitle')}
              </Heading>
              <Field label={t('opsPromo.storeLimit')}>
                {({ id: fid }) => (
                  <Input
                    id={fid}
                    type="number"
                    min={1}
                    max={1000000}
                    required
                    value={form.max}
                    onChange={(e) => setForm({ ...form, max: e.target.value })}
                  />
                )}
              </Field>
              <Field label={t('opsPromo.partner')}>
                {({ id: fid }) => (
                  <Select
                    id={fid}
                    value={form.partnerId}
                    onChange={(e) => setForm({ ...form, partnerId: e.target.value })}
                  >
                    <option value="">–</option>
                    {partners.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t('opsPromo.validFromLabel')}>
                {({ id: fid }) => (
                  <Input
                    id={fid}
                    type="date"
                    value={form.validFrom}
                    onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                  />
                )}
              </Field>
              <Field label={t('opsPromo.validUntilLabel')}>
                {({ id: fid }) => (
                  <Input
                    id={fid}
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                  />
                )}
              </Field>
              <Field label={t('opsPromo.campaign')}>
                {({ id: fid }) => (
                  <Input
                    id={fid}
                    maxLength={80}
                    value={form.campaign}
                    onChange={(e) => setForm({ ...form, campaign: e.target.value })}
                  />
                )}
              </Field>
              <div className="flex flex-col gap-1">
                <Checkbox
                  label={t('opsPromo.onePerCustomer')}
                  checked={form.onePerCustomer}
                  onChange={(e) => setForm({ ...form, onePerCustomer: e.target.checked })}
                />
                <Checkbox
                  label={t('opsPromo.newCustomersOnly')}
                  checked={form.newCustomersOnly}
                  onChange={(e) => setForm({ ...form, newCustomersOnly: e.target.checked })}
                />
              </div>
              <Button type="submit" className="w-fit md:col-span-2">
                {t('opsPromo.saveChanges')}
              </Button>
            </form>
          </Card>
        )}
      </Stack>
    </OpsShell>
  );
}
