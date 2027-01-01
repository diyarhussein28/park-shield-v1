import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GlassList, ListRow, ListSwitchRow } from '@/components/form';
import { Icon, LogoMark } from '@/components/icons';
import { Banner, Card, Chip, scrollEndPadding } from '@/components/ui';
import { HAS_ANALYTICS } from '@/lib/ad-measurement';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { isLifetimePlan } from '@/lib/billing';
import { biometricInfo, biometricName, type BiometricKind } from '@/lib/biometrics';
import { useDemo } from '@/lib/demo-mode';
import { APP_VERSION } from '@/lib/config';
import { lang, t } from '@/lib/i18n';
import { LANG_NAMES, switchLanguage } from '@/lib/language';
import { useLock } from '@/lib/lock';
import type { PortalMe, SubscriptionSummary } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { useProfile } from '@/lib/profile';
import { reminderChoice, setRemindersEnabled } from '@/lib/subscribe-reminders';
import { HEADING_FONT, space, touch, type as typeScale, useTheme } from '@/theme/tokens';

/** „19.12.2027“ (de) / „19/12/2027“ (en): the date on the plan chip (frame 6.1). */
const shortDate = (iso: string) =>
  new Intl.DateTimeFormat(lang() === 'en' ? 'en-GB' : 'de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(new Date(iso));

/**
 * The chip under the name, in plan wording only and never „Geschützt“ (whether the car is reachable
 * depends on its set-up, which Start shows): no plan › payment open › Lifetime › a plan that ends
 * (cancelled, not renewing in the store, a free access) „Aktiv bis …“ › a renewing plan „Aktiv ·
 * verlängert sich am …“. A paused Google Play plan is no live plan, so it says „Nicht geschützt“.
 */
function planChip(
  sub: SubscriptionSummary | null | undefined,
): { tone: 'ok' | 'warn'; text: string } | null {
  if (sub === undefined) return null;
  if (sub === null) return { tone: 'warn', text: t('homeNoPlanChip') };
  if (sub.status === 'past_due') return { tone: 'warn', text: pt('account.statusPastDue') };
  if (sub.lifetime || sub.interval === 'lifetime')
    return { tone: 'ok', text: `${pt('account.statusActive')} · ${t('planTermLifetime')}` };
  if (!sub.currentPeriodEnd) return { tone: 'ok', text: pt('account.statusActive') };
  const ends =
    sub.cancelAtPeriodEnd ||
    sub.unifiedStatus === 'CANCEL_SCHEDULED' ||
    sub.willRenew === false ||
    sub.provider === 'complimentary';
  if (sub.trialEndsAt && !ends)
    return { tone: 'ok', text: t('trialUntil', { date: shortDate(sub.trialEndsAt) }) };
  return {
    tone: 'ok',
    text: t(ends ? 'accountActiveUntil' : 'accountRenewsOn', {
      date: shortDate(sub.currentPeriodEnd),
    }),
  };
}

/**
 * Konto (redesign 2027, frame 6.1): the large title, who is signed in with the plan chip, then
 * four glass groups — Tarif (plan and invoices, the subscribe reminders while there was never a plan),
 * Einstellungen (notifications, the app lock, the language), Ihre Daten („Ihre Angaben“ with e-mail and
 * number, „Datenschutz-Einstellungen“) and Hilfe (help and contact, „Warnung nicht erhalten?“) — and
 * „Abmelden“ in red at the end. „Konto → Ihre Daten“ is the way the approved ad-measurement text names.
 */
export default function Account() {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { signOut } = useAuth();
  // In the read-only demo „Abmelden“ stays visible but cannot be pressed (owner request 2026-12-20).
  const demo = useDemo().active;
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
  const email = profile?.email ?? me?.email;
  const name = p ? `${p.firstName} ${p.lastName}` : (email ?? '');
  // Sign-up is e-mail only: without a name the avatar shows a person, never a lone dot (screen test D6).
  const initials = p ? `${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`.trim().toUpperCase() : '';
  const method = biometricName(kind);
  const chip = planChip(sub);
  const planDetail = sub
    ? sub.provider === 'complimentary'
      ? `${t('planName')} · ${t('complimentaryBadge')}`
      : `${t('planName')} · ${sub.status === 'active' ? pt('account.statusActive') : pt('account.statusPastDue')}`
    : sub === null
      ? t('planNone')
      : undefined;

  return (
    // The scroll view runs to the bottom edge; the inset is in its content (screen test D2).
    <SafeAreaView style={[s.flex, { backgroundColor: c.bg }]} edges={['top', 'left', 'right']}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          s.body,
          { paddingBottom: scrollEndPadding(insets.bottom, { tabBar: true }) },
        ]}
      >
        <Text accessibilityRole="header" style={[s.title, { color: c.fg }]}>
          {t('tabAccount')}
        </Text>

        <Card testID="account-card" style={s.card}>
          <View
            style={s.who}
            accessible
            accessibilityLabel={[name, p ? email : null, me?.customerNo, chip?.text]
              .filter(Boolean)
              .join(', ')}
          >
            <View testID="account-avatar" style={[s.avatar, { backgroundColor: c.action }]}>
              {initials ? (
                <Text style={[s.initials, { color: c.actionFg }]} maxFontSizeMultiplier={1.4}>
                  {initials}
                </Text>
              ) : (
                <Icon name="user" size={28} color={c.actionFg} />
              )}
            </View>
            <View style={s.whoText}>
              <Text style={[s.name, { color: c.fg }]}>{name}</Text>
              {/* A long address wraps here; it never pushes the name or the chip out. */}
              {p && email ? (
                <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
                  {email}
                </Text>
              ) : null}
              {me?.customerNo ? (
                <Text style={[typeScale.caption, { color: c.muted }]}>
                  {t('accountCustomerNo')} {me.customerNo}
                </Text>
              ) : null}
              {chip ? (
                <View style={s.chip}>
                  <Chip tone={chip.tone} dot={chip.tone === 'ok'} testID="account-chip">
                    {chip.text}
                  </Chip>
                </View>
              ) : null}
            </View>
          </View>
        </Card>

        <GlassList title={t('groupPlan')} testID="group-plan">
          <ListRow
            inList
            icon="card"
            iconTone="yellow"
            // Lifetime is paid once, no „Abo“ (owner's recording 2026-12-20).
            title={t(isLifetimePlan(sub) ? 'planRowLifetime' : 'planRow')}
            text={planDetail}
            onPress={() => router.push('/abo')}
            testID="row-plan"
          />
          {noPlanYet && (
            <ListSwitchRow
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
        </GlassList>

        <GlassList title={t('groupSettings')} testID="group-settings">
          <ListRow
            inList
            icon="bell"
            title={pt('portal.notifications')}
            text={
              pushReady === null
                ? undefined
                : `${pushReady ? t('notifPushOn') : t('notifPushOff')} · ${
                    profile?.phone ? t('notifPhone') : t('notifNoPhone')
                  }`
            }
            onPress={() => router.push('/benachrichtigungen')}
            testID="row-notifications"
          />
          <ListSwitchRow
            icon={kind === 'fingerprint' || kind === 'touchId' ? 'fingerprint' : 'faceId'}
            title={t('lockSetting', { method })}
            text={t('lockSettingHint', {
              minutes: Math.max(1, Math.round(lock.lockAfterSeconds / 60)),
            })}
            value={Boolean(lock.enabled)}
            onChange={(on) => {
              setLockError(false);
              void lock.setEnabled(on).then((ok) => setLockError(!ok));
            }}
            testID="lock-switch"
          />
          <ListRow
            inList
            icon="globe"
            title={t('accountMailLang')}
            value={LANG_NAMES[lang()]}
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
        </GlassList>
        {lockError && <Banner tone="warn">{t('lockFailed')}</Banner>}

        <GlassList title={t('groupData')} testID="group-data">
          <ListRow
            inList
            icon="user"
            title={pt('profile.title')}
            text={t('profileRowText')}
            onPress={() => router.push({ pathname: '/profil', params: { flow: 'edit' } })}
            testID="row-profile"
          />
          <ListRow
            inList
            leading={
              <View style={[s.logoTile, { backgroundColor: c.tileBlue }]}>
                <LogoMark size={24} />
              </View>
            }
            title={t('measureLink')}
            text={HAS_ANALYTICS ? t('dataRowText') : t('dataRowTextNoMeasure')}
            onPress={() => router.push('/daten')}
            testID="row-data"
          />
        </GlassList>

        <GlassList title={t('groupHelp')} testID="group-help">
          <ListRow
            inList
            icon="help"
            title={t('helpRow')}
            text={t('helpRowText')}
            onPress={() => router.push('/hilfe')}
            testID="row-help"
          />
          <ListRow
            inList
            icon="alert"
            title={pt('deliveryHelp.link')}
            onPress={() => router.push('/zustellung')}
            testID="row-delivery"
          />
        </GlassList>

        <Pressable
          testID="sign-out"
          accessibilityRole="button"
          accessibilityLabel={t('signOut')}
          accessibilityState={{ disabled: demo }}
          disabled={demo}
          onPress={() =>
            void signOut().then(() => {
              // Back to the first onboarding slide, with nothing of the app left to go back to.
              if (router.canDismiss()) router.dismissAll();
              router.replace('/willkommen');
            })
          }
          style={({ pressed }) => [s.signOut, { opacity: demo ? 0.4 : pressed ? 0.7 : 1 }]}
        >
          <Text style={[typeScale.body, s.signOutText, { color: c.tileRedFg }]}>
            {t('signOut')}
          </Text>
        </Pressable>
        <Text style={[typeScale.caption, { color: c.muted, textAlign: 'center' }]}>
          {t('appVersion', { version: APP_VERSION })}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  body: { padding: space.lg, gap: 22 },
  title: { fontFamily: HEADING_FONT, fontSize: 34, lineHeight: 41, paddingTop: space.sm },
  card: { padding: space.lg },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: { fontFamily: HEADING_FONT, fontSize: 20, lineHeight: 26 },
  whoText: { flex: 1, minWidth: 0, gap: 2 },
  name: { fontSize: 17, lineHeight: 23, fontWeight: '700' },
  chip: { marginTop: 6 },
  logoTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOut: { minHeight: touch.min, alignItems: 'center', justifyContent: 'center' },
  signOutText: { fontWeight: '600', textAlign: 'center' },
});
