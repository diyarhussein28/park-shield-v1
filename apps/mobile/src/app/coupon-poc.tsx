import { useEffect, useState } from 'react';
import { Platform, Text } from 'react-native';
import { Field } from '@/components/form';
import { Banner, Button, Card, P, Screen, Title } from '@/components/ui';
import { api } from '@/lib/api';
import {
  buyOption,
  buyProduct,
  COUPON_TAG,
  couponPocEnabled,
  entitlementSummary,
  lifetimeCoupon,
  openAppleRedemption,
  presentAppleSheet,
  yearlyOptions,
  type PocOption,
} from '@/lib/coupon-poc';
import type { PortalMe } from '@/lib/portal';
import { isStoreBillingAvailable } from '@/lib/purchases';
import type { PurchasesStoreProduct } from 'react-native-purchases';

/**
 * Store coupons PoC (P2), test builds only: open with `parkshield://coupon-poc`. Not linked from any
 * screen; texts are deliberately not in packages/i18n (an internal test tool like the website's /dev
 * pages, never shown to customers). Purchases here are sandbox / license-tester purchases on the test
 * server; the consent proof is stored first through /v1/billing/store/prepare, as in the real flow.
 */
export default function CouponPoc() {
  const [userId, setUserId] = useState<string | null>(null);
  const [options, setOptions] = useState<PocOption[]>([]);
  const [lifetime, setLifetime] = useState<PurchasesStoreProduct | null>(null);
  const [code, setCode] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const add = (line: string) => setLog((l) => [`${new Date().toLocaleTimeString()} ${line}`, ...l]);

  useEffect(() => {
    if (!couponPocEnabled() || !isStoreBillingAvailable()) return;
    void api<PortalMe>('/v1/me')
      .then((me) => setUserId(me.id ?? null))
      .catch((e: Error) => add(`me: ${e.message}`));
    if (Platform.OS === 'android') {
      void yearlyOptions()
        .then(setOptions)
        .catch((e: Error) => add(`options: ${e.message}`));
      void lifetimeCoupon()
        .then(setLifetime)
        .catch((e: Error) => add(`lifetime: ${e.message}`));
    }
  }, []);

  if (!couponPocEnabled()) {
    return (
      <Screen>
        <P>Not available in this build.</P>
      </Screen>
    );
  }
  if (!isStoreBillingAvailable()) {
    return (
      <Screen>
        <P>Store billing is not available here (Expo Go or no RevenueCat key).</P>
      </Screen>
    );
  }

  const run = async (label: string, fn: () => Promise<unknown>) => {
    if (!userId) return add('no user id yet');
    setBusy(true);
    try {
      // The same consent proof as the real paywall: the current text versions, then prepare.
      await api<{ immediateStart: { version: string }; terms: { version: string } }>(
        '/v1/legal/checkout-texts?locale=de',
      )
        .then((t) =>
          api('/v1/billing/store/prepare', {
            body: {
              platform: Platform.OS === 'ios' ? 'ios' : 'android',
              immediateStartVersion: t.immediateStart.version,
              termsVersion: t.terms.version,
            },
          }),
        )
        .catch((e: Error) => add(`prepare: ${e.message}`));
      await fn();
      add(`${label}: done`);
      const sync = await api<{ status: string }>('/v1/billing/store/sync', { body: {} }).catch(
        (e: Error) => ({ status: `error ${e.message}` }),
      );
      add(`server sync: ${sync.status}`);
      add(`store: ${await entitlementSummary(userId)}`);
    } catch (e) {
      const err = e as { userCancelled?: boolean; message?: string; code?: string };
      add(`${label}: ${err.userCancelled ? 'cancelled' : `${err.code ?? ''} ${err.message ?? e}`}`);
    } finally {
      setBusy(false);
    }
  };

  const coupon = options.filter((o) => o.option.tags.includes(COUPON_TAG));

  return (
    <Screen>
      <Title>Coupon PoC</Title>
      <Banner tone="warn">
        Test build only. Sandbox / license-tester purchases on the test server.
      </Banner>
      <P>User: {userId ?? '…'}</P>

      {Platform.OS === 'android' ? (
        <Card>
          <P>All options of parkshield_yearly (expect base plan + coupon-25):</P>
          {options.map((o) => (
            <Text key={o.option.id} selectable>
              {o.label}
            </Text>
          ))}
          {coupon.map((o) => (
            <Button
              key={o.option.id}
              label={`Buy ${o.option.id}`}
              busy={busy}
              onPress={() => void run(`buy ${o.option.id}`, () => buyOption(o.option, userId!))}
            />
          ))}
          <P>
            Lifetime coupon product:{' '}
            {lifetime ? `${lifetime.identifier} · ${lifetime.priceString}` : 'not found'}
          </P>
          {lifetime ? (
            <Button
              label={`Buy ${lifetime.identifier}`}
              busy={busy}
              onPress={() => void run('buy lifetime c25', () => buyProduct(lifetime, userId!))}
            />
          ) : null}
        </Card>
      ) : (
        <Card>
          <P>Apple offer code (sandbox code from App Store Connect):</P>
          <Field label="Code" value={code} onChangeText={setCode} autoCapitalize="characters" ltr />
          <Button
            label="Redeem in Apple's sheet"
            busy={busy}
            onPress={() => void run('apple sheet', () => presentAppleSheet(userId!))}
          />
          <Button
            label="Open Apple's redemption page"
            variant="secondary"
            disabled={!code.trim()}
            onPress={() => void openAppleRedemption(code)}
          />
          <Button
            label="Check store + server"
            variant="ghost"
            busy={busy}
            onPress={() => void run('check', () => Promise.resolve())}
          />
        </Card>
      )}

      <Card>
        {log.map((l, i) => (
          <Text key={i} selectable>
            {l}
          </Text>
        ))}
      </Card>
    </Screen>
  );
}
