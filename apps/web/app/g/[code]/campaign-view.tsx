'use client';

import { Card, Container, Heading, Stack, Text, useI18n } from '@parkshield/ui';
import { CouponCode } from '@/components/coupon-code';
import { PageShell } from '@/components/site-chrome';
import { StoreBadges } from '@/components/store-badges';
import type { CampaignLookup } from '@/lib/api-server';

const APP_LINK = 'https://park-shield.de/app/gutschein/';

export function CampaignView({
  lookup,
  code,
  appStoreUrl,
  playStoreUrl,
}: {
  lookup: CampaignLookup;
  /** The code from the link (normalised), or null when it cannot be a coupon code. */
  code: string | null;
  appStoreUrl: string | null;
  playStoreUrl: string | null;
}) {
  const { t } = useI18n();

  const badges =
    appStoreUrl || playStoreUrl ? (
      <StoreBadges appStoreUrl={appStoreUrl} playStoreUrl={playStoreUrl} />
    ) : null;

  // Too many visits from the visitor's network (rate limit) or the API is away: never "does not exist".
  if (lookup.status === 'busy') {
    return (
      <PageShell title={t('campaign.busy')}>
        <Container className="max-w-2xl py-10">
          <Card>
            <Stack gap={4}>
              <Text>{t('campaign.busyHint')}</Text>
              {code && <CouponCode code={code} />}
              {badges}
            </Stack>
          </Card>
        </Container>
      </PageShell>
    );
  }

  if (lookup.status === 'missing') {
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

  const coupon = lookup.coupon;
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
            <CouponCode code={coupon.code} />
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
