import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack, ThemeProvider, usePathname, useRouter, useSegments, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View } from 'react-native';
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
import { Loading, StatusBarStrip } from '@/components/ui';
import {
  getAdChoice,
  HAS_ANALYTICS,
  peekAdChoice,
  shouldAskAdMeasurement,
  syncAdChoice,
  type AdChoice,
} from '@/lib/ad-measurement';
import { AlertsProvider } from '@/lib/alerts-store';
import { setNotSecuredHandler } from '@/lib/api';
import { AuthProvider, useAuth } from '@/lib/auth';
import {
  clearDemoStack,
  demoActive,
  demoExitPending,
  endDemo,
  openDemoPush,
  useDemo,
} from '@/lib/demo-mode';
import { onLangChange, t, type Lang } from '@/lib/i18n';
import {
  payFirstActive,
  peekOwnedElsewhere,
  peekSignInIntent,
  retryMovePurchase,
  useSignupMode,
  type OwnedElsewhereStep,
} from '@/lib/pay-first';
import { useIntroPhase, type IntroPhase } from '@/lib/intro';
import { loadLang } from '@/lib/language';
import { allowedWhileLocked, LockProvider, useLock } from '@/lib/lock';
import { pt } from '@/lib/portal-i18n';
import { getFlag, peekFlag } from '@/lib/prefs';
import { effectiveSecure, ProfileProvider, useProfile, type SecureState } from '@/lib/profile';
import { isStoreBillingAvailable } from '@/lib/purchases';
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
import { NO_WAY_BACK, navTheme, stackOptions } from '@/theme/navigation';
import { HEADING_FONT, HEADING_FONT_BOLD, useTheme } from '@/theme/tokens';

/**
 * A deep link or Universal Link that starts the app on a pushed screen (e.g. /app/alerts/<id>) still
 * gets the tabs beneath it, so the back button and the tab bar exist.
 */
export const unstable_settings = { anchor: '(tabs)' };

/** Screens without a session: onboarding, sign-in, sign-up and the link landings. */
/** `demo`: the demo with its tour works without an account (2026-12-18). */
/** `messung`: the ad-measurement choice (iOS, 2026-12-19) is open to everyone, also without an account. */
/**
 * Not here: `tarif` is open without a session only while pay first is on (plan 2026-12-20; with the
 * switch off nothing changes) and to a provisional session without a contract (see gateTarget).
 * `konto-sichern` is never public (decision 10): only the `required` rule leads there.
 */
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
 * Where a pay-first hold on the sign-in lets the person stay: the sign-in, the ad-measurement choice it
 * links to (iOS), and the link landings (the e-mail's sign-in link opens /auth/callback or
 * /app/auth/callback; every other /app/… landing redirects on its own, and the hold applies again).
 */
const SIGN_IN_STAY = new Set(['anmelden', 'messung', 'auth', 'app']);

/**
 * Where a session-less user belongs, or null to stay. Pure, so the routing rules are unit-tested:
 * no session → onboarding (first launch) or sign-in. Signed in on a public screen → for an account
 * that never had a contract the Face ID offer and then the paywall (a new sign-up), otherwise the
 * Face ID offer (when the lock is off) or Start. Since 2026-12-18 (owner decision) the sign-up asks for
 * the e-mail only: name, address and mobile number never block the app.
 *
 * Pay first (plan 2026-12-20, spec §6.2), in this order: a purchase without a verified e-mail
 * (`secure: 'required'`) wins over everything, the demo, every link landing and notification tap
 * included, and ends on „Konto sichern“; a provisional session waits for the server's word; a
 * provisional session without a contract follows the session-less rules (the sign-in holds first).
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
  /** Pay first: the real session is provisional (no verified e-mail yet); the demo does not change it. */
  provisional?: boolean;
  /**
   * Pay first: `effectiveSecure` (the server's word, or the device flag of a provisional session);
   * undefined while the profile loads.
   */
  secure?: SecureState;
  /** Pay first: the purchase belongs to another account (peekOwnedElsewhere). */
  ownedElsewhere?: OwnedElsewhereStep | null;
  /**
   * Pay first is on in this build (the switch and store billing, payFirstActive); undefined while the
   * signup mode loads. Decides whether the paywall is open without a session.
   */
  payFirst?: boolean;
}): Href | null {
  if (s.signedIn && s.secure === 'required')
    return s.first === 'konto-sichern' ? null : '/konto-sichern';
  if (s.demo) return null;
  // A provisional session waits for the server's word: no flash through the welcome slides.
  if (s.signedIn && s.provisional && s.secure === undefined) return null;
  // No session, or a provisional one without a contract: the session-less rules.
  if (!s.signedIn || s.provisional) {
    // The sign-in holds first; on the sign-in, the choice it links to or a link landing: stay.
    if (s.signInIntent)
      return SIGN_IN_STAY.has(s.first)
        ? null
        : { pathname: '/anmelden', params: { email: s.signInIntent } };
    if (s.provisional && s.ownedElsewhere === 'banner')
      return s.first === 'konto-sichern' ? null : '/konto-sichern';
    if (s.provisional && s.ownedElsewhere === 'signIn')
      return SIGN_IN_STAY.has(s.first) ? null : '/anmelden';
    // „Konto sichern“ only through `required` (decision 10): without a contract, the paywall.
    if (s.provisional && s.first === 'konto-sichern') return '/tarif';
    if (s.askMeasure && !NO_MEASURE_DETOUR.has(s.first)) return '/messung';
    if (PUBLIC.has(s.first)) return null;
    // The paywall: pay first starts there (also while the mode loads: stay put); a provisional session
    // keeps it whatever the switch says. Switch off: as before.
    if (s.first === 'tarif' && (s.provisional || s.payFirst !== false)) return null;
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

/**
 * Where the navy strip lies behind the status bar (owner's recording 2026-12-20): the four tabs and the
 * notification step after the payment (its SMS step), whose content scrolled under the clock. Laid over
 * the navigator in window coordinates, so it never depends on where a screen's own frame starts (under
 * or below a native header). Not in the demo: its bar already fills the status bar area.
 */
export function statusStripOn(first: string, demo: boolean): boolean {
  return !demo && (first === '(tabs)' || first === 'benachrichtigung-einrichten');
}

/** The app shell (exported for the demo-bar mount test). */
export function Gate() {
  const c = useTheme();
  const { signedIn, account, provisional } = useAuth();
  const demo = useDemo().active;
  const insets = useSafeAreaInsets();
  const { newAccount, secure: serverSecure, reload: reloadProfile } = useProfile();
  const lock = useLock();
  const segments = useSegments();
  const pathname = usePathname();
  const router = useRouter();
  const [onboarded, setOnboarded] = useState<boolean | undefined>(undefined);
  // null until read; undefined = never asked (ad measurement, iOS 2026-12-19)
  const [adChoice, setAdChoiceRead] = useState<AdChoice | undefined | null>(null);
  // Pay first: a store purchase on this phone that still waits for „Konto sichern“ (read once, then
  // synchronously like the onboarded flag).
  const [mustSecureRead, setMustSecureRead] = useState<boolean | undefined>(undefined);
  // Pay first in this build: the switch (undefined while it loads) and store billing. Asked only where it
  // decides something: signed out with store billing (a full session or a Stripe-only build never asks).
  const store = isStoreBillingAvailable();
  const signupMode = useSignupMode({ enabled: store && account === false });
  const payFirst = !store ? false : signupMode && payFirstActive(signupMode, store);

  useEffect(() => {
    void configureNotifications().catch(() => undefined);
    void getFlag('onboarded').then(setOnboarded);
    void getFlag('mustSecure').then(setMustSecureRead);
    void getAdChoice().then((c) => {
      setAdChoiceRead(c);
      void syncAdChoice();
    });
  }, []);

  const factsRead =
    signedIn !== undefined &&
    onboarded !== undefined &&
    adChoice !== null &&
    mustSecureRead !== undefined;
  const secure = effectiveSecure({
    server: serverSecure,
    mustSecure: peekFlag('mustSecure') ?? mustSecureRead ?? false,
    provisional,
  });

  useEffect(() => {
    if (!factsRead) return;
    // Sign-out clears the flag in this run: the next stop is the first onboarding slide.
    const isOnboarded = peekFlag('onboarded') ?? onboarded;
    const signedInNow = Boolean(signedIn);
    // „Konto sichern“ needs the real API: the read-only demo answers every change with demo_read_only.
    // Leaving it re-runs this effect, which then routes (once).
    if (demo && signedInNow && secure === 'required') {
      // Nothing of the demo stays beneath „Konto sichern“ (owner's recording 2026-12-20).
      clearDemoStack(router);
      endDemo();
      return;
    }
    // „Demo beenden“ is on its way to the sign-up (or the paywall): no second, competing route.
    if (demoExitPending(segments[0] ?? '')) return;
    const target = gateTarget({
      signedIn: signedInNow,
      first: segments[0] ?? '',
      onboarded: isOnboarded,
      newAccount,
      lockEnabled: lock.enabled,
      demo,
      provisional,
      secure,
      signInIntent: peekSignInIntent(),
      ownedElsewhere: peekOwnedElsewhere(),
      payFirst,
      // The choice made on /messung in this run is read synchronously, like the onboarded flag.
      askMeasure: shouldAskAdMeasurement({
        hasAnalytics: HAS_ANALYTICS,
        choice: peekAdChoice() ?? adChoice,
        signedIn: signedInNow,
        onboarded: isOnboarded,
      }),
    });
    // „Konto sichern“: back to its one copy if a link or notification pushed a screen on top (a second
    // live copy would check and navigate on its own); without one, POP_TO replaces this screen.
    if (target === '/konto-sichern') router.dismissTo(target);
    else if (target) router.replace(target);
  }, [
    factsRead,
    signedIn,
    onboarded,
    adChoice,
    newAccount,
    lock.enabled,
    segments,
    router,
    demo,
    provisional,
    secure,
    payFirst,
  ]);

  // Pay first: the API refuses a provisional session outside its allowlist (403
  // `account_not_secured`): „Konto sichern“, the session stays. The server's word is read again, so a
  // purchase that arrived meanwhile keeps the person there (without one the gate goes on to the plan).
  // Already there: no second copy of the screen (several refused requests can arrive at once).
  const shown = useRef('');
  useEffect(() => {
    shown.current = segments[0] ?? '';
  }, [segments]);
  useEffect(() => {
    setNotSecuredHandler(() => {
      void reloadProfile();
      if (shown.current !== 'konto-sichern') router.dismissTo('/konto-sichern');
    });
    return () => setNotSecuredHandler(null);
  }, [router, reloadProfile]);

  // Pay first (E3): the purchase still waits to move to this account. Once per app run the store
  // re-sends it under this account's id (errors ignored; the Start banner says where it works).
  useEffect(() => {
    if (serverSecure !== 'move_purchase' || provisional !== false || demo) return;
    void retryMovePurchase(reloadProfile);
  }, [serverSecure, provisional, demo, reloadProfile]);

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
  // every return to the foreground: notifications switched on in the iOS settings count at once. Never
  // for a provisional session (pay first: the API refuses it, and a request with that token could race
  // „Konto sichern“, whose join revokes it).
  useEffect(() => {
    if (!signedIn || provisional !== false) return;
    void registerDevice().catch(() => false);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void registerDevice().catch(() => false);
    });
    return () => sub.remove();
  }, [signedIn, provisional]);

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
    // A subscribe reminder (design 2026-12-15 §A4) opens the paywall; everything else as before. A real
    // alert ends a running demo (handleResponse): its screens leave the stack before the alert opens.
    const respond = (r: Notifications.NotificationResponse) => {
      if (subscribePushOf(r.notification.request.content.data)) return router.push('/tarif');
      const inDemo = demoActive();
      void handleResponse(
        r,
        (id, target) => {
          if (inDemo) clearDemoStack(router);
          open(id, target);
        },
        openVehicle,
      );
    };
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

  if (!factsRead) return <Loading />;
  const showLock = Boolean(signedIn) && lock.locked && !allowedWhileLocked(pathname, lock.pass);
  // A provisional session before the server's word (no device flag): the gate waits, and the start
  // screen beneath must not flash. A cover until the first decision (at most SECURE_WAIT_MS); the
  // navigator stays mounted. Not over the paywall: nothing on it may flash (a purchase still leads on
  // to „Konto sichern“), and the pay tap that created the session shows its own progress there.
  const waiting =
    Boolean(signedIn) &&
    provisional === true &&
    secure === undefined &&
    !demo &&
    segments[0] !== 'tarif';
  const stack = (
    // Navy behind sliding screens, never the library's light default (white corners, 2026-12-20).
    <ThemeProvider value={navTheme(c)}>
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
    </ThemeProvider>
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
      {statusStripOn(segments[0] ?? '', demo) && <StatusBarStrip />}
      {waiting && (
        <View
          testID="gate-wait"
          accessibilityViewIsModal
          style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]}
        >
          <Loading />
        </View>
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
