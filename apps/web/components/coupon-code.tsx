'use client';

import { Button, Text, useI18n } from '@parkshield/ui';
import { useState } from 'react';

/** The code, large and selectable, with „Code kopieren“ (also on the app-link fallback page). */
export function CouponCode({ code }: { code: string }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // No clipboard access: the code stays selectable on the page.
    }
  }

  return (
    <>
      <div>
        <Text muted className="text-sm">
          {t('campaign.codeLabel')}
        </Text>
        <p className="wrap-anywhere rounded-xl border border-border bg-surface px-4 py-3 text-center font-mono text-3xl font-bold tracking-widest select-all">
          {code}
        </p>
      </div>
      <Button onClick={copy} variant="secondary" block>
        {t('campaign.copy')}
      </Button>
      <p role="status" className="min-h-6 text-center text-sm font-semibold text-success-fg">
        {copied ? t('campaign.copied') : ''}
      </p>
    </>
  );
}
