import { Stack, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { useReducedMotion } from '@/components/celebration';
import { Icon, LogoMark } from '@/components/icons';
import { StepProgress } from '@/components/list';
import { PhoneVerify } from '@/components/phone-setup';
import { Banner, Button, Chip, P, Screen, Title } from '@/components/ui';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { setFlag } from '@/lib/prefs';
import { useOptionalProfile } from '@/lib/profile';
import { permission, requestPermission } from '@/lib/push';
import { SIGNUP_STEP, SIGNUP_STEPS } from '@/lib/signup-steps';
import { space, useTheme } from '@/theme/tokens';

type Step = 'push' | 'sms';

/**
 * One example notification (frame 2.5): app icon, „ParkShield · jetzt“, title and optional line. An
 * illustration only; the real push stays generic (title „ParkShield“, FCM rule).
 */
function NotifPreview({
  title,
  body,
  time,
  faded,
  slideIn,
}: {
  title: string;
  body?: string;
  time: string;
  faded?: boolean;
  slideIn?: boolean;
}) {
  const reduced = useReducedMotion();
  const y = useState(() => new Animated.Value(slideIn ? -22 : 0))[0];
  const o = useState(() => new Animated.Value(slideIn ? 0 : 1))[0];
  useEffect(() => {
    if (!slideIn) return;
    if (reduced) {
      // Reduce Motion (also when it resolves after the first render): final state at once.
      y.setValue(0);
      o.setValue(1);
      return;
    }
    // One short slide-in (0.8 s), no loop.
    const anim = Animated.parallel([
      Animated.timing(y, {
        toValue: 0,
        duration: 800,
        easing: Easing.bezier(0.2, 0.8, 0.2, 1),
        useNativeDriver: true,
      }),
      Animated.timing(o, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [slideIn, reduced, y, o]);
  return (
    <Animated.View
      testID={slideIn ? 'push-preview-new' : 'push-preview-old'}
      style={[
        n.card,
        faded && { opacity: 0.72, transform: [{ scale: 0.95 }], marginTop: -4 },
        slideIn && !reduced && { opacity: o, transform: [{ translateY: y }] },
      ]}
    >
      <View style={n.appIcon}>
        <LogoMark size={24} />
      </View>
      <View style={n.text}>
        <View style={n.appRow}>
          <Text style={n.appName}>ParkShield</Text>
          <Text style={n.appName}>{time}</Text>
        </View>
        <Text style={n.title}>{title}</Text>
        {body ? <Text style={n.body}>{body}</Text> : null}
      </View>
    </Animated.View>
  );
}

/**
 * Right after the payment (owner decision 2026-12-18): how we reach the owner. First the notification
 * permission (alerts arrive by push only), then the optional SMS number for the one escalation SMS
 * after 30 minutes, with its own consent and „Ohne SMS weiter“. Then the success screen.
 */
export default function AlertsSetup() {
  const router = useRouter();
  const profile = useOptionalProfile();
  const [step, setStep] = useState<Step>('push');
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);

  const finish = () => router.replace({ pathname: '/erfolg', params: { kind: 'paid' } });
  const toSms = () => (profile?.data?.phoneVerified ? finish() : setStep('sms'));

  useEffect(() => {
    track('alerts_setup_view');
    void setFlag('pushAsked', true);
    // Already allowed (e.g. a second purchase on the same phone): straight to the SMS step.
    void permission()
      .then((p) => {
        if (p === 'granted') toSms();
      })
      .catch(() => undefined);
    // Only on the first render: the profile may load later and must not skip a step by itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const allow = async () => {
    setBusy(true);
    const p = await requestPermission().catch(() => 'undetermined' as const);
    setBusy(false);
    if (p === 'granted') {
      track('push_allowed');
      toSms();
    } else if (p === 'denied') {
      track('push_denied');
      setDenied(true);
    }
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: '', headerBackVisible: false, gestureEnabled: false }} />
      <StepProgress
        step={SIGNUP_STEP.alerts}
        total={SIGNUP_STEPS}
        label={t('signUpStep', { step: SIGNUP_STEP.alerts, total: SIGNUP_STEPS })}
      />
      {step === 'push' ? (
        <>
          {/* Illustration only: hidden from screen readers, they get the headline and the text. */}
          <View
            testID="push-preview"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={n.stack}
          >
            <NotifPreview
              slideIn
              title={t('notifPreview1Title')}
              body={t('notifPreview1Body')}
              time={t('notifPreview1Time')}
            />
            <NotifPreview faded title={t('notifPreview2Title')} time={t('notifPreview2Time')} />
          </View>
          <View style={n.copy}>
            <Title highlight={t('alertsSetupTitleHl')}>{t('alertsSetupTitle')}</Title>
            <P muted>{t('alertsSetupPushText')}</P>
          </View>
          {denied ? (
            <>
              <Banner tone="warn">{t('pushDeniedBanner')}</Banner>
              <Button label={t('alertsSetupContinue')} onPress={toSms} testID="setup-continue" />
            </>
          ) : (
            <>
              <Button
                label={t('alertsSetupAllow')}
                onPress={() => void allow()}
                busy={busy}
                testID="setup-allow-push"
              />
              <Button label={t('pushLater')} variant="ghost" onPress={toSms} />
            </>
          )}
        </>
      ) : (
        <>
          <SmsIcon />
          <View style={{ alignSelf: 'flex-start' }}>
            <Chip>{t('alertsSetupOptional')}</Chip>
          </View>
          <Title highlight={t('alertsSetupSmsTitleHl')}>{t('alertsSetupSmsTitle')}</Title>
          <P muted>{t('alertsSetupSmsLead')}</P>
          {/* Visible without scrolling: the number is optional (device test 2026-12-18). */}
          <Button
            label={t('alertsSetupSkip')}
            variant="ghost"
            onPress={() => {
              track('sms_skipped');
              finish();
            }}
            testID="setup-skip-sms"
          />
          <PhoneVerify
            consentLabel={t('phoneConsent')}
            onVerified={async () => {
              track('sms_linked');
              await profile?.reload();
              finish();
            }}
          />
        </>
      )}
    </Screen>
  );
}

/** The big icon tile of frame 2.6 (canvas `.ic.big`: 64 pt, radius 20, blue tint). */
function SmsIcon() {
  const c = useTheme();
  return (
    <View style={n.bigIcon} accessible={false}>
      <Icon name="chat" size={30} color={c.highlight} />
    </View>
  );
}

const n = StyleSheet.create({
  stack: { marginTop: space.lg, gap: 10 },
  copy: { marginTop: space.lg, gap: 14 },
  card: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    paddingVertical: 13,
    paddingHorizontal: 14,
    borderRadius: 22,
    backgroundColor: 'rgba(30,41,59,0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  appIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#0b1220',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, minWidth: 0 },
  appRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  appName: {
    fontSize: 12,
    lineHeight: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    color: '#a5b4c8',
  },
  title: { fontSize: 15, lineHeight: 20, fontWeight: '600', color: '#f8fafc' },
  body: { fontSize: 14, lineHeight: 19, color: '#cbd5e1' },
  bigIcon: {
    width: 64,
    height: 64,
    borderRadius: 20,
    marginTop: space.md,
    backgroundColor: 'rgba(96,165,250,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
