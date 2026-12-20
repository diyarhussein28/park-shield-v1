import {
  checkStatusText,
  graphemeCount,
  normalizeStatusText,
  STATUS_DEFAULT_DURATION,
  STATUS_DURATIONS,
  STATUS_MAX_MINUTES,
  STATUS_PRESETS,
  STATUS_TEXT_MAX,
  type StatusDuration,
  type StatusPreset,
} from '@parkshield/shared/vehicle-status';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  Keyboard,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError } from '@/lib/api';
import { t, type Key } from '@/lib/i18n';
import { useOptionalLock } from '@/lib/lock';
import { pt, type MessageKey } from '@/lib/portal-i18n';
import {
  endStatus,
  extendStatus,
  getStatus,
  minutesLeftOf,
  mmss,
  onStatusChange,
  setStatus,
  statusChanged,
  type VehicleStatus,
} from '@/lib/vehicle-status';
import { HEADING_FONT, radius, space, touch, type as typeScale, useTheme } from '@/theme/tokens';
import { useReducedMotion } from './celebration';
import { ListRow, TILE } from './form';
import { Icon } from './icons';
import { Banner, Button, Chip, YELLOW_CHIP } from './ui';

/** The duration chips (canvas `.dur`): glass, the chosen one yellow. */
const DUR = {
  on: { border: '#facc15', bg: 'rgba(250,204,21,0.14)', fg: YELLOW_CHIP.fg },
  off: { border: 'rgba(255,255,255,0.14)', bg: 'rgba(255,255,255,0.05)' },
} as const;

type Choice = StatusPreset | 'CUSTOM';

const presetText = (key: StatusPreset) => pt(`scanner.brbPreset_${key}` as MessageKey);

function errorKey(err: unknown): Key {
  const code = err instanceof ApiError ? err.body?.error : undefined;
  if (code === 'text_contact_data') return 'brbErrContact';
  if (code === 'text_too_long') return 'brbErrLong';
  if (code === 'text_too_many_lines') return 'brbErrLines';
  if (code === 'text_empty') return 'brbErrEmpty';
  if (code === 'at_cap') return 'brbAtCap';
  if (code === 'vehicle_inactive') return 'brbVehicleInactive';
  if (code === 'subscription_inactive') return 'brbSubscriptionInactive';
  if (err instanceof ApiError && err.status === 429) return 'brbRate';
  return 'error';
}

/** The client mirror of the API's text check (the API decides). */
function textProblem(raw: string): Key | null {
  const p = checkStatusText(normalizeStatusText(raw));
  if (p === 'contact_data') return 'brbErrContact';
  if (p === 'too_long') return 'brbErrLong';
  if (p === 'too_many_lines') return 'brbErrLines';
  if (p === 'empty') return 'brbErrEmpty';
  return null;
}

/**
 * The status of one vehicle: loaded on focus, on return to the foreground, on a push or a
 * notification action, and once more when the countdown reaches zero.
 */
export function useVehicleStatus(vehicleId: string | null) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatusState] = useState<VehicleStatus | null>(null);
  const load = useCallback(async () => {
    if (!vehicleId) return;
    try {
      const r = await getStatus(vehicleId);
      setEnabled(r.enabled);
      setStatusState(r.status);
    } catch {
      // Offline: keep what is shown; the countdown still hides an expired status.
    }
  }, [vehicleId]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  useEffect(() => {
    const off = onStatusChange((id) => {
      if (!id || id === vehicleId) void load();
    });
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') void load();
    });
    return () => {
      off();
      sub.remove();
    };
  }, [load, vehicleId]);
  return { enabled, status, setStatus: setStatusState, reload: load };
}

/** Milliseconds left, ticking once a second while a status is shown. */
function useCountdown(expiresAt: string | null, onZero: () => void) {
  const [now, setNow] = useState(() => Date.now());
  const zero = useRef(onZero);
  useEffect(() => {
    zero.current = onZero;
  }, [onZero]);
  useEffect(() => {
    if (!expiresAt) return;
    const end = Date.parse(expiresAt);
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= end) {
        clearInterval(id);
        zero.current();
      }
    }, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  return expiresAt ? Date.parse(expiresAt) - now : 0;
}

/**
 * „Bin gleich zurück“ on a vehicle card (Home, vehicle screen): the button opens the sheet (two taps
 * with the defaults: button → „Aktivieren“); while a status runs, the banner with the message, a
 * live mm:ss countdown, „+5 Min“, „Beenden“ and how many people are waiting.
 */
export function BeRightBack({
  vehicleId,
  controller,
  mode = 'full',
}: {
  vehicleId: string;
  /** The status of this vehicle, when the screen already loads it (Start); else loaded here. */
  controller?: ReturnType<typeof useVehicleStatus>;
  /**
   * `banner`: only the running status; `tile`: only the start tile (Start); `row`: only the row of the
   * vehicle's action list (frame 5.2), with a `banner` of the same controller above the list.
   */
  mode?: 'full' | 'banner' | 'tile' | 'row';
}) {
  const own = useVehicleStatus(controller ? null : vehicleId);
  const { enabled, status, setStatus: put, reload } = controller ?? own;
  const [open, setOpen] = useState(false);
  // A new key per opening: the sheet starts with the defaults every time (first preset, 10 min).
  const [sheetKey, setSheetKey] = useState(0);
  const c = useTheme();
  if (!enabled) return null;
  if (mode === 'banner' && !status) return null;
  if ((mode === 'tile' || mode === 'row') && status) return null;
  const openSheet = () => {
    setSheetKey((k) => k + 1);
    setOpen(true);
  };
  const sheet = (
    <StatusSheet
      key={sheetKey}
      visible={open}
      vehicleId={vehicleId}
      onClose={() => setOpen(false)}
      onActivated={(next) => {
        put(next);
        setOpen(false);
        statusChanged(vehicleId);
      }}
    />
  );
  if (mode === 'row')
    return (
      <View>
        <ListRow
          inList
          icon="clock"
          iconTone="yellow"
          title={t('brbButton')}
          accessibilityHint={t('brbButtonHint')}
          onPress={openSheet}
          testID="brb-open"
        />
        {sheet}
      </View>
    );
  return (
    <View style={mode === 'tile' ? s.tileWrap : s.full}>
      {status && mode !== 'tile' ? (
        <ActiveBanner
          vehicleId={vehicleId}
          status={status}
          onChange={(next) => {
            put(next);
            statusChanged(vehicleId);
          }}
          onExpired={() => void reload()}
        />
      ) : mode === 'tile' ? (
        <Pressable
          testID="brb-open"
          accessibilityRole="button"
          accessibilityLabel={t('brbButton')}
          accessibilityHint={t('brbButtonHint')}
          onPress={openSheet}
          style={({ pressed }) => [
            s.tile,
            { backgroundColor: c.glass, borderColor: c.glassBorder, opacity: pressed ? 0.85 : 1 },
          ]}
        >
          <View style={[s.tileIcon, { backgroundColor: TILE.yellow.bg }]}>
            <Icon name="clock" size={20} color={TILE.yellow.fg} />
          </View>
          <Text style={[typeScale.label, { color: c.fg, fontSize: 15 }]}>{t('brbButton')}</Text>
        </Pressable>
      ) : (
        <Button
          label={t('brbButton')}
          variant="secondary"
          accessibilityHint={t('brbButtonHint')}
          onPress={openSheet}
          testID="brb-open"
        />
      )}
      {mode !== 'banner' && sheet}
    </View>
  );
}

function ActiveBanner({
  vehicleId,
  status,
  onChange,
  onExpired,
}: {
  vehicleId: string;
  status: VehicleStatus;
  onChange: (next: VehicleStatus | null) => void;
  onExpired: () => void;
}) {
  const c = useTheme();
  const [busy, setBusy] = useState<'extend' | 'end' | null>(null);
  const [error, setError] = useState<Key | null>(null);
  const left = useCountdown(status.expiresAt, onExpired);
  const minutes = minutesLeftOf(left);
  const message = status.presetKey ? presetText(status.presetKey) : (status.customText ?? '');
  // The 60-minute cap moves with the clock: „+5 Min“ comes back once the end is below now + 60 min.
  const canExtend = left < STATUS_MAX_MINUTES * 60_000 - 1000;
  if (left <= 0) return null;
  return (
    <View
      testID="brb-banner"
      style={[s.banner, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
    >
      <View style={s.bannerHead}>
        <View
          testID="brb-tile"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[s.tileIcon, { backgroundColor: TILE.yellow.bg }]}
        >
          <Icon name="clock" size={20} color={TILE.yellow.fg} />
        </View>
        <Text accessibilityRole="header" style={[typeScale.label, s.flex, { color: c.fg }]}>
          {t('brbButton')}
        </Text>
        <Chip tone="ok" dot>
          {t('brbActive')}
        </Chip>
      </View>
      <Text testID="brb-message" style={[typeScale.body, s.message, { color: c.fg }]}>
        {message}
      </Text>
      {/* The visible mm:ss ticks every second; screen readers get the minutes, politely, once a
          minute (the label changes only when the minute does). */}
      <View
        accessible
        accessibilityLabel={t('brbLeftSr', { count: minutes })}
        accessibilityLiveRegion="polite"
      >
        <Text
          testID="brb-countdown"
          style={[typeScale.heading, { color: c.fg, fontVariant: ['tabular-nums'] }]}
        >
          {t('brbEndsIn', { time: mmss(left) })}
        </Text>
      </View>
      {status.waitingCount > 0 && (
        <Text testID="brb-waiting" style={[typeScale.label, { color: YELLOW_CHIP.fg }]}>
          {t('brbWaiting', { count: status.waitingCount })}
        </Text>
      )}
      {error && <Banner tone="err">{t(error)}</Banner>}
      <View style={s.row}>
        <View style={s.flex}>
          <Button
            label={t('brbExtend')}
            variant="secondary"
            accessibilityHint={canExtend ? t('brbExtendLabel') : t('brbAtCap')}
            disabled={!canExtend}
            busy={busy === 'extend'}
            onPress={async () => {
              setBusy('extend');
              setError(null);
              try {
                onChange(await extendStatus(vehicleId));
              } catch (err) {
                setError(errorKey(err));
              } finally {
                setBusy(null);
              }
            }}
            testID="brb-extend"
          />
        </View>
        <View style={s.flex}>
          <Button
            label={t('brbEnd')}
            variant="secondary"
            accessibilityHint={t('brbEndLabel')}
            busy={busy === 'end'}
            onPress={async () => {
              setBusy('end');
              setError(null);
              try {
                await endStatus(vehicleId);
                onChange(null);
              } catch (err) {
                setError(errorKey(err));
              } finally {
                setBusy(null);
              }
            }}
            testID="brb-end"
          />
        </View>
      </View>
    </View>
  );
}

/** One radio row (preset or „Eigene Nachricht“). */
function RadioRow({
  label,
  selected,
  onPress,
  testID,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  testID?: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        s.radio,
        {
          borderColor: selected ? c.highlight : 'rgba(255,255,255,0.12)',
          backgroundColor: selected ? 'rgba(37,99,235,0.14)' : 'rgba(255,255,255,0.05)',
          opacity: pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={[s.dot, { borderColor: selected ? c.highlight : c.borderStrong }]}>
        {selected && <View style={[s.dotInner, { backgroundColor: c.highlight }]} />}
      </View>
      <Text style={[typeScale.body, s.flex, { color: c.fg }]}>{label}</Text>
    </Pressable>
  );
}

/**
 * The bottom sheet (redesign 2027, frame 4.6): the yellow clock and the title, what the person at the
 * car sees, „Wie lange?“ with the duration chips (10 min preselected, the chosen one yellow), „Ihre
 * Nachricht“ with the presets (the first preselected) or „Eigene Nachricht“ with a live 0/150 counter,
 * the hint and the same check as the API, the preview „So sehen es andere“ exactly as the scan page
 * shows it, the traffic-rules note and the yellow „Status setzen“. A modal opens its own window above
 * the app lock, so the sheet closes when the app goes to the background and never shows while the lock
 * is on (the vehicle screens are no exception to the lock).
 */
export function StatusSheet({
  visible,
  vehicleId,
  onClose,
  onActivated,
}: {
  visible: boolean;
  vehicleId: string;
  onClose: () => void;
  onActivated: (status: VehicleStatus) => void;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const [choice, setChoice] = useState<Choice>(STATUS_PRESETS[0]);
  const [text, setText] = useState('');
  const [duration, setDuration] = useState<StatusDuration>(STATUS_DEFAULT_DURATION);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Key | null>(null);
  const appLock = useOptionalLock();
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') close.current();
    });
    return () => sub.remove();
  }, [visible]);
  const lockedOut = Boolean(appLock?.locked);

  const custom = choice === 'CUSTOM';
  // The custom text field opens with the keyboard: the scroll view leaves room for it (iOS) and
  // scrolls the field into view once the keyboard is up (both platforms).
  const scroll = useRef<ScrollViewInstance>(null);
  const fieldY = useRef(0);
  useEffect(() => {
    if (!custom) return;
    const sub = Keyboard.addListener('keyboardDidShow', () =>
      scroll.current?.scrollTo({ y: Math.max(0, fieldY.current - space.lg), animated: !reduced }),
    );
    return () => sub.remove();
  }, [custom, reduced]);
  const count = graphemeCount(normalizeStatusText(text));
  const problem = custom && text.trim() ? textProblem(text) : null;
  const preview = custom ? normalizeStatusText(text) : presetText(choice);

  const activate = async () => {
    if (custom) {
      const p = textProblem(text);
      if (p) {
        setError(p);
        return;
      }
    }
    setBusy(true);
    setError(null);
    try {
      const st = await setStatus(
        vehicleId,
        custom ? { customText: normalizeStatusText(text) } : { presetKey: choice },
        duration,
      );
      onActivated(st);
    } catch (err) {
      setError(errorKey(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible && !lockedOut}
      animationType={reduced ? 'none' : 'slide'}
      transparent
      onRequestClose={onClose}
    >
      <View style={[s.scrim, { backgroundColor: c.scrim }]}>
        <Pressable
          style={s.flex}
          accessibilityRole="button"
          accessibilityLabel={t('brbClose')}
          onPress={onClose}
        />
        <View
          testID="brb-sheet"
          style={[s.sheet, { backgroundColor: c.surface, borderColor: c.sheetRim }]}
        >
          <SafeAreaView edges={['bottom']} style={s.sheetInner}>
            <View style={[s.grabber, { backgroundColor: c.grabber }]} />
            <ScrollView
              ref={scroll}
              testID="brb-scroll"
              contentContainerStyle={s.sheetBody}
              keyboardShouldPersistTaps="handled"
              automaticallyAdjustKeyboardInsets
            >
              <View style={s.sheetHead}>
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={[s.tileIcon, { backgroundColor: TILE.yellow.bg }]}
                >
                  <Icon name="clock" size={20} color={TILE.yellow.fg} />
                </View>
                <Text accessibilityRole="header" style={[s.sheetTitle, s.flex, { color: c.fg }]}>
                  {t('brbSheetTitle')}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('brbClose')}
                  hitSlop={12}
                  onPress={onClose}
                  style={s.close}
                >
                  <Icon name="close" size={24} color={c.muted} />
                </Pressable>
              </View>
              <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
                {t('brbSheetIntro')}
              </Text>

              <Text style={[s.sec, { color: c.muted }]}>{t('brbDuration')}</Text>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={t('brbDuration')}
                style={s.chips}
              >
                {STATUS_DURATIONS.map((m) => {
                  const on = duration === m;
                  return (
                    <Pressable
                      key={m}
                      testID={`brb-duration-${m}`}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={t('brbMinutesLabel', { count: m })}
                      onPress={() => setDuration(m)}
                      style={[
                        s.chip,
                        {
                          backgroundColor: on ? DUR.on.bg : DUR.off.bg,
                          borderColor: on ? DUR.on.border : DUR.off.border,
                        },
                      ]}
                    >
                      <Text style={[s.chipText, { color: on ? DUR.on.fg : c.fg }]}>
                        {t('brbMinutes', { count: m })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={[s.sec, { color: c.muted }]}>{t('brbMessage')}</Text>
              <View
                accessibilityRole="radiogroup"
                accessibilityLabel={t('brbMessage')}
                style={s.list}
              >
                {STATUS_PRESETS.map((k) => (
                  <RadioRow
                    key={k}
                    label={presetText(k)}
                    selected={choice === k}
                    onPress={() => setChoice(k)}
                    testID={`brb-preset-${k}`}
                  />
                ))}
                <RadioRow
                  label={t('brbCustom')}
                  selected={custom}
                  onPress={() => setChoice('CUSTOM')}
                  testID="brb-preset-CUSTOM"
                />
              </View>
              {custom && (
                <View
                  style={s.list}
                  onLayout={(e) => {
                    fieldY.current = e.nativeEvent.layout.y;
                  }}
                >
                  <TextInput
                    testID="brb-text"
                    value={text}
                    onChangeText={setText}
                    multiline
                    autoFocus
                    accessibilityLabel={t('brbCustom')}
                    accessibilityHint={t('brbHint')}
                    placeholder={t('brbCustomPlaceholder')}
                    placeholderTextColor={c.muted}
                    style={[
                      typeScale.body,
                      s.input,
                      {
                        color: c.fg,
                        backgroundColor: c.glass,
                        borderColor: problem ? c.danger : c.borderStrong,
                      },
                    ]}
                  />
                  <View style={s.row}>
                    <Text style={[typeScale.caption, s.flex, { color: c.muted }]}>
                      {t('brbHint')}
                    </Text>
                    <Text
                      testID="brb-counter"
                      accessibilityLiveRegion="polite"
                      style={[
                        typeScale.caption,
                        { color: count > STATUS_TEXT_MAX ? c.dangerText : c.muted },
                      ]}
                    >
                      {t('brbCounter', { count })}
                    </Text>
                  </View>
                  {problem && (
                    <Text
                      testID="brb-text-error"
                      accessibilityRole="alert"
                      style={[typeScale.label, { color: c.dangerText }]}
                    >
                      {t(problem)}
                    </Text>
                  )}
                </View>
              )}

              <View
                testID="brb-preview"
                style={[s.preview, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
              >
                <View style={s.row}>
                  <Icon name="eye" size={18} color={c.highlight} />
                  <Text style={[typeScale.label, s.flex, { color: c.fg }]}>{t('brbPreview')}</Text>
                </View>
                <Text style={[typeScale.caption, { color: c.muted }]}>
                  {pt('scanner.brbTitle')}
                </Text>
                <Text style={[typeScale.heading, { color: c.fg }]}>
                  {preview || t('brbCustomPlaceholder')}
                </Text>
                <Text style={[typeScale.label, { color: c.muted }]}>
                  {pt('scanner.brbBack', { minutes: duration })}
                </Text>
                <View style={[s.fakeButton, { backgroundColor: c.action }]}>
                  <Text style={[typeScale.label, { color: c.actionFg }]}>
                    {pt('scanner.brbWait')}
                  </Text>
                </View>
              </View>

              <Banner tone="warn">{t('brbNote')}</Banner>
              {error && <Banner tone="err">{t(error)}</Banner>}
              <Button
                label={t('brbActivate')}
                variant="accent"
                size="lg"
                busy={busy}
                disabled={Boolean(problem)}
                onPress={() => void activate()}
                testID="brb-activate"
              />
            </ScrollView>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  full: { alignSelf: 'stretch', gap: space.sm },
  tileWrap: { flex: 1 },
  tile: {
    flex: 1,
    minHeight: 96,
    gap: 10,
    padding: 14,
    borderRadius: 22,
    borderWidth: 1,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  banner: { borderWidth: 1, borderRadius: 22, padding: space.lg, gap: space.sm },
  bannerHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  message: { fontWeight: '700', fontSize: 19, lineHeight: 26 },
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
  },
  sheetInner: { flexShrink: 1 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: space.md },
  sheetBody: {
    paddingHorizontal: 22,
    paddingTop: space.lg,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  sheetTitle: { fontFamily: HEADING_FONT, fontSize: 26, lineHeight: 31 },
  close: {
    minWidth: touch.min,
    minHeight: touch.min,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /** Section label (canvas `.sec`): small caps. */
  sec: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginTop: space.sm,
    marginHorizontal: space.xs,
  },
  list: { gap: space.sm },
  radio: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: touch.min,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    borderWidth: 1.5,
    borderRadius: 20,
  },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotInner: { width: 12, height: 12, borderRadius: 6 },
  input: {
    minHeight: 96,
    borderWidth: 1.5,
    borderRadius: 16,
    paddingHorizontal: space.lg,
    paddingVertical: 14,
    textAlignVertical: 'top',
  },
  // Five chips share one row on a phone and wrap at large text sizes or narrow screens.
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  chip: {
    flexGrow: 1,
    minWidth: 60,
    minHeight: touch.min,
    paddingHorizontal: space.sm,
    borderWidth: 1.5,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 14, lineHeight: 18, fontWeight: '600', textAlign: 'center' },
  preview: { borderWidth: 1, borderRadius: 22, padding: space.lg, gap: space.xs },
  fakeButton: {
    marginTop: space.sm,
    minHeight: 44,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
