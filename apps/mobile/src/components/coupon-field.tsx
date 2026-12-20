import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import {
  checkCoupon,
  couponErrorKey,
  releaseCoupon,
  takePendingCoupon,
  type CouponCheck,
  type CouponOffer,
} from '@/lib/coupons';
import { lang, t } from '@/lib/i18n';
import { errorText, euro } from '@/lib/portal';
import { space, type as typeScale } from '@/theme/tokens';
import { Field } from './form';
import { Banner, Button, P, useTheme } from './ui';

/**
 * One price line per offered term (design §11): „14,99 € im ersten Jahr, danach 19,99 € / Jahr“ for the
 * year, „22,49 € statt 29,99 €“ for Lifetime. `storePrices` carries the store's own price strings (Android,
 * where Play rounds); without one the price comes from the server's `priceCents` (iOS).
 */
export function couponPriceLines(
  offers: CouponOffer[],
  full: { year: string; lifetime: string },
  storePrices: Partial<Record<CouponOffer['term'], string>> = {},
  fullYearCents?: number,
): { term: CouponOffer['term']; text: string }[] {
  return offers.map((o) => {
    const price = storePrices[o.term] ?? euro(o.priceCents, lang());
    return o.term === 'year'
      ? {
          term: o.term,
          text: t('couponYearPrice', {
            price,
            // The renewal at the normal price is written like the store writes it (same format as the
            // coupon price next to it, 2026-12-10 device test); any other amount in our own format.
            renewal:
              o.renewalCents === null || o.renewalCents === fullYearCents
                ? full.year
                : euro(o.renewalCents, lang()),
          }),
        }
      : { term: o.term, text: t('couponLifetimePrice', { price, full: full.lifetime }) };
  });
}

/**
 * „Gutscheincode?“ on the store paywall: a link that opens the code input, „Prüfen“ (server check and
 * reservation), then „CODE · 25 % Rabatt“ with the discounted prices and „Entfernen“. Shown only while the
 * server's kill switch (`couponsEnabled` in GET /v1/app/config) is on, so with it off the paywall is
 * exactly as before. A coupon from a link (`/app/gutschein/<code>`) is taken once and checked at once.
 *
 * Pay first (plan 2026-12-20, decision 5): the paywall without a full session passes `enabled` (the
 * signup mode's `couponsEnabled`; /v1/app/config needs a session) and `beforeCheck` (the provisional
 * account and RevenueCat before the check). There a link's code is filled in and waits for the tap:
 * nothing is created without one (rule A1).
 *
 * The paywall (2026-12-20) shows its own „Gutscheincode“ link in the links row under the order button:
 * it passes `open` / `onOpenChange` (then this field draws no link of its own and nothing while closed)
 * and learns from `onEnabledChange` whether coupons are on at all (no link without them).
 */
export function CouponField({
  applied,
  onChange,
  full,
  fullYearCents,
  storePrices,
  disabled,
  enabled: enabledProp,
  beforeCheck,
  open: openProp,
  onOpenChange,
  onEnabledChange,
}: {
  applied: CouponCheck | null;
  onChange: (check: CouponCheck | null) => void;
  /** The prices without a coupon, formatted (the store's own where it sells the plan). */
  full: { year: string; lifetime: string };
  /** The yearly price behind `full.year`, in cents. */
  fullYearCents?: number;
  storePrices?: Partial<Record<CouponOffer['term'], string>>;
  disabled?: boolean;
  /** Overrides the `/v1/app/config` read (which is then skipped). */
  enabled?: boolean;
  /** Runs before the server check; `false` stops the check quietly (the screen went elsewhere). */
  beforeCheck?: () => Promise<boolean | void>;
  /** The input shown (controlled by the caller, who then draws the link). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Called with whether coupons are on (the caller's link shows only then). */
  onEnabledChange?: (enabled: boolean) => void;
}) {
  const c = useTheme();
  const [configEnabled, setConfigEnabled] = useState(false);
  const enabled = enabledProp ?? configEnabled;
  const [ownOpen, setOwnOpen] = useState(false);
  const controlled = openProp !== undefined;
  const open = controlled ? openProp : ownOpen;
  const setOpen = (v: boolean) => {
    if (!controlled) setOwnOpen(v);
    onOpenChange?.(v);
  };
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const checked = useRef(false);

  const run = async (raw: string) => {
    const value = raw.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      if (beforeCheck && (await beforeCheck()) === false) return;
      onChange(await checkCoupon(value));
    } catch (err) {
      const key = couponErrorKey(err);
      setError(key ? t(key) : errorText(err));
    } finally {
      setBusy(false);
    }
  };

  // A coupon from a link, taken once coupons are on: checked at once, or (beforeCheck) left for the tap.
  const takeLinkCoupon = () => {
    const pending = checked.current ? null : takePendingCoupon();
    if (!pending) return;
    checked.current = true;
    setOpen(true);
    setCode(pending.toUpperCase());
    if (!beforeCheck) void run(pending);
  };

  const fromConfig = enabledProp === undefined;
  useEffect(() => {
    let on = true;
    // Coupons on/off from the caller (pay first: the signup mode), or from the server's config.
    const couponsOn = fromConfig
      ? api<{ couponsEnabled?: boolean }>('/v1/app/config').then((cfg) => {
          if (on && cfg.couponsEnabled) setConfigEnabled(true);
          return Boolean(cfg.couponsEnabled);
        })
      : Promise.resolve(Boolean(enabledProp));
    void couponsOn
      .then((yes) => {
        if (on && yes) takeLinkCoupon();
      })
      .catch(() => undefined);
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fromConfig, enabledProp]);

  useEffect(() => {
    onEnabledChange?.(enabled);
  }, [enabled, onEnabledChange]);

  if (!enabled) return null;

  if (applied) {
    const lines = couponPriceLines(applied.offers, full, storePrices, fullYearCents);
    return (
      <View style={s.box} testID="coupon-applied">
        <View style={s.row}>
          <Text style={[typeScale.label, { color: c.fg, flex: 1 }]}>
            {t('couponApplied', { code: applied.code, pct: applied.pct })}
          </Text>
          <Button
            variant="ghost"
            label={t('couponRemove')}
            disabled={disabled}
            onPress={() => {
              void releaseCoupon(applied.code);
              onChange(null);
              setCode('');
              setOpen(false);
            }}
            testID="coupon-remove"
          />
        </View>
        {lines.map((l) => (
          <P key={l.term} muted>
            {l.text}
          </P>
        ))}
      </View>
    );
  }

  if (!open) {
    if (controlled) return null;
    return (
      <Text
        style={[typeScale.label, s.link, { color: c.fg }]}
        accessibilityRole="link"
        onPress={() => setOpen(true)}
        testID="coupon-link"
      >
        {t('couponLink')}
      </Text>
    );
  }

  return (
    <View style={s.box} testID="coupon-input">
      <Field
        label={t('couponLabel')}
        value={code}
        onChangeText={(v) => {
          setCode(v);
          setError(null);
        }}
        editable={!busy && !disabled}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={60}
        ltr
      />
      {error && <Banner tone="err">{error}</Banner>}
      <Button
        variant="secondary"
        label={t('couponCheck')}
        onPress={() => void run(code)}
        busy={busy}
        disabled={busy || disabled || !code.trim()}
        testID="coupon-check"
      />
    </View>
  );
}

const s = StyleSheet.create({
  box: { gap: space.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  link: { fontWeight: '700', textDecorationLine: 'underline' },
});
