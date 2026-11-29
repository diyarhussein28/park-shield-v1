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
  Textarea,
  useI18n,
} from '@parkshield/ui';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { OpsShell } from '@/components/ops-shell';
import { opsApi } from '@/lib/api';
import { errorCode, fmt } from '@/lib/format';
import { label } from '@/lib/labels';
import type { StaffMe } from '@/lib/server';

const CATEGORIES = ['influencer', 'friends_family', 'partner', 'team', 'promotion'] as const;
const STATUSES = ['pending', 'active', 'expired', 'revoked'] as const;
type Category = (typeof CATEGORIES)[number];
type Status = (typeof STATUSES)[number];

export interface Grant {
  id: string;
  email: string;
  category: Category;
  status: Status;
  endsAt: string | null;
  note: string | null;
  createdAt: string;
  claimedAt: string | null;
  revokedAt: string | null;
  inviteSentAt: string | null;
  inviteCount: number;
  userId: string | null;
  grantedBy: string | null;
  freeDecalUsed: boolean | null;
  hasAccount: boolean;
  paidProvider: string | null;
}
export interface GrantList {
  grants: Grant[];
  counts: Record<Status, number>;
  enabled: boolean;
}

const STATUS_TONE: Record<Status, 'info' | 'success' | 'warning' | 'danger'> = {
  pending: 'info',
  active: 'success',
  expired: 'warning',
  revoked: 'danger',
};

const EMPTY = { email: '', category: 'friends_family', term: 'unlimited', until: '', note: '' };

/** End of the chosen day in local time, as the API expects an instant. */
const endOfDay = (date: string) => new Date(`${date}T23:59:59`).toISOString();

/** Complimentary access (Gratiszugang): grant by e-mail, list, revoke, reactivate. */
export function GrantsView({ me, initial }: { me: StaffMe; initial: GrantList | null }) {
  const { t, locale } = useI18n();
  const [data, setData] = useState(initial);
  const [filter, setFilter] = useState({ status: '', category: '', q: '' });
  const [form, setForm] = useState(EMPTY);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const canManage = me.permissions.includes('complimentary.manage');
  const today = new Date().toISOString().slice(0, 10);

  const cat = (c: string) => t(`opsGrants.cat_${c}` as MessageKey);
  const st = (s: string) => t(`opsGrants.status_${s}` as MessageKey);

  async function reload(f = filter) {
    const qs = new URLSearchParams(
      Object.entries(f).filter(([, v]) => v !== '') as [string, string][],
    ).toString();
    setData(await opsApi<GrantList>(`/ops/v1/complimentary${qs ? `?${qs}` : ''}`));
  }

  function errorText(err: unknown): string {
    const code = errorCode(err);
    const known: Record<string, MessageKey> = {
      grant_exists: 'opsGrants.errExists',
      paid_subscription_active: 'opsGrants.errPaid',
      staff_account: 'opsGrants.errStaff',
      complimentary_disabled: 'opsGrants.errDisabled',
      consent_required: 'opsGrants.errConsent',
      ends_at_past: 'opsGrants.errPast',
      grant_open: 'opsGrants.errOpen',
      grant_not_pending: 'opsGrants.errNotPending',
    };
    return code && known[code] ? t(known[code]) : t('ops.error');
  }

  async function grant(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    try {
      const res = await opsApi<{ status: Status }>('/ops/v1/complimentary', {
        body: {
          email: form.email,
          category: form.category,
          endsAt: form.term === 'until' && form.until ? endOfDay(form.until) : null,
          note: form.note || null,
          consentConfirmed: consent,
        },
      });
      setMsg({
        tone: 'success',
        text: t(res.status === 'active' ? 'opsGrants.grantedActive' : 'opsGrants.grantedPending', {
          email: form.email.trim().toLowerCase(),
        }),
      });
      setForm(EMPTY);
      setConsent(false);
      await reload();
    } catch (err) {
      setMsg({ tone: 'danger', text: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  async function act(
    g: Grant,
    action: 'revoke' | 'reactivate' | 'resend',
    endsAt: string | null = null,
  ) {
    setMsg(null);
    try {
      await opsApi(`/ops/v1/complimentary/${g.id}/${action}`, {
        body: action === 'reactivate' ? { endsAt } : {},
      });
      const done: Record<typeof action, MessageKey> = {
        revoke: 'opsGrants.revoked',
        reactivate: 'opsGrants.reactivated',
        resend: 'opsGrants.resent',
      };
      setMsg({ tone: 'success', text: t(done[action], { email: g.email }) });
      await reload();
    } catch (err) {
      setMsg({ tone: 'danger', text: errorText(err) });
    }
  }

  // No permission: only the notice (as on the other pages).
  if (!data)
    return (
      <OpsShell me={me} title={t('opsGrants.title')} intro={t('opsGrants.intro')}>
        <Notice tone="danger">{t('ops.forbidden')}</Notice>
      </OpsShell>
    );

  return (
    <OpsShell me={me} title={t('opsGrants.title')} intro={t('opsGrants.intro')}>
      <Stack gap={6}>
        {!data.enabled && (
          <Notice tone="warning">
            {t('opsGrants.disabled')}{' '}
            <Link href="/einstellungen" className="font-semibold underline">
              {t('opsGrants.disabledLink')}
            </Link>
          </Notice>
        )}
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}

        {canManage && (
          <Card>
            <form
              onSubmit={grant}
              className="grid gap-3 md:grid-cols-2"
              aria-label={t('opsGrants.new')}
            >
              <Heading level={2} className="text-xl md:col-span-2">
                {t('opsGrants.new')}
              </Heading>
              <Field label={t('opsGrants.email')} hint={t('opsGrants.emailHint')}>
                {({ id, describedBy }) => (
                  <Input
                    id={id}
                    aria-describedby={describedBy}
                    type="email"
                    required
                    autoComplete="off"
                    className="min-w-0"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                )}
              </Field>
              <Field label={t('opsGrants.categoryLabel')}>
                {({ id }) => (
                  <Select
                    id={id}
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {cat(c)}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label={t('opsGrants.term')}>
                {({ id }) => (
                  <Select
                    id={id}
                    value={form.term}
                    onChange={(e) => setForm({ ...form, term: e.target.value })}
                  >
                    <option value="unlimited">{t('opsGrants.unlimited')}</option>
                    <option value="until">{t('opsGrants.limited')}</option>
                  </Select>
                )}
              </Field>
              {form.term === 'until' ? (
                <Field label={t('opsGrants.until')}>
                  {({ id }) => (
                    <Input
                      id={id}
                      type="date"
                      required
                      min={today}
                      value={form.until}
                      onChange={(e) => setForm({ ...form, until: e.target.value })}
                    />
                  )}
                </Field>
              ) : (
                <div aria-hidden className="hidden md:block" />
              )}
              <div className="md:col-span-2">
                <Field
                  label={t('opsGrants.note')}
                  hint={t('opsGrants.noteHint')}
                  optionalLabel={t('common.optional')}
                >
                  {({ id, describedBy }) => (
                    <Textarea
                      id={id}
                      aria-describedby={describedBy}
                      maxLength={500}
                      rows={2}
                      value={form.note}
                      onChange={(e) => setForm({ ...form, note: e.target.value })}
                    />
                  )}
                </Field>
              </div>
              <div className="md:col-span-2">
                <Checkbox
                  label={t('opsGrants.consent')}
                  checked={consent}
                  required
                  onChange={(e) => setConsent(e.target.checked)}
                />
              </div>
              <Button type="submit" className="w-fit md:col-span-2" disabled={busy || !consent}>
                {t('opsGrants.grant')}
              </Button>
            </form>
          </Card>
        )}

        <ul className="flex flex-wrap gap-2" aria-label={t('opsGrants.counts')}>
          {STATUSES.map((s) => (
            <li key={s}>
              <Badge tone={STATUS_TONE[s]}>
                {st(s)}: {data.counts[s]}
              </Badge>
            </li>
          ))}
        </ul>

        <form
          className="grid gap-3 md:grid-cols-[1fr_1fr_2fr_auto] md:items-end"
          aria-label={t('opsGrants.filter')}
          onSubmit={(e) => {
            e.preventDefault();
            void reload();
          }}
        >
          <Field label={t('opsGrants.statusLabel')}>
            {({ id }) => (
              <Select
                id={id}
                value={filter.status}
                onChange={(e) => setFilter({ ...filter, status: e.target.value })}
              >
                <option value="">{t('opsGrants.all')}</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {st(s)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('opsGrants.categoryLabel')}>
            {({ id }) => (
              <Select
                id={id}
                value={filter.category}
                onChange={(e) => setFilter({ ...filter, category: e.target.value })}
              >
                <option value="">{t('opsGrants.all')}</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {cat(c)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={t('opsGrants.search')}>
            {({ id }) => (
              <Input
                id={id}
                type="search"
                value={filter.q}
                onChange={(e) => setFilter({ ...filter, q: e.target.value })}
              />
            )}
          </Field>
          <Button type="submit" variant="secondary" className="w-fit">
            {t('opsGrants.apply')}
          </Button>
        </form>

        <ul className="flex flex-col gap-3" aria-label={t('opsGrants.list')}>
          {data.grants.length === 0 && <li>{t('opsGrants.empty')}</li>}
          {data.grants.map((g) => (
            <GrantRow
              key={g.id}
              g={g}
              canManage={canManage}
              today={today}
              onRevoke={() => act(g, 'revoke')}
              onResend={() => act(g, 'resend')}
              onReactivate={(until) => act(g, 'reactivate', until ? endOfDay(until) : null)}
              cat={cat}
              st={st}
              locale={locale}
            />
          ))}
        </ul>
      </Stack>
    </OpsShell>
  );
}

function GrantRow({
  g,
  canManage,
  today,
  onRevoke,
  onResend,
  onReactivate,
  cat,
  st,
  locale,
}: {
  g: Grant;
  canManage: boolean;
  today: string;
  onRevoke: () => void;
  onResend: () => void;
  onReactivate: (until: string | null) => void;
  cat: (c: string) => string;
  st: (s: string) => string;
  locale: string;
}) {
  const { t } = useI18n();
  const [until, setUntil] = useState('');
  const open = g.status === 'pending' || g.status === 'active';
  return (
    <li
      className="flex min-w-0 flex-col gap-2 rounded-xl border border-border p-3"
      data-testid="grant"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span className="min-w-0 font-semibold wrap-anywhere">{g.email}</span>
        <Badge tone={STATUS_TONE[g.status]}>{st(g.status)}</Badge>
        <Badge>{cat(g.category)}</Badge>
      </div>
      <p className="text-sm text-muted">
        {g.endsAt
          ? t('opsGrants.untilDate', { date: fmt(g.endsAt, locale) })
          : t('opsGrants.unlimited')}
        {' · '}
        {g.hasAccount ? t('opsGrants.hasAccount') : t('opsGrants.noAccount')}
        {g.freeDecalUsed !== null &&
          ` · ${g.freeDecalUsed ? t('opsGrants.decalUsed') : t('opsGrants.decalOpen')}`}
        {' · '}
        {t('opsGrants.grantedOn', { date: fmt(g.createdAt, locale), by: g.grantedBy ?? '–' })}
        {g.status === 'pending' &&
          ` · ${
            g.inviteSentAt
              ? t('opsGrants.invited', {
                  date: fmt(g.inviteSentAt, locale),
                  count: g.inviteCount,
                })
              : t('opsGrants.notInvited')
          }`}
      </p>
      {g.status === 'pending' && g.paidProvider && (
        <Notice tone="warning">
          {t('opsGrants.waitsForPaid', { provider: label(t, 'provider', g.paidProvider) })}
        </Notice>
      )}
      {g.note && <p className="text-sm wrap-anywhere">{g.note}</p>}
      {canManage && (
        <div className="flex flex-wrap items-end gap-2">
          {open ? (
            <>
              {g.status === 'pending' && (
                <Button variant="secondary" onClick={onResend}>
                  {t('opsGrants.resend')}
                  <span className="sr-only">: {g.email}</span>
                </Button>
              )}
              <Button variant="ghost" onClick={onRevoke}>
                {t('opsGrants.revoke')}
                <span className="sr-only">: {g.email}</span>
              </Button>
            </>
          ) : (
            <>
              <Field label={t('opsGrants.reactivateUntil')} optionalLabel={t('common.optional')}>
                {({ id }) => (
                  <Input
                    id={id}
                    type="date"
                    min={today}
                    value={until}
                    onChange={(e) => setUntil(e.target.value)}
                  />
                )}
              </Field>
              <Button variant="secondary" onClick={() => onReactivate(until || null)}>
                {t('opsGrants.reactivate')}
                <span className="sr-only">: {g.email}</span>
              </Button>
            </>
          )}
        </div>
      )}
    </li>
  );
}
