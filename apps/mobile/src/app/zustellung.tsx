import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { Fragment, useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { IconTile } from '@/components/form';
import { Banner, Button, Card, P, Screen, Title, useTheme } from '@/components/ui';
import { api } from '@/lib/api';
import { lang, t } from '@/lib/i18n';
import { errorText, type DeliveryHelp } from '@/lib/portal';
import { pt, type MessageKey } from '@/lib/portal-i18n';
import { type as typeScale } from '@/theme/tokens';

/** Plain-language reason for a delivery outcome (SP-05). Unknown provider codes get a generic text. */
function reasonText(status: string, reason: string | null): string | null {
  if (!reason) return null;
  const known = [
    'quiet_hours',
    'sensitive_spot',
    'kill_switch',
    'fair_use',
    'http_404',
    'http_410',
  ];
  if (known.includes(reason)) return pt(`deliveryHelp.r_${reason}` as MessageKey);
  if (reason.startsWith('http_')) return pt('deliveryHelp.r_push_error');
  return status === 'failed' ? pt('deliveryHelp.r_error') : null;
}

/**
 * SP-05 „Warnung nicht bekommen?“ (web: /konto/zustellung): set-up checks and the latest attempts.
 * Alerts are app push only since 2026-11-21, so the checks are the app, the verified mobile number
 * (the one SMS after 30 minutes), quiet hours and the tested decal. Redesign 2027: each check with a
 * green or yellow icon tile (the text says what is fine or missing), attempts as rows in one card.
 */
export default function DeliveryHelpScreen() {
  const c = useTheme();
  const router = useRouter();
  const [data, setData] = useState<DeliveryHelp | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      void api<DeliveryHelp>('/v1/me/deliveries')
        .then(setData)
        .catch((err) => setError(errorText(err)));
    }, []),
  );

  const Check = ({
    ok,
    children,
    fix,
  }: {
    ok: boolean;
    children: ReactNode;
    fix?: { href: Href; label: string };
  }) => (
    <View style={st.check}>
      <View style={st.checkRow}>
        <IconTile icon={ok ? 'check' : 'alert'} tone={ok ? 'green' : 'yellow'} />
        <Text style={[typeScale.body, st.checkText, { color: c.fg }]}>{children}</Text>
      </View>
      {!ok && fix && (
        <Button label={fix.label} variant="secondary" onPress={() => router.push(fix.href)} />
      )}
    </View>
  );
  const channel = (ch: string) => pt('channels.channelName', { channel: ch });

  if (!data) return <Screen>{error ? <Banner tone="err">{error}</Banner> : <P muted>…</P>}</Screen>;
  const s = data.setup;
  const notifications = {
    href: '/benachrichtigungen' as Href,
    label: pt('deliveryHelp.goNotifications'),
  };

  return (
    <Screen>
      <P muted>{pt('deliveryHelp.intro')}</P>
      <Card>
        <Title>{pt('deliveryHelp.checksTitle')}</Title>
        <Check ok={s.appDevices > 0 && s.appFailing === 0} fix={notifications}>
          {s.appDevices > 0
            ? pt('deliveryHelp.okApp', { count: s.appDevices })
            : pt('deliveryHelp.noApp')}
        </Check>
        <Check ok={s.sms} fix={{ href: '/benachrichtigungen', label: t('helpPhoneFix') }}>
          {s.sms ? t('helpPhoneOk') : t('helpPhoneMissing')}
          {s.sms && s.smsUsage.limit > 0
            ? ` ${t('smsUsage', { used: s.smsUsage.used, limit: s.smsUsage.limit })}`
            : ''}
        </Check>
        {s.quietHours > 0 && (
          <Check ok={false} fix={notifications}>
            {pt('deliveryHelp.quietHours', { count: s.quietHours })}
          </Check>
        )}
        {!s.decalTested && (
          <Check ok={false} fix={{ href: '/fahrzeuge', label: pt('deliveryHelp.goTest') }}>
            {pt('deliveryHelp.notTested')}
          </Check>
        )}
        {s.switchedOff.length > 0 && (
          <Check ok={false}>
            {pt('deliveryHelp.switchedOff', { channels: s.switchedOff.map(channel).join(', ') })}
          </Check>
        )}
      </Card>
      <Card>
        <Title>{pt('deliveryHelp.attemptsTitle')}</Title>
        {data.attempts.length === 0 ? (
          <P muted>{pt('deliveryHelp.none')}</P>
        ) : (
          data.attempts.map((d, i) => {
            const why = reasonText(d.status, d.reason);
            return (
              <Fragment key={`${d.alertId}-${i}`}>
                {i > 0 && <View style={[st.separator, { backgroundColor: c.separator }]} />}
                <View style={st.attempt}>
                  <P style={{ fontWeight: '700' }}>
                    {pt('deliveryHelp.attempt', {
                      type: lang() === 'en' ? d.type.en : d.type.de,
                      nickname: d.nickname,
                      channel: channel(d.channel),
                      at: new Date(d.at),
                    })}
                  </P>
                  <P>{pt(`deliveryHelp.s_${d.status}` as MessageKey)}</P>
                  {why && <P muted>{`${pt('deliveryHelp.fix')}: ${why}`}</P>}
                </View>
              </Fragment>
            );
          })
        )}
      </Card>
    </Screen>
  );
}

/** Named `st`: inside the screen `s` is the set-up summary. */
const st = StyleSheet.create({
  check: { gap: 8, paddingVertical: 4 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  checkText: { flex: 1, minWidth: 0 },
  attempt: { gap: 2, paddingVertical: 10 },
  separator: { height: 1 },
});
