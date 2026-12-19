import { TAB_BAR_SPACE } from '@/components/tab-bar';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Group, Row, SwitchRow } from '@/components/list';
import { Banner } from '@/components/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { biometricInfo, biometricName, type BiometricKind } from '@/lib/biometrics';
import { APP_VERSION } from '@/lib/config';
import { lang, t } from '@/lib/i18n';
import { LANG_NAMES, switchLanguage } from '@/lib/language';
import { useLock } from '@/lib/lock';
import type { PortalMe, SubscriptionSummary } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { useProfile } from '@/lib/profile';
import { reminderChoice, setRemindersEnabled } from '@/lib/subscribe-reminders';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';

/**
 * Konto (§5.1, P12): who is signed in, then one grouped iOS-style list with everything that used to be
 * under „Mehr“ (notifications, „Warnung nicht erhalten?“, data, help), the app lock switch, and
 * „Abmelden“ as a plain red row at the very end. Trusted contacts were removed on 2026-11-21.
 */
export default function Account() {
  const c = useTheme();
  const router = useRouter();
  const { signOut } = useAuth();
  const { data: profile, newAccount } = useProfile();
  const lock = useLock();
  const [me, setMe] = useState<PortalMe | null>(null);
  const [sub, setSub] = useState<SubscriptionSummary | null | undefined>(undefined);
  const [pushReady, setPushReady] = useState<boolean | null>(null);
  const [kind, setKind] = useState<BiometricKind>('deviceCode');
  const [lockError, setLockError] = useState(false);
  // Subscribe reminders (design 2026-12-15 §A4): only for an account that never had a plan.
  const [reminders, setReminders] = useState(false);
  useEffect(() => {
    void reminderChoice().then((c) => setReminders(c === 'on'));
  }, []);
  const noPlanYet = Boolean(newAccount) && sub === null;

  useEffect(() => {
    void biometricInfo().then((i) => setKind(i.kind));
  }, []);

  useFocusEffect(
    useCallback(() => {
      void api<PortalMe>('/v1/me')
        .then(setMe)
        .catch(() => undefined);
      void api<{ subscription: SubscriptionSummary | null }>('/v1/billing/subscription')
        .then((r) => setSub(r.subscription))
        .catch(() => undefined);
      void api<{ app: { devices: unknown[] } }>('/v1/channels')
        .then((r) => setPushReady(r.app.devices.length > 0))
        .catch(() => setPushReady(null));
    }, []),
  );

  const p = profile?.profile;
  const name = p ? `${p.firstName} ${p.lastName}` : (me?.email ?? '');
  const initials = p ? `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.toUpperCase() : '·';
  const method = biometricName(kind);
  const planDetail = sub
    ? sub.provider === 'complimentary'
      ? `${t('planName')} · ${t('complimentaryBadge')}`
      : `${t('planName')} · ${sub.status === 'active' ? pt('account.statusActive') : pt('account.statusPastDue')}`
    : sub === null
      ? t('planNone')
      : undefined;

  return (
    <SafeAreaView style={[s.flex, { backgroundColor: c.bg }]} edges={['left', 'right', 'bottom']}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={s.body}>
        <View
          style={s.who}
          accessible
          accessibilityLabel={[name, me?.email, me?.customerNo].filter(Boolean).join(', ')}
        >
          <View style={[s.avatar, { backgroundColor: c.accent }]}>
            <Text style={[typeScale.heading, { color: c.accentFg }]}>{initials}</Text>
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[typeScale.heading, { color: c.fg }]} numberOfLines={2}>
              {name}
            </Text>
            {p && me && (
              <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
                {me.email}
              </Text>
            )}
            {me?.customerNo && (
              <Text style={[typeScale.caption, { color: c.muted }]}>
                {t('accountCustomerNo')} {me.customerNo}
              </Text>
            )}
          </View>
        </View>

        <Group title={t('groupPlan')}>
          <Row
            icon="card"
            iconTone="accent"
            title={t('planRow')}
            detail={planDetail}
            onPress={() => router.push('/abo')}
            testID="row-plan"
          />
          {noPlanYet && (
            <SwitchRow
              icon="bell"
              title={t('reminderSwitch')}
              value={reminders}
              onChange={(on) => {
                setReminders(on);
                void setRemindersEnabled(on);
              }}
              testID="reminder-switch"
            />
          )}
        </Group>

        <Group title={t('groupContact')}>
          <Row
            icon="mail"
            title={t('contactEmailRow')}
            subtitle={profile?.email ?? me?.email}
            detail={t('change')}
            onPress={() => router.push('/email-aendern')}
            testID="row-email"
          />
          <Row
            icon="phone"
            title={t('contactPhoneRow')}
            subtitle={profile?.phone ?? t('contactPhoneNone')}
            detail={t('change')}
            onPress={() => router.push('/nummer-aendern')}
            testID="row-phone"
          />
        </Group>

        <Group title={t('groupSettings')}>
          <Row
            icon="bell"
            title={pt('portal.notifications')}
            subtitle={
              pushReady === null
                ? undefined
                : `${pushReady ? t('notifPushOn') : t('notifPushOff')} · ${
                    profile?.phone ? t('notifPhone') : t('notifNoPhone')
                  }`
            }
            onPress={() => router.push('/benachrichtigungen')}
            testID="row-notifications"
          />
          <Row
            icon="user"
            title={pt('profile.title')}
            subtitle={p ? `${p.street}, ${p.postalCode} ${p.city}` : undefined}
            onPress={() => router.push({ pathname: '/profil', params: { flow: 'edit' } })}
            testID="row-profile"
          />
          <Row
            icon="globe"
            title={t('accountMailLang')}
            detail={LANG_NAMES[lang()]}
            onPress={() =>
              Alert.alert(t('accountMailLang'), t('accountMailLangHint'), [
                ...(['de', 'en'] as const).map((l) => ({
                  text: LANG_NAMES[l],
                  onPress: () => void switchLanguage(l),
                })),
                { text: t('lockCancel'), style: 'cancel' as const },
              ])
            }
            testID="row-language"
          />
        </Group>

        <Group
          title={t('groupSecurity')}
          footer={t('lockSettingHint', {
            minutes: Math.max(1, Math.round(lock.lockAfterSeconds / 60)),
          })}
        >
          <SwitchRow
            icon={kind === 'fingerprint' || kind === 'touchId' ? 'fingerprint' : 'faceId'}
            title={t('lockSetting', { method })}
            value={Boolean(lock.enabled)}
            onChange={(on) => {
              setLockError(false);
              void lock.setEnabled(on).then((ok) => setLockError(!ok));
            }}
            testID="lock-switch"
          />
        </Group>
        {lockError && <Banner tone="warn">{t('lockFailed')}</Banner>}

        <Group title={t('groupHelp')}>
          <Row
            icon="alert"
            title={pt('deliveryHelp.link')}
            onPress={() => router.push('/zustellung')}
            testID="row-delivery"
          />
          <Row
            icon="database"
            title={pt('portal.data')}
            onPress={() => router.push('/daten')}
            testID="row-data"
          />
          <Row
            icon="help"
            title={t('help')}
            onPress={() => router.push('/hilfe')}
            testID="row-help"
          />
        </Group>

        <Group>
          <Row
            destructive
            title={t('signOut')}
            onPress={() =>
              void signOut().then(() => {
                // Back to the first onboarding slide, with nothing of the app left to go back to.
                if (router.canDismiss()) router.dismissAll();
                router.replace('/willkommen');
              })
            }
            testID="sign-out"
          />
        </Group>
        <Text style={[typeScale.caption, { color: c.muted, textAlign: 'center' }]}>
          {t('appVersion', { version: APP_VERSION })}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: space.lg, gap: space.xl, paddingBottom: TAB_BAR_SPACE },
  who: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
