'use client';

import { Card, Container, Notice, Stack, Text, useI18n } from '@parkshield/ui';
import Link from 'next/link';
import { CouponCode } from '@/components/coupon-code';
import { PageShell } from '@/components/site-chrome';
import { StoreBadges } from '@/components/store-badges';

export function CouponAppLink({
  code,
  appStoreUrl,
  playStoreUrl,
}: {
  code: string | null;
  appStoreUrl: string | null;
  playStoreUrl: string | null;
}) {
  const { t } = useI18n();
  return (
    <PageShell title={t('campaign.appTitle')}>
      <Container className="max-w-2xl py-10">
        <Card>
          <Stack gap={4}>
            {code ? (
              <>
                <Text>{t('campaign.appLead')}</Text>
                <CouponCode code={code} />
                <a
                  href={`parkshield://app/gutschein/${encodeURIComponent(code)}`}
                  className="bg-primary text-primary-fg flex min-h-14 items-center justify-center rounded-xl px-4 font-bold"
                >
                  {t('appLink.open')}
                </a>
                <Text muted>{t('appLink.noApp')}</Text>
              </>
            ) : (
              <Notice tone="warning">{t('campaign.appInvalid')}</Notice>
            )}
            {(appStoreUrl || playStoreUrl) && (
              <StoreBadges appStoreUrl={appStoreUrl} playStoreUrl={playStoreUrl} />
            )}
            <Link
              href="/app"
              className="text-primary min-h-12 content-center font-semibold underline"
            >
              {t('appPage.nav')}
            </Link>
          </Stack>
        </Card>
      </Container>
    </PageShell>
  );
}
