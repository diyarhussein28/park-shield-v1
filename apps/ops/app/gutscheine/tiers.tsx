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
  Text,
  useI18n,
} from '@parkshield/ui';
import { useState, type FormEvent } from 'react';
import { opsApi } from '@/lib/api';
import { fmt } from '@/lib/format';
import { promoError } from './errors';

export interface TierRow {
  term: 'year' | 'lifetime';
  pct: number;
  enabled: boolean;
  activeCodes: number;
  numberOfCodes: number;
  used: number;
  expiresAt: string | null;
  quarterUsed: number;
  quarterQuota: number;
  unattributedToday: number;
  leakAlertCount: number;
}

/** On/off per discount tier and the state of its Apple code (batch, use, expiry, quarter quota, leak). */
export function TiersPanel({
  initial,
  canManage,
  sandbox,
}: {
  initial: TierRow[];
  canManage: boolean;
  sandbox: boolean;
}) {
  const { t, locale } = useI18n();
  const [tiers, setTiers] = useState(initial);
  const [msg, setMsg] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [manual, setManual] = useState<Record<string, string>>({});
  const reload = async () => setTiers(await opsApi<TierRow[]>('/ops/v1/promo-tiers'));
  const key = (x: TierRow) => `${x.term}-${x.pct}`;
  const termName = (x: TierRow) => t(`opsPromo.term_${x.term}` as MessageKey);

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

  return (
    <section aria-labelledby="tiers-title" className="flex flex-col gap-3">
      <Heading level={2} id="tiers-title" className="text-xl">
        {t('opsPromo.tiersTitle')}
      </Heading>
      <Text muted>{t('opsPromo.tiersIntro')}</Text>
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <ul className="grid gap-3 md:grid-cols-2" aria-label={t('opsPromo.tiersList')}>
        {tiers.map((x) => (
          <li key={key(x)}>
            <Card className="flex h-full flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <Heading level={3} className="text-lg">
                  {t('opsPromo.tierName', { pct: x.pct, term: termName(x) })}
                </Heading>
                <Badge tone={x.enabled ? 'success' : 'warning'}>
                  {x.enabled ? t('opsPromo.tierOn') : t('opsPromo.tierOff')}
                </Badge>
              </div>
              {canManage && (
                <Checkbox
                  label={t('opsPromo.tierSwitch', { pct: x.pct, term: termName(x) })}
                  checked={x.enabled}
                  onChange={(e) =>
                    run(
                      () =>
                        opsApi(`/ops/v1/promo-tiers/${x.term}/${x.pct}`, {
                          method: 'PATCH',
                          body: { enabled: e.target.checked },
                        }),
                      t('opsPromo.tierSaved'),
                    )
                  }
                />
              )}
              <p className="text-sm">
                <span className="font-semibold">{t('opsPromo.appleState')}: </span>
                {x.activeCodes === 0 ? (
                  t('opsPromo.appleNone')
                ) : (
                  <>
                    {t('opsPromo.appleBatch', { count: x.numberOfCodes })} ·{' '}
                    {t('opsPromo.appleUsed', { used: x.used })}
                    {x.expiresAt &&
                      ` · ${t('opsPromo.appleExpires', { date: fmt(x.expiresAt, locale) })}`}
                  </>
                )}
              </p>
              <p className="text-sm text-muted">
                {t('opsPromo.appleQuarter', { used: x.quarterUsed, quota: x.quarterQuota })} ·{' '}
                {t('opsPromo.appleUnattributed', { count: x.unattributedToday })}
              </p>
              {x.unattributedToday >= x.leakAlertCount && (
                <Notice tone="warning">
                  {t('opsPromo.leakWarning', {
                    count: x.unattributedToday,
                    limit: x.leakAlertCount,
                  })}
                </Notice>
              )}
              {canManage && (
                <div className="flex flex-col gap-2">
                  {confirming === key(x) ? (
                    <div
                      role="group"
                      aria-label={t('opsPromo.replaceCode')}
                      className="flex flex-col gap-2"
                    >
                      <Notice tone="warning">
                        {t('opsPromo.replaceConfirm', { pct: x.pct, term: termName(x) })}
                      </Notice>
                      <div className="flex flex-wrap gap-3">
                        <Button
                          onClick={async () => {
                            setConfirming(null);
                            await run(
                              () =>
                                opsApi(`/ops/v1/promo-tiers/${x.term}/${x.pct}/replace-code`, {
                                  body: {},
                                }),
                              t('opsPromo.replaced'),
                            );
                          }}
                        >
                          {t('opsPromo.replaceYes')}
                        </Button>
                        <Button variant="ghost" onClick={() => setConfirming(null)}>
                          {t('opsPromo.cancel')}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <Button
                      variant="secondary"
                      className="w-fit"
                      onClick={() => setConfirming(key(x))}
                    >
                      {t('opsPromo.replaceCode')}
                      <span className="sr-only">
                        : {t('opsPromo.tierName', { pct: x.pct, term: termName(x) })}
                      </span>
                    </Button>
                  )}
                  {sandbox && (
                    <form
                      className="flex flex-wrap items-end gap-2"
                      aria-label={`${t('opsPromo.sandboxLabel')} ${x.pct} % ${termName(x)}`}
                      onSubmit={(e: FormEvent) => {
                        e.preventDefault();
                        const code = manual[key(x)] ?? '';
                        void run(async () => {
                          await opsApi(`/ops/v1/promo-tiers/${x.term}/${x.pct}/manual-code`, {
                            body: { code },
                          });
                          setManual({ ...manual, [key(x)]: '' });
                        }, t('opsPromo.sandboxSaved'));
                      }}
                    >
                      <Field label={t('opsPromo.sandboxLabel')} hint={t('opsPromo.sandboxHint')}>
                        {({ id, describedBy }) => (
                          <Input
                            id={id}
                            aria-describedby={describedBy}
                            required
                            minLength={3}
                            maxLength={64}
                            autoComplete="off"
                            value={manual[key(x)] ?? ''}
                            onChange={(e) => setManual({ ...manual, [key(x)]: e.target.value })}
                          />
                        )}
                      </Field>
                      <Button type="submit" variant="secondary">
                        {t('opsPromo.sandboxSave')}
                      </Button>
                    </form>
                  )}
                </div>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </section>
  );
}
