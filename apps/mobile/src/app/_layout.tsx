import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, usePathname, useRouter, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import {
  SafeAreaInsetsContext,
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { Coach } from '@/components/coach';
import { Intro, IntroCover } from '@/components/intro';
import { DEMO_BAR_HEIGHT, DemoBar } from '@/components/demo-end';
import { barTop } from '@/components/tab-bar';
import { LockScreen } from '@/components/lock-screen';
import { Loading } from '@/components/ui';
import {
  getAdChoice,
  HAS_ANALYTICS,
  peekAdChoice,
  shouldAskAdMeasurement,
  syncAdChoice,
  type AdChoice,
} from '@/lib/ad-measurement';
import { AlertsProvider } from '@/lib/alerts-store';
import { AuthProvider, useAuth } from '@/lib/auth';
import { openDemoPush, useDemo } from '@/lib/demo-mode';
import { onLangChange, t, type Lang } from '@/lib/i18n';
import { peekSignInIntent } from '@/lib/pay-first';
import { useIntroPhase, type IntroPhase } from '@/lib/intro';
import { loadLang } from '@/lib/language';
import { allowedWhileLocked, LockProvider, useLock } from '@/lib/lock';
import { pt } from '@/lib/portal-i18n';
import { getFlag, peekFlag } from '@/lib/prefs';
import { ProfileProvider, useProfile } from '@/lib/profile';
import {
  configureNotifications,
  demoPushOf,
  handleResponse,
  subscribePushOf,
  onDataMessage,
  type PushTarget,
  registerDevice,
  statusPushOf,
} from '@/lib/push';
import { statusChanged } from '@/lib/vehicle-status';
import { NO_WAY_BACK, stackOptions } from '@/theme/navigation';
import { HEADING_FONT, HEADING_FONT_BOLD, useTheme } from '@/theme/tokens';

/**
 * A deep link or Universal Link that starts the app on a pushed screen (e.g. /app/alerts/<id>) still
 * gets the tabs beneath it, so the back button and the tab bar exist.
 */
export const unstable_settings = { anchor: '(tabs)' };

/** Screens without a session: onboarding, sign-in, sign-up and the link landings. */
/** `demo`: the demo with its tour works without an account (2026-12-18). */
/** `messung`: the ad-measurement choice (iOS, 2026-12-19) is open to everyone, also without an account. */
const PUBLIC = new Set([
  'willkommen',
  'anmelden',
  'registrieren',
  'app',
  'auth',
  'demo',
  'messung',
]);
/** Where the ad-measurement question never interrupts: the screen itself and link landings. */
const NO_MEASURE_DETOUR = new Set(['messung', 'app', 'auth']);

/**
 * Where a session-less user belongs, or null to stay. Pure, so the routing rules are unit-tested:
 * no session → onboarding (first launch) or sign-in. Signed in on a public screen → for an account
 * that never had a contract the Face ID offer and then the paywall (a new sign-up), otherwise the
 * Face ID offer (when the lock is off) or Start. Since 2026-12-18 (owner decision) the sign-up asks for
 * the e-mail only: name, address and mobile number never block the app.
 */
export function gateTarget(s: {
  signedIn: boolean;
  first: string;
  onboarded: boolean;
  /** The account never had a contract; undefined while the profile is loading. */
  newAccount: boolean | undefined;
  lockEnabled: boolean | undefined;
  /** The read-only demo runs (2026-12-18): it may show every screen. */
  demo?: boolean;
  /** A fresh iOS install that was never asked about ad measurement (shouldAskAdMeasurement). */
  askMeasure?: boolean;
  /**
   * Pay first: the address to sign in with after „Konto sichern“ joined an existing account without an
   * answer (peekSignInIntent). Signed out, it wins over every other rule, so each gate run (also a stale
   * one while a navigation is still queued) has this one target.
   */
  signInIntent?: string | null;
}): Href | null {
  if (s.demo) return null;
  if (!s.signedIn) {
    // On the sign-in, or the ad-measurement choice it links to (iOS): stay.
    if (s.signInIntent)
      return s.first === 'anmelden' || s.first === 'messung'
        ? null
        : { pathname: '/anmelden', params: { email: s.signInIntent } };
    if (s.askMeasure && !NO_MEASURE_DETOUR.has(s.first)) return '/messung';
    if (PUBLIC.has(s.first)) return null;
    return s.onboarded ? '/anmelden' : '/willkommen';
  }
  if (s.lockEnabled === undefined) return null;
  if (!['anmelden', 'registrieren', 'willkommen'].includes(s.first)) return null;
  if (s.newAccount === undefined) return null;
  if (s.first === 'registrieren' || s.newAccount)
    return s.lockEnabled
      ? { pathname: '/tarif', params: { flow: 'signup' } }
      : { pathname: '/app-sperre', params: { next: 'tarif' } };
  return s.lockEnabled ? ('/' as Href) : { pathname: '/app-sperre', params: { next: 'home' } };
}

/** The app shell (exported for the demo-bar mount test). */
export function Gate() {
  const c = useTheme();
  const { signedIn, account } = useAuth();
  const demo = useDemo().active;
  const insets = useSafeAreaInsets();
  const { newAccount } = useProfile();
  const lock = useLock();
  const segments = useSegments();
  const pathname = usePathname();
  const router = useRouter();
  const [onboarded, setOnboarded] = useState<boolean | undefined>(undefined);
  // null until read; undefined = never asked (ad measurement, iOS 2026-12-19)
  const [adChoice, setAdChoiceRead] = useState<AdChoice | undefined | null>(null);

  useEffect(() => {
    void configureNotifications().catch(() => undefined);
    void getFlag('onboarded').then(setOnboarded);
    void getAdChoice().then((c) => {
      setAdChoiceRead(c);
      void syncAdChoice();
    });
  }, []);

  useEffect(() => {
    if (signedIn === undefined || onboarded === undefined || adChoice === null) return;
    // Sign-out clears the flag in this run: the next stop is the first onboarding slide.
    const isOnboarded = peekFlag('onboarded') ?? onboarded;
    const target = gateTarget({
      signedIn,
      first: segments[0] ?? '',
      onboarded: isOnboarded,
      newAccount,
      lockEnabled: lock.enabled,
      demo,
      signInIntent: peekSignInIntent(),
      // The choice made on /messung in this run is read synchronously, like the onboarded flag.
      askMeasure: shouldAskAdMeasurement({
        hasAnalytics: HAS_ANALYTICS,
        choice: peekAdChoice() ?? adChoice,
        signedIn,
        onboarded: isOnboarded,
      }),
    });
    if (target) router.replace(target);
  }, [signedIn, onboarded, adChoice, newAccount, lock.enabled, segments, router, demo]);

  // The demo's test alert (2026-12-18): its push opens the demo alert, with or without an account, also
  // when it started the app (the session id is kept on the phone for one hour).
  useEffect(() => {
    const open = (r: Notifications.NotificationResponse) => {
      const data = demoPushOf(r);
      if (data) void openDemoPush(data, router);
      return Boolean(data);
    };
    void Notifications.getLastNotificationResponseAsync().then((r) => {
      if (r && open(r)) void Notifications.clearLastNotificationResponseAsync();
    });
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    return () => sub.remove();
  }, [router]);

  // Every start refreshes the device registration (last seen, token rotation, locale), and so does
  // every return to the foreground: notifications switched on in the iOS settings count at once.
  useEffect(() => {
    if (!signedIn) return;
    void registerDevice().catch(() => false);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void registerDevice().catch(() => false);
    });
    return () => sub.remove();
  }, [signedIn]);

  // A tap on a notification, or its „Ich komme" action (also when it launched the app). The alert it
  // belongs to opens even while the app is locked (owner decision 2026-11-20).
  const { allowAlert } = lock;
  useEffect(() => {
    if (!signedIn) return;
    const open = (id: string, target: PushTarget) => {
      allowAlert(id);
      router.push({ pathname: target === 'chat' ? '/chat/[id]' : '/alerts/[id]', params: { id } });
    };
    // „Bin gleich zurück“: the pre-expiry push and its actions lead to the vehicle.
    const openVehicle = (id: string) => router.push({ pathname: '/fahrzeug/[id]', params: { id } });
    // A subscribe reminder (design 2026-12-15 §A4) opens the paywall; everything else as before.
    const respond = (r: Notifications.NotificationResponse) =>
      subscribePushOf(r.notification.request.content.data)
        ? router.push('/tarif')
        : void handleResponse(r, open, openVehicle);
    void Notifications.getLastNotificationResponseAsync().then((r) => {
      if (r && !demoPushOf(r)) {
        respond(r);
        void Notifications.clearLastNotificationResponseAsync();
      }
    });
    const sub = Notifications.addNotificationResponseReceivedListener(respond);
    // A „Bin gleich zurück“ push while the app is open (the visible pre-expiry one, or the silent
    // „ended“ one where the platform hands it over): the banner refreshes at once.
    const received = Notifications.addNotificationReceivedListener((n) => {
      const push = statusPushOf(n.request.content.data as Record<string, unknown> | null);
      if (push) statusChanged(push.vehicleId);
    });
    const offData = onDataMessage((data) => {
      const push = statusPushOf(data);
      if (push) statusChanged(push.vehicleId);
    });
    return () => {
      sub.remove();
      received.remove();
      offData();
    };
  }, [signedIn, router, allowAlert]);

  if (signedIn === undefined || onboarded === undefined || adChoice === null) return <Loading />;
  const showLock = Boolean(signedIn) && lock.locked && !allowedWhileLocked(pathname, lock.pass);
  const stack = (
    <Stack
      screenOptions={{
        ...stackOptions(c),
        headerBackTitle: t('back'),
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: t('homeTitle') }} />
      <Stack.Screen name="willkommen" options={{ headerShown: false }} />
      <Stack.Screen name="messung" options={{ title: '' }} />
      {/* The screen carries its own title; the header stays empty (P5). */}
      <Stack.Screen name="anmelden" options={{ title: '', headerBackVisible: false }} />
      <Stack.Screen name="registrieren" options={{ title: '', headerBackVisible: false }} />
      <Stack.Screen name="profil" options={{ title: pt('profile.title') }} />
      <Stack.Screen name="email-aendern" options={{ title: t('emailChangeTitle') }} />
      <Stack.Screen name="nummer-aendern" options={{ title: t('phoneChangeTitle') }} />
      <Stack.Screen name="app-sperre" options={{ title: '' }} />
      <Stack.Screen name="tarif" options={{ title: '' }} />
      {/* Pay first: no way back while the purchase waits for a verified e-mail (no arrow, no swipe). */}
      <Stack.Screen name="konto-sichern" options={NO_WAY_BACK} />
      <Stack.Screen name="erfolg" options={{ title: '' }} />
      <Stack.Screen name="abo" options={{ title: t('planRow') }} />
      <Stack.Screen name="push-erlauben" options={{ title: '', presentation: 'modal' }} />
      <Stack.Screen name="alerts/[id]" options={{ title: t('alertTitle') }} />
      <Stack.Screen name="chat/[id]" options={{ title: t('chatTitle') }} />
      <Stack.Screen name="fahrzeug/[id]" options={{ title: pt('portal.vehicles') }} />
      <Stack.Screen name="fahrzeug/drucken/[id]" options={{ title: t('printTitle') }} />
      <Stack.Screen name="fahrzeug/bestellt" options={{ title: '' }} />
      <Stack.Screen name="fahrzeug/neuer-code/[id]" options={{ title: t('newCodeTitle') }} />
      <Stack.Screen name="aktivieren" options={{ title: pt('claim.title') }} />
      <Stack.Screen name="app/aktivieren" options={{ headerShown: false }} />
      <Stack.Screen name="fahrzeug/foto/[id]" options={{ title: t('carPhotoTitle') }} />
      <Stack.Screen name="benachrichtigungen" options={{ title: pt('channels.title') }} />
      <Stack.Screen name="zustellung" options={{ title: pt('deliveryHelp.title') }} />
      <Stack.Screen name="kuendigen" options={{ title: pt('common.footer.cancelContract') }} />
      <Stack.Screen name="widerrufen" options={{ title: pt('common.footer.withdrawContract') }} />
      {/* The same name as its Konto row and the help article: „Datenschutz-Einstellungen“. */}
      <Stack.Screen name="daten" options={{ title: t('measureLink') }} />
      <Stack.Screen name="zurueck" options={{ headerShown: false }} />
      <Stack.Screen name="hilfe" options={{ title: t('help') }} />
      <Stack.Screen name="app/anmelden" options={{ headerShown: false }} />
      <Stack.Screen name="app/alerts/[id]" options={{ headerShown: false }} />
    </Stack>
  );
  return (
    <>
      {demo && Platform.OS === 'android' ? (
        // The read-only demo (2026-12-19): one fixed bar at the top, the same on every screen. Android's
        // native headers always keep the status bar free (edge-to-edge since SDK 35), so the bar lies
        // over that free space and the screens start one bar height lower.
        <View style={{ flex: 1, backgroundColor: c.bg }}>
          <View style={{ flex: 1, paddingTop: DEMO_BAR_HEIGHT }}>{stack}</View>
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0 }}>
            <DemoBar topInset={insets.top} />
          </View>
        </View>
      ) : demo ? (
        // iOS: the bar takes the status bar area; the screens below it get no top inset of their own.
        <View style={{ flex: 1, backgroundColor: c.bg }}>
          <DemoBar topInset={insets.top} />
          <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>
            {stack}
          </SafeAreaInsetsContext.Provider>
        </View>
      ) : (
        stack
      )}
      <Coach
        account={Boolean(account)}
        tabBarTop={segments[0] === '(tabs)' ? barTop(insets.bottom) : undefined}
      />
      {showLock && <LockScreen />}
    </>
  );
}

/**
 * The animated intro (redesign 2027, spec §4.5) lies above everything, the app runs and routes beneath
 * it. While the start facts are read (a few ms) and while fonts and language load, the intro's first
 * frame covers the screen (navy with the logo), or plain navy on a start without the intro, never white.
 * Once the cover showed the logo it keeps it until the app is there, also when the start settles to
 * „no intro“ before fonts and language are ready: splash logo → navy with the logo → app, never
 * logo → plain navy → app.
 */
export function IntroLayer({
  phase,
  ready,
  onDone,
}: {
  phase: IntroPhase;
  ready: boolean;
  onDone: () => void;
}) {
  // The phase only moves towards 'off' (pending → show/off, show → off): the first one says whether
  // the logo was on the cover.
  const [markShown] = useState(() => phase !== 'off');
  if (phase === 'show' && ready) return <Intro onDone={onDone} />;
  if (phase !== 'off') return <IntroCover mark />;
  return ready ? null : <IntroCover mark={markShown} />;
}

export default function RootLayout() {
  // Decided at the first render, before the gate exists: a start from a notification, a link or with the
  // app lock never shows the intro (lib/intro.ts).
  const intro = useIntroPhase();
  // Heading typeface (titles only), bundled; the app starts with the system font if loading fails.
  // German unless this phone saved English (2026-11-22); a switch re-renders every screen.
  const [language, setLanguage] = useState<Lang | null>(null);
  useEffect(() => {
    void loadLang().then(setLanguage);
    return onLangChange(setLanguage);
  }, []);
  const [fontsLoaded, fontError] = useFonts({
    [HEADING_FONT]: require('../../assets/fonts/PlusJakartaSans_800ExtraBold.ttf'),
    [HEADING_FONT_BOLD]: require('../../assets/fonts/PlusJakartaSans_700Bold.ttf'),
  });
  const ready = Boolean((fontsLoaded || fontError) && language);
  return (
    <>
      {ready ? (
        <SafeAreaProvider>
          <AuthProvider>
            <StatusBar style="light" />
            <ProfileProvider>
              <LockProvider>
                <AlertsProvider>
                  <Gate key={language} />
                </AlertsProvider>
              </LockProvider>
            </ProfileProvider>
          </AuthProvider>
        </SafeAreaProvider>
      ) : null}
      <IntroLayer phase={intro.phase} ready={ready} onDone={intro.done} />
    </>
  );
}
