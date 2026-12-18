'use client';

import { Card, Container, Heading, Notice, Stack, Text, useI18n } from '@parkshield/ui';
import { Icon } from '@/components/icons';
import { PageShell } from '@/components/site-chrome';
import { StoreBadges } from '@/components/store-badges';

export function DemoSticker({
  appStoreUrl,
  playStoreUrl,
}: {
  appStoreUrl: string | null;
  playStoreUrl: string | null;
}) {
  const { t } = useI18n();
  const steps = ['demoPage.step1', 'demoPage.step2', 'demoPage.step3'] as const;
  return (
    <PageShell title={t('demoPage.title')}>
      <Container className="max-w-3xl py-10">
        <Stack gap={6}>
          <Notice tone="info">{t('demoPage.notice')}</Notice>
          <Card>
            <Stack gap={4}>
              <Text>{t('demoPage.lead')}</Text>
              <Heading level={2} className="text-lg">
                {t('demoPage.howTitle')}
              </Heading>
              <ol className="flex flex-col gap-2">
                {steps.map((k) => (
                  <li key={k} className="flex items-start gap-2">
                    <Icon
                      name="check"
                      className="mt-0.5 size-5 shrink-0 text-success-fg"
                      strokeWidth={3}
                    />
                    {t(k)}
                  </li>
                ))}
              </ol>
              {appStoreUrl || playStoreUrl ? (
                <StoreBadges appStoreUrl={appStoreUrl} playStoreUrl={playStoreUrl} />
              ) : (
                <Text muted>{t('appPage.soon')}</Text>
              )}
            </Stack>
          </Card>
        </Stack>
      </Container>
    </PageShell>
  );
}
