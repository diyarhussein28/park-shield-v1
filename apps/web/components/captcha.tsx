'use client';

import { useI18n } from '@parkshield/ui';
import { useEffect, useRef, useState } from 'react';

const SITEKEY = process.env.NEXT_PUBLIC_FRIENDLY_CAPTCHA_SITEKEY ?? '';
// Inlined at build time by next.config.ts (env), shared with the API: EU unless "global".
const ENDPOINT = process.env.FRIENDLY_CAPTCHA_ENDPOINT === 'global' ? 'global' : 'eu';
export const DEV_CAPTCHA_SOLUTION = 'dev-captcha-ok';

/**
 * Friendly Captcha (proof of work, no cookies, EU endpoint). Without a sitekey nothing is shown and a fixed
 * solution is sent: the API either runs without a captcha (CAPTCHA_PROVIDER=none, production since
 * 2026-11-29) or, in test environments, its local fake accepts that solution.
 */
export function Captcha({ onSolved }: { onSolved: (solution: string | undefined) => void }) {
  const { locale } = useI18n();
  const ref = useRef<HTMLDivElement>(null);
  const [handle, setHandle] = useState<{ destroy(): void } | null>(null);

  useEffect(() => {
    if (!SITEKEY) {
      onSolved(DEV_CAPTCHA_SOLUTION);
      return;
    }
    let widget: { destroy(): void } | null = null;
    let cancelled = false;
    void import('@friendlycaptcha/sdk').then(({ FriendlyCaptchaSDK }) => {
      if (cancelled || !ref.current) return;
      const sdk = new FriendlyCaptchaSDK({ apiEndpoint: ENDPOINT });
      const w = sdk.createWidget({
        element: ref.current,
        sitekey: SITEKEY,
        language: locale,
        startMode: 'auto',
      });
      w.addEventListener('frc:widget.complete', (e) => onSolved(e.detail.response));
      w.addEventListener('frc:widget.expire', () => onSolved(undefined));
      widget = w;
      setHandle(w);
    });
    return () => {
      cancelled = true;
      widget?.destroy();
    };
  }, [locale, onSolved]);

  if (!SITEKEY) return null;
  return <div ref={ref} data-ready={Boolean(handle)} />;
}
