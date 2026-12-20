import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { dark, type, useTheme } from '@/theme/tokens';
import { emailInput } from '@/lib/text';
import { Icon, type IconName } from './icons';
import { Chip } from './ui';

/** Inputs whose content is always Latin left-to-right, whatever the keyboard language (P16). */
const LTR_KEYBOARDS = new Set([
  'email-address',
  'number-pad',
  'phone-pad',
  'numeric',
  'decimal-pad',
]);
const LTR_AUTOCOMPLETE = new Set(['email', 'tel', 'postal-code', 'one-time-code', 'sms-otp']);
export const isLtrInput = (p: Pick<TextInputProps, 'keyboardType' | 'autoComplete'>) =>
  LTR_KEYBOARDS.has(String(p.keyboardType)) || LTR_AUTOCOMPLETE.has(String(p.autoComplete));

/**
 * Label above the input, optional hint below, error in red (the website's Field). E-mail, codes,
 * phone numbers, postcodes and plates (`ltr`) are always left-to-right and left-aligned.
 */
export function Field({
  label,
  hint,
  error,
  optional,
  ltr,
  ...input
}: TextInputProps & {
  label: string;
  hint?: string;
  error?: string | null;
  optional?: string;
  ltr?: boolean;
}) {
  const c = useTheme();
  const leftToRight = ltr ?? isLtrInput(input);
  // E-mail fields drop every space while typing (emailInput): a keyboard suggestion added one.
  const { onChangeText } = input;
  const changeText =
    input.keyboardType === 'email-address' && onChangeText
      ? (v: string) => onChangeText(emailInput(v))
      : onChangeText;
  return (
    <View style={s.field}>
      <Text style={[s.label, { color: c.fg }]}>
        {label}
        {optional ? <Text style={{ color: c.muted, fontWeight: '400' }}> ({optional})</Text> : null}
      </Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={hint}
        placeholderTextColor={c.muted}
        style={[
          s.input,
          { color: c.fg, borderColor: error ? c.urgent : c.borderStrong, backgroundColor: c.bg },
          input.multiline && s.multiline,
          leftToRight && s.ltr,
        ]}
        {...input}
        onChangeText={changeText}
      />
      {hint ? <Text style={[s.hint, { color: c.muted }]}>{hint}</Text> : null}
      {error ? (
        <Text accessibilityRole="alert" style={[s.hint, { color: c.urgent, fontWeight: '700' }]}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A single choice (the website's radio groups and selects), large touch targets. */
export function Choice<T extends string | number>({
  legend,
  options,
  value,
  onChange,
  label,
  hint,
  disabled = false,
}: {
  legend?: string;
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
  label: (v: T) => string;
  hint?: (v: T) => string | undefined;
  disabled?: boolean;
}) {
  const c = useTheme();
  return (
    <View style={s.field} accessibilityRole="radiogroup" accessibilityLabel={legend}>
      {legend ? <Text style={[s.label, { color: c.fg }]}>{legend}</Text> : null}
      {options.map((o) => {
        const on = o === value;
        const h = hint?.(o);
        return (
          <Pressable
            key={String(o)}
            accessibilityRole="radio"
            accessibilityLabel={label(o)}
            accessibilityState={{ checked: on, disabled }}
            disabled={disabled}
            onPress={() => onChange(o)}
            style={[
              s.option,
              disabled && { opacity: 0.6 },
              {
                borderColor: on ? c.primary : c.borderStrong,
                backgroundColor: on ? c.infoBg : c.bg,
              },
            ]}
          >
            <View style={[s.radio, { borderColor: on ? c.primary : c.muted }]}>
              {on && <View style={[s.radioDot, { backgroundColor: c.primary }]} />}
            </View>
            <View style={s.optionText}>
              <Text style={{ color: on ? c.infoFg : c.fg, fontSize: 17, fontWeight: '600' }}>
                {label(o)}
              </Text>
              {h ? <Text style={{ color: on ? c.infoFg : c.muted, fontSize: 15 }}>{h}</Text> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * A checkbox with its text (consent, quiet-hour days, „Ich habe … geprüft“). `text` shows something
 * other than `label` next to the box (the paywall's consent: its first sentence and „Mehr lesen“); the
 * accessibility label is always the whole `label`.
 */
export function Check({
  label,
  text,
  checked,
  onChange,
  disabled = false,
  testID,
}: {
  label: string;
  text?: ReactNode;
  checked: boolean;
  onChange: (v: boolean) => void;
  /** While a payment loads: the agreement cannot change under the running checkout. */
  disabled?: boolean;
  testID?: string;
}) {
  const c = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
      disabled={disabled}
      onPress={() => onChange(!checked)}
      style={[s.check, disabled && { opacity: 0.6 }]}
      testID={testID}
    >
      <View
        style={[
          s.box,
          {
            borderColor: checked ? c.primary : c.muted,
            backgroundColor: checked ? c.primary : c.bg,
          },
        ]}
      >
        {checked && <Text style={{ color: c.primaryFg, fontWeight: '900' }}>✓</Text>}
      </View>
      <Text style={[s.checkText, { color: c.fg }]}>{text ?? label}</Text>
    </Pressable>
  );
}

export type RowTone = 'blue' | 'yellow' | 'green' | 'red';

/** Icon tile colours (canvas `.ic`, `.ic.y`, `.ic.g`, `.ic.r`), from the app-only tokens. */
export const TILE: Record<RowTone, { bg: string; fg: string }> = {
  blue: { bg: dark.tileBlue, fg: dark.tileBlueFg },
  yellow: { bg: dark.tileYellow, fg: dark.tileYellowFg },
  green: { bg: dark.tileGreen, fg: dark.tileGreenFg },
  red: { bg: dark.tileRed, fg: dark.tileRedFg },
};

/** The canvas' 40 pt icon tile (`.ic`) on its own (rows, cards, sheets). */
export function IconTile({
  icon,
  tone = 'blue',
  size = 40,
}: {
  icon: IconName;
  tone?: RowTone;
  /** 40 (rows) or 64 (`.ic.big`, a sheet's head). */
  size?: 40 | 64;
}) {
  return (
    <View
      testID="row-icon-tile"
      accessible={false}
      style={[
        s.rowIcon,
        { backgroundColor: TILE[tone].bg },
        size === 64 && { width: 64, height: 64, borderRadius: 20 },
      ]}
    >
      <Icon name={icon} size={size === 64 ? 30 : 20} color={TILE[tone].fg} />
    </View>
  );
}

/**
 * The canvas' small uppercase section label above a list or card (`.sec`): a header for screen readers.
 * The text stays as written (the uppercase is only drawn), so VoiceOver reads the word, not letters.
 */
export function SectionLabel({ children }: { children: string }) {
  const c = useTheme();
  return (
    <Text accessibilityRole="header" style={[s.sec, { color: c.muted }]}>
      {children}
    </Text>
  );
}

/**
 * Rows in one glass list (canvas `.list`): one rounded glass group, a hairline between rows. Its rows
 * are `ListRow inList` (or any row of the same height). `title`: the section label above it (`.sec`);
 * `footer`: a quiet note below it.
 */
export function GlassList({
  children,
  title,
  footer,
  testID,
}: {
  children: ReactNode;
  title?: string;
  footer?: string;
  testID?: string;
}) {
  const c = useTheme();
  const rows = Children.toArray(children).filter(isValidElement);
  const list = (
    <View
      testID={title || footer ? undefined : testID}
      style={[s.list, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
    >
      {rows.map((row, i) => (
        <Fragment key={row.key ?? i}>
          {i > 0 && <View style={[s.separator, { backgroundColor: c.separator }]} />}
          {row}
        </Fragment>
      ))}
    </View>
  );
  if (!title && !footer) return list;
  return (
    <View testID={testID} style={s.group}>
      {title ? <SectionLabel>{title}</SectionLabel> : null}
      {list}
      {footer ? (
        <Text style={[type.caption, s.groupFooter, { color: c.muted }]}>{footer}</Text>
      ) : null}
    </View>
  );
}

/**
 * A row that opens another screen (the portal's navigation and quick links). `inList`: a row of a
 * `GlassList` (the list draws the glass). `disabled`: shown, not pressable, no chevron (the demo's
 * „In der Demo nicht möglich“ rows, frame 7.2). Without `onPress` it is a plain information row (a
 * setting that is always on, an invoice without a file): readable at full strength, no chevron. `leading`
 * replaces the icon tile (the logo in its tile); `busy` shows a spinner while its download runs.
 */
export function ListRow({
  icon,
  iconTone = 'blue',
  leading,
  title,
  text,
  value,
  onPress,
  badge,
  inList,
  disabled,
  busy,
  accessibilityLabel,
  accessibilityHint,
  testID,
}: {
  icon?: IconName;
  iconTone?: RowTone;
  leading?: ReactNode;
  title: string;
  text?: string;
  /** Current setting shown before the chevron („Deutsch“). */
  value?: string;
  onPress?: () => void;
  badge?: ReactNode;
  inList?: boolean;
  disabled?: boolean;
  busy?: boolean;
  /** Instead of „title, text, value“ (a label the screen reader and the tests already know). */
  accessibilityLabel?: string;
  accessibilityHint?: string;
  testID?: string;
}) {
  const c = useTheme();
  const tone = TILE[iconTone];
  const label = accessibilityLabel ?? [title, text, value].filter(Boolean).join(', ');
  const body = (
    <>
      {leading ?? (icon && <IconTile icon={icon} tone={iconTone} />)}
      <View style={s.optionText}>
        <Text
          style={[
            type.body,
            { color: iconTone === 'red' ? tone.fg : c.fg, fontWeight: '600', fontSize: 16 },
          ]}
        >
          {title}
        </Text>
        {text ? (
          <Text style={[type.label, { color: c.muted, fontWeight: '400' }]}>{text}</Text>
        ) : null}
      </View>
      {value ? (
        <Text style={[type.label, s.value, { color: c.muted, fontWeight: '400' }]}>{value}</Text>
      ) : null}
      {badge}
    </>
  );
  const frame = [
    s.row,
    inList ? s.inList : { backgroundColor: c.glass, borderColor: c.glassBorder },
  ];
  if (!onPress) {
    return (
      <View testID={testID} accessible accessibilityLabel={label} style={frame}>
        {body}
      </View>
    );
  }
  const off = Boolean(disabled || busy);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={
        busy ? { disabled: true, busy: true } : disabled ? { disabled: true } : undefined
      }
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [...frame, { opacity: disabled ? 0.55 : pressed ? 0.85 : 1 }]}
    >
      {body}
      {busy ? (
        <ActivityIndicator color={c.muted} />
      ) : (
        !disabled && (
          <View testID="row-chevron">
            <Icon name="chevronRight" size={18} color={c.muted} />
          </View>
        )
      )}
    </Pressable>
  );
}

/**
 * A row with an on/off switch (canvas `.row` + `.switch`), for a `GlassList`: the switch carries the
 * title as its label. `text` says what the setting does, `detail` what is on now (both visible). While
 * `disabled` (a request running) only the switch dims, the row stays readable.
 */
export function ListSwitchRow({
  icon,
  title,
  text,
  detail,
  value,
  onChange,
  disabled,
  accessibilityHint,
  testID,
}: {
  icon?: IconName;
  title: string;
  text?: string;
  detail?: string;
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  accessibilityHint?: string;
  testID?: string;
}) {
  const c = useTheme();
  // The whole row toggles (P14), the switch alone carries the label for screen readers.
  return (
    <Pressable
      accessible={false}
      onPress={() => !disabled && onChange(!value)}
      style={[s.row, s.inList]}
    >
      {icon && <IconTile icon={icon} />}
      <View style={s.optionText}>
        <Text style={[type.body, { color: c.fg, fontWeight: '600', fontSize: 16 }]}>{title}</Text>
        {text ? (
          <Text style={[type.label, { color: c.muted, fontWeight: '400' }]}>{text}</Text>
        ) : null}
        {detail ? (
          <Text style={[type.label, { color: c.fg, fontWeight: '400' }]}>{detail}</Text>
        ) : null}
      </View>
      <View testID={testID ? `${testID}-wrap` : undefined} style={disabled && s.dimmed}>
        <Switch
          testID={testID}
          accessibilityLabel={title}
          accessibilityHint={accessibilityHint}
          value={value}
          onValueChange={onChange}
          disabled={disabled}
          trackColor={{ true: c.action, false: c.borderStrong }}
          ios_backgroundColor={c.borderStrong}
        />
      </View>
    </Pressable>
  );
}

/** Two or three short options side by side (e-mail language, plan period …), glass look. */
export function Segmented<T extends string>({
  legend,
  options,
  value,
  onChange,
  label,
}: {
  legend: string;
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
  label: (v: T) => string;
}) {
  const c = useTheme();
  return (
    <View style={s.field}>
      <Text style={[s.label, { color: c.fg }]}>{legend}</Text>
      <View
        accessibilityRole="radiogroup"
        accessibilityLabel={legend}
        style={[s.segments, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
      >
        {options.map((o) => {
          const on = o === value;
          return (
            <Pressable
              key={o}
              accessibilityRole="radio"
              accessibilityLabel={label(o)}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o)}
              style={[s.segment, on && { backgroundColor: 'rgba(255,255,255,0.12)' }]}
            >
              <Text
                style={[
                  type.label,
                  { color: on ? c.fg : c.muted, textAlign: 'center', fontWeight: '600' },
                ]}
              >
                {label(o)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function H3({ children }: { children: ReactNode }) {
  const c = useTheme();
  return (
    <Text accessibilityRole="header" style={{ color: c.fg, fontSize: 19, fontWeight: '800' }}>
      {children}
    </Text>
  );
}

/** The website's Badge is the app's Chip. */
export const Badge = Chip;

const s = StyleSheet.create({
  rowIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segments: { flexDirection: 'row', borderRadius: 16, borderWidth: 1, padding: 4, gap: 4 },
  segment: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  field: { gap: 6 },
  label: { fontSize: 17, fontWeight: '700' },
  input: { minHeight: 50, borderWidth: 2, borderRadius: 14, paddingHorizontal: 12, fontSize: 17 },
  ltr: { writingDirection: 'ltr', textAlign: 'left' },
  multiline: { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' },
  hint: { fontSize: 15, lineHeight: 21 },
  option: {
    minHeight: 52,
    borderWidth: 2,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  optionText: { flex: 1, gap: 2 },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 12, height: 12, borderRadius: 6 },
  check: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    minHeight: 44,
    paddingVertical: 6,
  },
  box: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { flex: 1, fontSize: 17, lineHeight: 24 },
  row: {
    minHeight: 62,
    borderWidth: 1,
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  inList: { borderWidth: 0, borderRadius: 0 },
  // A long value wraps in its own column instead of squeezing the title (large text, 320 pt).
  value: { maxWidth: '42%', textAlign: 'right' },
  dimmed: { opacity: 0.55 },
  list: { borderRadius: 22, borderWidth: 1, overflow: 'hidden' },
  separator: { height: 1 },
  group: { gap: 10 },
  groupFooter: { marginHorizontal: 4 },
  sec: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    marginHorizontal: 4,
  },
});
