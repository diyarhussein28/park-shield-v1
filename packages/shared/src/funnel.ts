/**
 * Anonymous sign-up steps (2026-12-18, docs/superpowers/plans/2026-12-18-signup-funnel-demo.md):
 * the app reports each step once per install, the API keeps only a daily count per step, platform and
 * app version. No user, device, session or IP is ever stored with a step.
 */
export const FUNNEL_STEPS = [
  'welcome_1',
  'welcome_2',
  'welcome_3',
  'welcome_4',
  'welcome_5',
  'demo_open',
  'demo_alert',
  'demo_done',
  'register_open',
  'register_code_sent',
  'register_done',
  'paywall_view',
  'paywall_buy_year',
  'paywall_buy_lifetime',
  'paywall_later',
  'purchase_done',
  'purchase_cancelled',
  'purchase_failed',
  'alerts_setup_view',
  'push_allowed',
  'push_denied',
  'sms_linked',
  'sms_skipped',
  'sticker_order_done',
  // iOS ad measurement (2026-12-19): the answer on the consent screen, counted without any identifier.
  'measure_yes',
  'measure_no',
] as const;

export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export function isFunnelStep(v: unknown): v is FunnelStep {
  return typeof v === 'string' && (FUNNEL_STEPS as readonly string[]).includes(v);
}

export const FUNNEL_PLATFORMS = ['ios', 'android'] as const;
export type FunnelPlatform = (typeof FUNNEL_PLATFORMS)[number];
