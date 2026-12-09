'use client';

import { Button, Card, Container, Heading, Stack, Text, useI18n } from '@parkshield/ui';
import { useState } from 'react';
import { PageShell } from '@/components/site-chrome';
import { StoreBadges } from '@/components/store-badges';
import type { PublicCoupon } from '@/lib/api-server';

const APP_LINK = 'https://park-shield.de/app/gutschein/';

export function CampaignView({
  coupon,
  appStoreUrl,
  playStoreUrl,
}: {
  coupon: PublicCoupon | null;
  appStoreUrl: string | null;
  playStoreUrl: string | null;
}) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function copy() {
    if (!coupon) return;
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopied(true);
    } catch {
      // No clipboard access: the code stays selectable on the page.
    }
  }

  const badges =
    appStoreUrl || playStoreUrl ? (
      <StoreBadges appStoreUrl={appStoreUrl} playStoreUrl={playStoreUrl} />
    ) : null;

  if (!coupon) {
    return (
      <PageShell title={t('campaign.notFound')}>
        <Container className="max-w-2xl py-10">
          <Card>
            <Stack gap={4}>
              <Text>{t('campaign.notFoundHint')}</Text>
              {badges}
            </Stack>
          </Card>
        </Container>
      </PageShell>
    );
  }

  const terms = coupon.terms
    .map((x) => t(x === 'year' ? 'campaign.termYear' : 'campaign.termLifetime'))
    .join(' + ');
  return (
    <PageShell title={t('campaign.title')}>
      <Container className="max-w-2xl py-10">
        <Card>
          <Stack gap={4}>
            <Heading level={2} className="text-lg">
              {t('campaign.discount', { pct: coupon.pct })}
            </Heading>
            <Text muted>{t('campaign.terms', { terms })}</Text>
            <div>
              <Text muted className="text-sm">
                {t('campaign.codeLabel')}
              </Text>
              <p className="wrap-anywhere rounded-xl border border-border bg-surface px-4 py-3 text-center font-mono text-3xl font-bold tracking-widest select-all">
                {coupon.code}
              </p>
            </div>
            <Button onClick={copy} variant="secondary" block>
              {t('campaign.copy')}
            </Button>
            <p role="status" className="min-h-6 text-center text-sm font-semibold text-success-fg">
              {copied ? t('campaign.copied') : ''}
            </p>
            <Text>{t('campaign.howTo')}</Text>
            {badges}
            <a
              href={`${APP_LINK}${encodeURIComponent(coupon.code)}`}
              className="inline-flex min-h-12 items-center justify-center font-semibold text-primary underline"
            >
              {t('campaign.openInApp')}
            </a>
          </Stack>
        </Card>
      </Container>
    </PageShell>
  );
}
