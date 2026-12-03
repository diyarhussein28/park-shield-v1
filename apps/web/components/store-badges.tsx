'use client';

import { useI18n } from '@parkshield/ui';
import { cx } from '@/lib/cx';
import { useBrowserValue } from '@/lib/use-browser-value';

type Platform = 'ios' | 'android' | 'other';

/**
 * The phone's platform from the user agent. iPadOS reports itself as a Mac, so a Mac with touch
 * points counts as iOS. Used only to put the matching store first; both stores always stay visible.
 */
export function detectPlatform(userAgent: string, maxTouchPoints = 0): Platform {
  const ua = userAgent.toLowerCase();
  if (ua.includes('android')) return 'android';
  if (['iphone', 'ipad', 'ipod'].some((d) => ua.includes(d))) return 'ios';
  if (ua.includes('macintosh') && maxTouchPoints > 1) return 'ios';
  return 'other';
}

/** Apple logo (Font Awesome Free 6, CC BY 4.0, https://fontawesome.com/license/free). */
const APPLE_LOGO =
  'M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z';

/** Google Play logo in its four colours (shape from Simple Icons, CC0). */
const PLAY_PARTS = [
  {
    fill: '#4285F4',
    d: 'M1.337.924a1.486 1.486 0 0 0-.112.568v21.017c0 .217.045.419.124.6l11.155-11.087L1.337.924z',
  },
  {
    fill: '#34A853',
    d: 'M13.544 10.989l3.258-3.238L3.45.195a1.466 1.466 0 0 0-.946-.179l11.04 10.973z',
  },
  {
    fill: '#FBBC04',
    d: 'M22.018 13.298l-3.919 2.218-3.515-3.493 3.543-3.521 3.891 2.202a1.49 1.49 0 0 1 0 2.594z',
  },
  {
    fill: '#EA4335',
    d: 'M13.544 13.056l-11 10.933c.298.036.612-.016.906-.183l13.324-7.54-3.23-3.21z',
  },
];

const badge =
  'group inline-flex min-h-14 min-w-[11.5rem] items-center gap-3 rounded-xl border border-white/25 bg-black px-4 py-2 text-left text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-neutral-900 hover:shadow-md focus-visible:outline-offset-4 motion-reduce:transition-none motion-reduce:hover:translate-y-0';

function AppStoreBadge({ href, highlight }: { href: string; highlight: boolean }) {
  const { t } = useI18n();
  return (
    <a
      href={href}
      className={cx(badge, highlight && 'ring-2 ring-accent')}
      aria-label={t('appPage.appStore')}
      data-store="app-store"
    >
      <svg viewBox="0 0 384 512" aria-hidden="true" className="size-7 shrink-0 fill-current">
        <path d={APPLE_LOGO} />
      </svg>
      <span className="flex flex-col leading-tight">
        <span className="text-xs">{t('appPage.appStoreTop')}</span>
        <span className="text-xl font-semibold tracking-tight">App Store</span>
      </span>
    </a>
  );
}

function PlayStoreBadge({ href, highlight }: { href: string; highlight: boolean }) {
  const { t } = useI18n();
  return (
    <a
      href={href}
      className={cx(badge, highlight && 'ring-2 ring-accent')}
      aria-label={t('appPage.playStore')}
      data-store="google-play"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="size-7 shrink-0">
        {PLAY_PARTS.map((p) => (
          <path key={p.fill} d={p.d} fill={p.fill} />
        ))}
      </svg>
      <span className="flex flex-col leading-tight">
        <span className="text-xs uppercase tracking-wide">{t('appPage.playStoreTop')}</span>
        <span className="text-xl font-semibold tracking-tight">Google Play</span>
      </span>
    </a>
  );
}

/**
 * The two store buttons. Plain https links on purpose: on an iPhone an apps.apple.com link opens the
 * App Store app and on Android a play.google.com link opens the Play Store app, directly on the
 * ParkShield page. The visitor's own store comes first and gets a ring; on a computer both stay equal.
 */
export function StoreBadges({
  appStoreUrl,
  playStoreUrl,
  className,
}: {
  appStoreUrl: string | null;
  playStoreUrl: string | null;
  className?: string;
}) {
  const platform = useBrowserValue<Platform>(
    () => detectPlatform(navigator.userAgent, navigator.maxTouchPoints),
    'other',
  );
  const apple = appStoreUrl && (
    <AppStoreBadge key="ios" href={appStoreUrl} highlight={platform === 'ios'} />
  );
  const play = playStoreUrl && (
    <PlayStoreBadge key="android" href={playStoreUrl} highlight={platform === 'android'} />
  );
  if (!apple && !play) return null;
  return (
    <div className={cx('flex flex-wrap gap-3', className)} data-platform={platform}>
      {platform === 'android' ? [play, apple] : [apple, play]}
    </div>
  );
}
