import * as Notifications from 'expo-notifications';
import { Stack, useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Easing, Linking, StyleSheet, Text, View } from 'react-native';
import { api } from '@/lib/api';
import { CAR_SETUP_STEP } from '@/lib/car-setup';
import { decalChanged } from '@/lib/decal';
import { useDemo } from '@/lib/demo-mode';
import { lang, t } from '@/lib/i18n';
import { errorText, type PortalVehicle } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { type as typeScale, useTheme } from '@/theme/tokens';
import { SetupPhoto, SetupProgress } from './car-setup';
import { useReducedMotion } from './celebration';
import { LogoMark } from './icons';
import { NoCodeCard } from './no-code';
import { Banner, Button, Card, Loading, P, Screen, Title } from './ui';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- bundled photo (Metro asset id)
const stickerApply = require('../../assets/images/sticker-apply.jpg');

/** While the test window is open the vehicle is read again this often (only while the app is open). */
const POLL_MS = 4000;

/** How the owner said they would test: the camera (QR), the phone held to the chip (NFC), or the demo. */
type Way = 'qr' | 'nfc' | 'demo';

interface Waiting {
  way: Way;
  until: string;
  scanUrl: string;
  /** The vehicle's last test when the window opened: a newer one is this test's result. */
  before: string | null;
}

const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' });

/**
 * „Kleben und testen“ (frame 3.5): step 3 of the car set-up (`setup`), and the test Start's tile and the
 * vehicle open. „QR testen“ and „NFC testen“ open the same test window (`POST /v1/vehicles/:id/test-
 * window`, US-12) and only say what to do next: scan the code with the camera, or hold the phone to the
 * sticker. The app has no NFC code; the phone opens the sticker's page by itself either way, and the test
 * alert sent there marks the code as tested. The result card shows only when the API reports that new
 * test, never on a tap alone, and it is the same card for both ways (the page cannot tell them apart).
 * NFC is offered only for our chip stickers (with a serial number). The demo opens the real scanner page.
 */
export function StickerTestScreen({ vehicleId, setup }: { vehicleId: string; setup: boolean }) {
  const router = useRouter();
  const demo = useDemo().active;
  const [vehicle, setVehicle] = useState<PortalVehicle | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<Waiting | null>(null);
  const [expired, setExpired] = useState(false);
  const [passed, setPassed] = useState(false);
  // The open window, read by `load` (a newer last test ends it with the result).
  const waitingRef = useRef<Waiting | null>(null);
  // A read of the vehicle is under way: the next tick waits for it, ticks never overlap.
  const reading = useRef(false);

  const stopWaiting = useCallback(() => {
    waitingRef.current = null;
    setWaiting(null);
  }, []);

  /** `quiet`: a read while waiting; a failed one is simply tried again, without an error banner. */
  const load = useCallback(
    async (quiet = false) => {
      try {
        const v = await api<PortalVehicle>(`/v1/vehicles/${vehicleId}`);
        setVehicle(v);
        const w = waitingRef.current;
        const last = v.decal?.lastTestAt ?? null;
        // The demo's answer comes as the demo alert's push (its fixed data never changes).
        if (w && w.way !== 'demo' && last && last !== w.before) {
          stopWaiting();
          setPassed(true);
          // Start, Fahrzeuge and the vehicle page show the tested sticker at once.
          decalChanged();
        }
      } catch (err) {
        if (!quiet) setError(errorText(err));
      }
    },
    [vehicleId, stopWaiting],
  );

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  // While the window is open and this screen is in front: again when the app comes back (the phone's
  // browser had the scan page), when a push arrives (the test alert), and every few seconds while the
  // app is open; one read at a time. It stops with the result, at the window's end, when the screen
  // loses focus (again on return) and when it closes. A window that ended without a new test says so.
  useFocusEffect(
    useCallback(() => {
      if (!waiting) return;
      let live = true;
      const tick = async () => {
        if (!live || reading.current || AppState.currentState === 'background') return;
        reading.current = true;
        try {
          await load(true);
        } finally {
          reading.current = false;
        }
        const w = waitingRef.current;
        if (live && w && Date.parse(w.until) <= Date.now()) {
          stopWaiting();
          setExpired(true);
        }
      };
      const app = AppState.addEventListener('change', (state) => {
        if (state === 'active') void tick();
      });
      const push = Notifications.addNotificationReceivedListener(() => void tick());
      const timer = setInterval(() => void tick(), POLL_MS);
      return () => {
        live = false;
        app.remove();
        push.remove();
        clearInterval(timer);
      };
    }, [waiting, load, stopWaiting]),
  );

  const start = async (way: Way) => {
    setError(null);
    setExpired(false);
    try {
      const r = await api<{ until: string; scanUrl: string }>(
        `/v1/vehicles/${vehicleId}/test-window`,
        { body: {} },
      );
      const w = {
        way,
        until: r.until,
        scanUrl: r.scanUrl,
        before: vehicle?.decal?.lastTestAt ?? null,
      };
      waitingRef.current = w;
      setWaiting(w);
      // The demo has no sticker to scan: its button opens the real scanner page at once, every time
      // (design 2026-12-18; owner test 2026-12-20: a second tap seemed to do nothing).
      if (way === 'demo') void Linking.openURL(r.scanUrl);
    } catch (err) {
      setError(errorText(err));
    }
  };

  // „Fertig“ / „Später testen“: the set-up ends on Start with nothing of it left beneath (the stack may
  // start with the set-up itself after the sign-up's replaces, so the first screen is replaced too);
  // otherwise back where the test was opened.
  const finish = () => {
    if (!setup) return router.back();
    if (router.canDismiss()) router.dismissAll();
    router.replace('/');
  };

  if (!vehicle)
    return error ? (
      <Screen>
        <Banner tone="err">{error}</Banner>
      </Screen>
    ) : (
      <Loading />
    );

  const decal = vehicle.decal;
  // Our QR + NFC stickers carry a serial number; a self-printed sticker has no chip.
  const chip = Boolean(decal?.serial);
  return (
    <Screen>
      <Stack.Screen options={{ title: setup ? '' : pt('decalTest.title') }} />
      {setup && <SetupProgress step={CAR_SETUP_STEP.test} />}
      <SetupPhoto source={stickerApply} height={250} focusY={0.52} />
      <Title highlight={t('stickerTestTitleHl')}>{t('stickerTestTitle')}</Title>
      <View style={s.lines}>
        <NumberedLine n={1} text={t('stickerTestStep1')} />
        <NumberedLine
          n={2}
          text={demo ? t('coachTry3') : chip ? t('stickerTestStep2') : t('stickerTestStep2Qr')}
        />
      </View>

      {!decal ? (
        <NoCodeCard vehicle={vehicle} onCreated={() => load()} />
      ) : passed ? (
        <ResultCard />
      ) : (
        <>
          <P muted>
            {decal.lastTestAt
              ? pt('decalTest.lastTest', { date: new Date(decal.lastTestAt) })
              : pt('decalTest.never')}
          </P>
          {expired && <Banner tone="info">{t('stickerTestExpired')}</Banner>}
          {/* While the window is open its card is the only action: a second „QR testen“ only reopened the
              same window and looked dead next to „Scan-Seite auf diesem Gerät öffnen“ (owner test
              2026-12-20). The start buttons come back when the window ends. */}
          {waiting ? (
            <WaitingCard waiting={waiting} />
          ) : demo ? (
            <Button
              label={pt('decalTest.button')}
              onPress={() => void start('demo')}
              testID="sticker-test-demo"
            />
          ) : (
            <View style={s.ways}>
              <View style={s.way}>
                <Button
                  label={t('stickerTestQr')}
                  onPress={() => void start('qr')}
                  testID="sticker-test-qr"
                />
              </View>
              {chip && (
                <View style={s.way}>
                  <Button
                    label={t('stickerTestNfc')}
                    onPress={() => void start('nfc')}
                    testID="sticker-test-nfc"
                  />
                </View>
              )}
            </View>
          )}
        </>
      )}
      {error && <Banner tone="err">{error}</Banner>}
      {passed && (
        <Button label={t('orderDoneButton')} onPress={finish} testID="sticker-test-done" />
      )}
      {setup && !passed && (
        <Button
          variant="ghost"
          label={t('stickerTestLater')}
          onPress={finish}
          testID="sticker-test-later"
        />
      )}
    </Screen>
  );
}

/** One numbered instruction (canvas `.num`: a 26 pt blue disc with the number). */
function NumberedLine({ n, text }: { n: number; text: string }) {
  const c = useTheme();
  return (
    <View style={s.line}>
      <View style={[s.num, { backgroundColor: c.stepNumBg }]} accessible={false}>
        <Text maxFontSizeMultiplier={1.4} style={[s.numText, { color: c.stepNumFg }]}>
          {n}
        </Text>
      </View>
      <Text style={[typeScale.body, s.flex, { color: c.fg }]}>{text}</Text>
    </View>
  );
}

/** The open window: what to do now, until when, and the scan page on this phone (as before). */
function WaitingCard({ waiting }: { waiting: Waiting }) {
  const c = useTheme();
  return (
    <Card testID="sticker-test-wait">
      <Text accessibilityRole="header" style={[typeScale.heading, { color: c.fg }]}>
        {t('stickerTestWaiting')}
      </Text>
      {waiting.way !== 'demo' && (
        <P>{t(waiting.way === 'nfc' ? 'stickerTestNfcHint' : 'stickerTestQrHint')}</P>
      )}
      <P muted>{t('stickerTestUntil', { time: clock(waiting.until) })}</P>
      <Button
        variant="secondary"
        label={pt('decalTest.openHere')}
        onPress={() => void Linking.openURL(waiting.scanUrl)}
        testID="sticker-test-open"
      />
    </Card>
  );
}

/** „Test erfolgreich“ (canvas: a green card that slides in once, 0.8 s; none with Reduce Motion). */
function ResultCard() {
  const c = useTheme();
  const reduced = useReducedMotion();
  const y = useState(() => new Animated.Value(-22))[0];
  useEffect(() => {
    if (reduced) {
      y.setValue(0);
      return;
    }
    // A slide only, JS-driven, no fade from 0: the result's text never depends on an animation
    // finishing (a native opacity animation from 0 stayed invisible on the device, 2026-12-20).
    const anim = Animated.timing(y, {
      toValue: 0,
      duration: 800,
      easing: Easing.bezier(0.2, 0.8, 0.2, 1),
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [reduced, y]);
  return (
    <Animated.View
      testID="sticker-test-result"
      accessibilityRole="summary"
      accessibilityLiveRegion="polite"
      style={[
        s.result,
        { backgroundColor: c.okCardBg, borderColor: c.okCardBorder },
        !reduced && { transform: [{ translateY: y }] },
      ]}
    >
      <View style={[s.resultIcon, { backgroundColor: c.tileBlue }]} accessible={false}>
        <LogoMark size={26} />
      </View>
      <View style={s.flex}>
        <Text style={[typeScale.body, { color: c.fg, fontWeight: '700' }]}>
          {t('stickerTestDoneTitle')}
        </Text>
        <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
          {t('stickerTestDoneText')}
        </Text>
      </View>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  lines: { gap: 10 },
  line: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  num: {
    minWidth: 26,
    minHeight: 26,
    borderRadius: 13,
    paddingHorizontal: 4,
    marginTop: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { fontSize: 13, fontWeight: '700' },
  // Side by side on a phone; below each other at 320 pt or with large text.
  ways: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  way: { flexGrow: 1, flexBasis: 140 },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 22,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 14,
    // Canvas: a green tint on the navy (okCardBg; muted text ≥ 6:1 on it, tokens.test).
  },
  resultIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
