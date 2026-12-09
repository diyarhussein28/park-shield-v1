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
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { OpsShell } from '@/components/ops-shell';
import { opsApi } from '@/lib/api';
import { euro, fmt } from '@/lib/format';
import type { StaffMe } from '@/lib/server';
import type { Partners } from '../partner/partners';
import { promoError } from './errors';
import { TiersPanel, type TierRow } from './tiers';

export interface PromoRow {
  id: string;
  code: string;
  kind: 'percent_off' | 'amount_off' | 'extra_months';
  value: number;
  appliesTo: string[] | null;
  priceLockMonths: number | null;
  maxRedemptions: number | null;
  validUntil: string | null;
  validFrom?: string | null;
  active: boolean;
  synced: boolean;
  partner: string | null;
  redemptions: number;
  channel?: 'stripe' | 'store';
  tierPct?: number | null;
  terms?: string[] | null;
  campaign?: string | null;
  onePerCustomer?: boolean;
  newCustomersOnly?: boolean;
  reserved?: number;
}

export interface PromoList {
  promos: PromoRow[];
}

const EMPTY = {
  code: '',
  random: true,
  tierPct: '25',
  year: true,
  lifetime: true,
  max: '100',
  validFrom: '',
  validUntil: '',
  onePerCustomer: true,
  newCustomersOnly: false,
  partnerId: '',
  campaign: '',
};

const FILTER_EMPTY = { q: '', status: '', partner: '', campaign: '', tier: '' };

const isExpired = (p: PromoRow) => Boolean(p.validUntil && new Date(p.validUntil) < new Date());

/** Store coupons (list, filters, new form), the discount tiers and, read only, the old Stripe coupons. */
export function PromosView({
  me,
  initial,
  partners,
  tiers,
  sandbox,
}: {
  me: StaffMe;
  initial: PromoList | null;
  partners: Partners['partners'];
  tiers: TierRow[] | null;
  sandbox: boolean;
}) {
  const { t, locale } = useI18n();
  const [promos, setPromos] = useState(initial?.promos ?? []);
  const [form, setForm] = useState(EMPTY);
  const [filter, setFilter] = useState(FILTER_EMPTY);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const canManage = me.permissions.includes('promo.manage');
  const reload = async () => setPromos((await opsApi<PromoList>('/ops/v1/promo-codes')).promos);

  const store = promos.filter((p) => p.channel === 'store');
  const legacy = promos.filter((p) => p.channel !== 'store');
  const campaigns = [...new Set(store.map((p) => p.campaign).filter(Boolean))] as string[];
  const partnerNames = [...new Set(store.map((p) => p.partner).filter(Boolean))] as string[];
  const shown = store.filter((p) => {
    if (filter.q && !p.code.toLowerCase().includes(filter.q.trim().toLowerCase())) return false;
    if (filter.status === 'active' && !(p.active && !isExpired(p))) return false;
    if (filter.status === 'expired' && !isExpired(p)) return false;
    if (filter.status === 'inactive' && p.active) return false;
    if (filter.partner && p.partner !== filter.partner) return false;
    if (filter.campaign && p.campaign !== filter.campaign) return false;
    if (filter.tier && String(p.tierPct) !== filter.tier) return false;
    return true;
  });

  const valueText = (p: PromoRow) =>
    p.kind === 'percent_off'
      ? t('opsPromo.valuePercent', { value: p.value })
      : p.kind === 'amount_off'
        ? t('opsPromo.valueAmount', { amount: euro(p.value, locale) })
        : t('opsPromo.valueMonths', { months: p.value });

  const termsText = (terms: string[] | null | undefined) =>
    (terms ?? []).map((x) => t(`opsPromo.term_${x}` as MessageKey)).join(' + ');

  async function create(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!form.year && !form.lifetime) {
      setMsg({ tone: 'danger', text: t('opsPromo.termsError') });
      return;
    }
    try {
      const res = await opsApi<{ id: string; code: string }>('/ops/v1/promo-codes/store', {
        body: {
          ...(!form.random && form.code.trim() ? { code: form.code.trim() } : {}),
          tierPct: Number(form.tierPct),
          terms: [...(form.year ? ['year'] : []), ...(form.lifetime ? ['lifetime'] : [])],
          maxRedemptions: Number(form.max),
          ...(form.validFrom
            ? { validFrom: new Date(`${form.validFrom}T00:00:00`).toISOString() }
            : {}),
          ...(form.validUntil
            ? { validUntil: new Date(`${form.validUntil}T23:59:59`).toISOString() }
            : {}),
          onePerCustomer: form.onePerCustomer,
          newCustomersOnly: form.newCustomersOnly,
          ...(form.partnerId ? { partnerId: form.partnerId } : {}),
          ...(form.campaign.trim() ? { campaign: form.campaign.trim() } : {}),
        },
      });
      setMsg({ tone: 'success', text: t('opsPromo.createdStore', { code: res.code }) });
      setForm(EMPTY);
      await reload();
    } catch (err) {
      setMsg({ tone: 'danger', text: promoError(t, err) });
    }
  }

  // No permission: only the notice, no filters, forms or „Noch keine …“ beside it.
  if (!initial)
    return (
      <OpsShell me={me} title={t('opsPromo.title')} intro={t('opsPromo.intro')}>
        <Stack gap={6}>
          <Notice tone="danger">{t('ops.forbidden')}</Notice>
        </Stack>
      </OpsShell>
    );

  return (
    <OpsShell me={me} title={t('opsPromo.title')} intro={t('opsPromo.storeIntro')}>
      <Stack gap={6}>
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

        <section aria-labelledby="store-list" className="flex flex-col gap-3">
          <Heading level={2} id="store-list" className="text-xl">
            {t('opsPromo.storeTitle')}
          </Heading>
          <form
            role="search"
            aria-label={t('opsPromo.filter')}
            className="grid gap-3 md:grid-cols-5"
            onSubmit={(e) => e.preventDefault()}
          >
            <Field label={t('opsPromo.search')}>
              {({ id }) => (
                <Input
                  id={id}
                  value={filter.q}
                  onChange={(e) => setFilter({ ...filter, q: e.target.value })}
                />
              )}
            </Field>
            <Field label={t('opsPromo.statusFilter')}>
              {({ id }) => (
                <Select
                  id={id}
                  value={filter.status}
                  onChange={(e) => setFilter({ ...filter, status: e.target.value })}
                >
                  <option value="">{t('opsPromo.allFilter')}</option>
                  <option value="active">{t('opsPromo.statusActive')}</option>
                  <option value="expired">{t('opsPromo.statusExpired')}</option>
                  <option value="inactive">{t('opsPromo.statusInactive')}</option>
                </Select>
              )}
            </Field>
            <Field label={t('opsPromo.partnerFilter')}>
              {({ id }) => (
                <Select
                  id={id}
                  value={filter.partner}
                  onChange={(e) => setFilter({ ...filter, partner: e.target.value })}
                >
                  <option value="">{t('opsPromo.allFilter')}</option>
                  {partnerNames.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('opsPromo.campaignFilter')}>
              {({ id }) => (
                <Select
                  id={id}
                  value={filter.campaign}
                  onChange={(e) => setFilter({ ...filter, campaign: e.target.value })}
                >
                  <option value="">{t('opsPromo.allFilter')}</option>
                  {campaigns.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('opsPromo.tierFilter')}>
              {({ id }) => (
                <Select
                  id={id}
                  value={filter.tier}
                  onChange={(e) => setFilter({ ...filter, tier: e.target.value })}
                >
                  <option value="">{t('opsPromo.allFilter')}</option>
                  {[25, 50, 75].map((n) => (
                    <option key={n} value={n}>
                      {t('opsPromo.tierOption', { pct: n })}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </form>
          <ul className="flex flex-col gap-2" aria-label={t('opsPromo.storeTitle')}>
            {shown.length === 0 && <li>{t('opsPromo.storeEmpty')}</li>}
            {shown.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3"
              >
                <span className="font-mono font-semibold">{p.code}</span>
                <Badge tone={p.active ? 'success' : 'warning'}>
                  {p.active ? t('opsPromo.active') : t('opsPromo.inactive')}
                </Badge>
                {isExpired(p) && <Badge tone="warning">{t('opsPromo.expired')}</Badge>}
                <span>
                  {t('opsPromo.storeValue', { pct: p.tierPct ?? 0, terms: termsText(p.terms) })}
                </span>
                <span className="text-sm text-muted">
                  {t('opsPromo.storeUsage', {
                    count: p.redemptions,
                    max: p.maxRedemptions ?? '∞',
                    reserved: p.reserved ?? 0,
                  })}
                  {p.validFrom && ` · ${t('opsPromo.from', { date: fmt(p.validFrom, locale) })}`}
                  {p.validUntil && ` · ${t('opsPromo.until', { date: fmt(p.validUntil, locale) })}`}
                  {p.partner && ` · ${p.partner}`}
                  {p.campaign && ` · ${t('opsPromo.campaignInfo', { name: p.campaign })}`}
                  {p.onePerCustomer && ` · ${t('opsPromo.onePerCustomerInfo')}`}
                  {p.newCustomersOnly && ` · ${t('opsPromo.newCustomersInfo')}`}
                </span>
                <Link
                  href={`/gutscheine/${p.id}`}
                  className="ml-auto inline-flex min-h-11 items-center font-semibold text-primary underline"
                >
                  {t('opsPromo.open')}
                  <span className="sr-only">: {p.code}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        {canManage && (
          <Card>
            <form
              onSubmit={create}
              className="grid gap-3 md:grid-cols-2"
              aria-label={t('opsPromo.newStore')}
            >
              <Heading level={2} className="text-xl md:col-span-2">
                {t('opsPromo.newStore')}
              </Heading>
              <div className="flex flex-col gap-2">
                <Checkbox
                  label={t('opsPromo.random')}
                  checked={form.random}
                  onChange={(e) => setForm({ ...form, random: e.target.checked })}
                />
                {!form.random && (
                  <Field label={t('opsPromo.storeCodeLabel')} hint={t('opsPromo.storeCodeHint')}>
                    {({ id, describedBy }) => (
                      <Input
                        id={id}
                        aria-describedby={describedBy}
                        required
                        pattern="[A-Za-z0-9]{3,40}"
                        value={form.code}
                        onChange={(e) => setForm({ ...form, code: e.target.value })}
                      />
                    )}
                  </Field>
                )}
              </div>
              <Field label={t('opsPromo.tierLabel')}>
                {({ id }) => (
                  <Select
                    id={id}
                    value={form.tierPct}
                    onChange={(e) => setForm({ ...form, tierPct: e.target.value })}
                  >
                    {[25, 50, 75].map((n) => (
                      <option key={n} value={n}>
                        {t('opsPromo.tierOption', { pct: n })}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <fieldset className="flex flex-col gap-1">
                <legend className="font-semibold">{t('opsPromo.termsLegend')}</legend>
                <Checkbox
                  label={t('opsPromo.term_year')}
                  checked={form.year}
                  onChange={(e) => setForm({ ...form, year: e.target.checked })}
                />
                <Checkbox
                  label={t('opsPromo.term_lifetime')}
                  checked={form.lifetime}
                  onChange={(e) => setForm({ ...form, lifetime: e.target.checked })}
                />
              </fieldset>
              <Field label={t('opsPromo.storeLimit')}>
                {({ id }) => (
                  <Input
                    id={id}
                    type="number"
                    min={1}
                    max={1000000}
                    required
                    value={form.max}
                    onChange={(e) => setForm({ ...form, max: e.target.value })}
                  />
                )}
              </Field>
              <Field label={t('opsPromo.validFromLabel')} optionalLabel={t('common.optional')}>
                {({ id }) => (
                  <Input
                    id={id}
                    type="date"
                    value={form.validFrom}
                    onChange={(e) => setForm({ ...form, validFrom: e.target.value })}
                  />
                )}
              </Field>
              <Field label={t('opsPromo.validUntilLabel')} optionalLabel={t('common.optional')}>
                {({ id }) => (
                  <Input
                    id={id}
                    type="date"
                    value={form.validUntil}
                    onChange={(e) => setForm({ ...form, validUntil: e.target.value })}
                  />
                )}
              </Field>
              <Field label={t('opsPromo.partner')} optionalLabel={t('common.optional')}>
                {({ id }) => (
                  <Select
                    id={id}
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
              <Field
                label={t('opsPromo.campaign')}
                hint={t('opsPromo.campaignHint')}
                optionalLabel={t('common.optional')}
              >
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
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
                {t('opsPromo.createStore')}
              </Button>
            </form>
          </Card>
        )}

        {tiers && <TiersPanel initial={tiers} canManage={canManage} sandbox={sandbox} />}

        <section aria-labelledby="legacy-list" className="flex flex-col gap-3">
          <Heading level={2} id="legacy-list" className="text-xl">
            {t('opsPromo.legacyTitle')}
          </Heading>
          <Text muted>{t('opsPromo.legacyIntro')}</Text>
          <ul className="flex flex-col gap-2" aria-label={t('opsPromo.legacyTitle')}>
            {legacy.length === 0 && <li>{t('opsPromo.empty')}</li>}
            {legacy.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3"
              >
                <span className="font-mono font-semibold">{p.code}</span>
                <Badge tone={p.active ? 'success' : 'warning'}>
                  {p.active ? t('opsPromo.active') : t('opsPromo.inactive')}
                </Badge>
                <span>{valueText(p)}</span>
                {p.priceLockMonths && (
                  <Badge tone="info">
                    {t('opsPromo.priceLock', { months: p.priceLockMonths })}
                  </Badge>
                )}
                <span className="text-sm text-muted">
                  {t('opsPromo.redemptions', {
                    count: p.redemptions,
                    max: p.maxRedemptions ?? '∞',
                  })}
                  {p.validUntil && ` · ${t('opsPromo.until', { date: fmt(p.validUntil, locale) })}`}
                  {p.partner && ` · ${p.partner}`}
                  {!p.synced && ` · ${t('opsPromo.notSynced')}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </Stack>
    </OpsShell>
  );
}
