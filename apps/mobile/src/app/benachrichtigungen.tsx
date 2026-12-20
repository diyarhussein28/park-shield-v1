import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { Check, Field, GlassList, H3, IconTile, ListRow, ListSwitchRow } from '@/components/form';
import { PhoneCard } from '@/components/phone-setup';
import { PushOffBanner } from '@/components/push-warning';
import { Banner, Button, Card, P, Screen, Title, useTheme } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { APP_VERSION, HAS_FIREBASE } from '@/lib/config';
import { t } from '@/lib/i18n';
import {
  errorText,
  type ChannelsOverview,
  type QuietHours,
  type QuietRule,
  type Usage,
} from '@/lib/portal';
import { pt, type MessageKey } from '@/lib/portal-i18n';
import { permission, registerDevice, requestPermission, type PushPermission } from '@/lib/push';
import { useOptionalProfile } from '@/lib/profile';
import { space, type as typeScale } from '@/theme/tokens';

/**
 * „Benachrichtigungen“ (redesign 2027, frame 6.3; web: /konto/benachrichtigungen): alerts come by app
 * push only (2026-11-21). On top „Sie sind erreichbar“ while this phone gets them (else the warning and
 * the way to fix it), then „So erreichen wir Sie“ — the app notification, the reminder after 10 minutes,
 * the SMS after 30 minutes — and the system settings (sound, Focus, lock screen). Below: the verified
 * mobile number (add, change, remove), quiet hours and the phones signed in. E-mail, browser push,
 * channel order and WhatsApp are gone.
 */
export default function Notifications() {
  const profile = useOptionalProfile();
  const [data, setData] = useState<ChannelsOverview | null>(null);
  const [usage, setUsage] = useState<Usage | undefined>(undefined);
  const [quiet, setQuiet] = useState<QuietHours | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const [channels, used, q] = await Promise.all([
        api<ChannelsOverview>('/v1/channels'),
        api<Usage>('/v1/me/usage').catch(() => undefined),
        api<QuietHours>('/v1/quiet-hours'),
      ]);
      setData(channels);
      setUsage(used);
      setQuiet(q);
    } catch (err) {
      setError(errorText(err));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void reload();
    }, [reload]),
  );

  return (
    <Screen>
      {error && <Banner tone="err">{error}</Banner>}
      {data && <PushOffBanner pushReady={data.app.devices.length > 0} onChanged={reload} />}
      {data && (
        <AppPush devices={data.app.devices} phone={data.sms?.phone ?? null} reload={reload} />
      )}
      {data && (
        <PhoneCard
          phone={data.sms?.phone ?? null}
          usage={usage}
          onChanged={async () => {
            // Konto shows the number from the profile: refresh it too (added or removed, 2026-12-18).
            await Promise.all([reload(), profile?.reload()]);
          }}
        />
      )}
      {quiet && <QuietHoursCard initial={quiet} />}
      {data && <Devices devices={data.app.devices} />}
    </Screen>
  );
}

/**
 * This app's notifications: „Sie sind erreichbar“ only while the permission is granted and a device is
 * registered; „So erreichen wir Sie“ with the push row (on or off), the reminder and the SMS row; the
 * button to the system settings. Allowed but not registered yet (e.g. switched on in the iOS settings):
 * registers this device and reloads, so it counts at once.
 */
function AppPush({
  devices,
  phone,
  reload,
}: {
  devices: ChannelsOverview['app']['devices'];
  phone: string | null;
  reload: () => Promise<void>;
}) {
  const c = useTheme();
  const [push, setPush] = useState<PushPermission | null>(null);
  const none = devices.length === 0;
  useFocusEffect(
    useCallback(() => {
      void permission()
        .then(async (p) => {
          setPush(p);
          if (p === 'granted' && none && (await registerDevice().catch(() => false))) {
            await reload();
          }
        })
        .catch(() => setPush(null));
    }, [none, reload]),
  );
  const [retrying, setRetrying] = useState(false);
  const [retryFailed, setRetryFailed] = useState(false);
  const allow = async () => {
    const p = await requestPermission().catch(() => 'undetermined' as const);
    setPush(p);
    if (p === 'granted') await reload();
  };
  // Allowed in the system, but no token reached the API (2026-11-29: an iOS build without the
  // Firebase file). Never say „eingeschaltet“ then: the owner would wait for pushes that never come.
  const retry = async () => {
    setRetrying(true);
    setRetryFailed(false);
    const ok = await registerDevice().catch(() => false);
    if (ok) await reload();
    else setRetryFailed(true);
    setRetrying(false);
  };
  const on = push === 'granted' && !none;
  return (
    <>
      {on && (
        <Card
          testID="notif-reachable"
          style={[s.reachable, { backgroundColor: c.okCardBg, borderColor: c.okCardBorder }]}
        >
          <IconTile icon="bell" tone="green" />
          <View style={s.reachableText}>
            <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]}>
              {t('notifReachableTitle')}
            </Text>
            <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
              {t('notificationsOn')}
            </Text>
          </View>
        </Card>
      )}
      {!HAS_FIREBASE ? (
        <Banner tone="warn">{t('pushNoFirebase')}</Banner>
      ) : push === 'granted' && none ? (
        <>
          <Banner tone="warn" testID="push-not-registered">
            {t('pushNotRegistered')}
          </Banner>
          {retryFailed && <Banner tone="err">{t('pushRetryFailed')}</Banner>}
          <Button
            label={t('pushRetry')}
            onPress={() => void retry()}
            disabled={retrying}
            testID="push-retry"
          />
        </>
      ) : push === 'undetermined' ? (
        <Button label={t('pushTitle')} onPress={() => void allow()} testID="push-allow-card" />
      ) : null}
      <GlassList title={t('notifHowTitle')} testID="notif-how">
        <ListRow
          inList
          icon="phone"
          title={t('appPushTitle')}
          text={t('notifPushRowText')}
          value={on ? t('pushActive') : t('pushInactive')}
          testID="row-push"
        />
        <ListRow
          inList
          icon="clock"
          title={t('notifReminderRow')}
          text={t('notifReminderText')}
          value={t('notifAlwaysOn')}
        />
        <ListRow
          inList
          icon="chat"
          title={t('notifSmsRow')}
          text={phone ? t('notifPhone') : t('notifNoPhone')}
        />
      </GlassList>
      {/* Always reachable: the alert sound, Focus modes and the lock screen are set in the system. */}
      <Button
        label={t('pushOpenSettings')}
        variant="secondary"
        onPress={() => void Linking.openSettings()}
        testID="open-settings"
      />
    </>
  );
}

/** The phones signed in to this app for notifications. */
function Devices({ devices }: { devices: ChannelsOverview['app']['devices'] }) {
  if (devices.length === 0)
    return (
      <View style={s.devices}>
        <H3>{t('appDevices')}</H3>
        <P muted>{t('appDevicesNone')}</P>
      </View>
    );
  return (
    <GlassList title={t('appDevices')}>
      {devices.map((d) => (
        <ListRow
          key={d.id}
          inList
          icon="phone"
          title={t('appDevice', {
            platform: d.platform === 'ios' ? 'iPhone' : 'Android',
            version: d.appVersion ?? APP_VERSION,
            date: new Date(d.lastSeenAt).toLocaleDateString(),
          })}
        />
      ))}
    </GlassList>
  );
}

const DAYS = [0, 1, 2, 3, 4, 5, 6];
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** OW-06 / US-26: quiet hours per weekday; urgent alerts bypass them by default. */
function QuietHoursCard({ initial }: { initial: QuietHours }) {
  const [data, setData] = useState(initial);
  const [days, setDays] = useState<number[]>([...DAYS]);
  const [start, setStart] = useState('22:00');
  const [end, setEnd] = useState('07:00');
  const [urgentBypass, setUrgentBypass] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dayText = (list: number[]) => {
    const key = list.join(',');
    if (key === '0,1,2,3,4,5,6') return pt('quiet.everyDay');
    if (key === '0,1,2,3,4') return pt('quiet.weekdays');
    if (key === '5,6') return pt('quiet.weekend');
    return list.map((d) => pt(`quiet.day${d}` as MessageKey)).join(', ');
  };
  const ruleText = (r: QuietRule) =>
    pt('quiet.rule', { days: dayText(r.days), start: r.start, end: r.end });

  const add = async () => {
    setError(null);
    if (!days.length) {
      setError(pt('quiet.daysRequired'));
      return;
    }
    setBusy(true);
    try {
      setData(
        await api<QuietHours>('/v1/quiet-hours', {
          body: { days: [...days].sort(), start, end, urgentBypass },
        }),
      );
    } catch (err) {
      setError(
        err instanceof ApiError && err.body?.error === 'rule_limit'
          ? pt('quiet.limit', { limit: 7 })
          : errorText(err),
      );
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    await api(`/v1/quiet-hours/${id}`, { method: 'DELETE' }).catch(() => undefined);
    setData(await api<QuietHours>('/v1/quiet-hours'));
  };

  return (
    <Card>
      <Title>{pt('quiet.title')}</Title>
      <P>{pt('quiet.intro')}</P>
      {data.rules.length === 0 ? (
        <P muted>{pt('quiet.none')}</P>
      ) : (
        data.rules.map((r) => (
          <View key={r.id} style={s.item}>
            <P style={{ fontWeight: '700' }}>
              {ruleText(r)} · {r.urgentBypass ? pt('quiet.ruleUrgent') : pt('quiet.ruleAll')}
            </P>
            <Button
              variant="secondary"
              label={pt('quiet.removeLabel', { rule: ruleText(r) })}
              onPress={() => void remove(r.id)}
            />
          </View>
        ))
      )}
      <H3>{pt('quiet.add')}</H3>
      <P style={{ fontWeight: '700' }}>{pt('quiet.days')}</P>
      {DAYS.map((d) => (
        <Check
          key={d}
          label={pt(`quiet.dayLong${d}` as MessageKey)}
          checked={days.includes(d)}
          onChange={(on) => setDays((list) => (on ? [...list, d] : list.filter((x) => x !== d)))}
        />
      ))}
      <Field
        label={pt('quiet.from')}
        value={start}
        onChangeText={setStart}
        placeholder="22:00"
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        error={start && !TIME.test(start) ? 'HH:MM' : null}
      />
      <Field
        label={pt('quiet.to')}
        value={end}
        onChangeText={setEnd}
        placeholder="07:00"
        keyboardType="numbers-and-punctuation"
        maxLength={5}
        error={end && !TIME.test(end) ? 'HH:MM' : null}
      />
      <P muted>{`${pt('quiet.overnight')} ${pt('quiet.timezone', { timezone: data.timezone })}`}</P>
      <View style={s.switchRow}>
        <ListSwitchRow
          title={pt('quiet.urgentBypass')}
          value={urgentBypass}
          onChange={setUrgentBypass}
        />
      </View>
      <P muted>{pt('quiet.urgentHint')}</P>
      {/* Owner decision 2026-11-21: never an SMS in quiet hours; the urgent bypass is push only. */}
      <P muted>{t('quietSmsNote')}</P>
      {error && <Banner tone="err">{error}</Banner>}
      <Button
        label={pt('quiet.add')}
        busy={busy}
        disabled={!TIME.test(start) || !TIME.test(end)}
        onPress={() => void add()}
      />
    </Card>
  );
}

const s = StyleSheet.create({
  reachable: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  reachableText: { flex: 1, minWidth: 0, gap: 2 },
  devices: { gap: space.xs },
  // The switch row sits flush with the card's text (the row has its own side padding).
  switchRow: { marginHorizontal: -space.lg },
  item: { gap: 6 },
});
