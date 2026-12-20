import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { type, useTheme } from '@/theme/tokens';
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

/** A checkbox with its text (consent, quiet-hour days, „Ich habe … geprüft“). */
export function Check({
  label,
  checked,
  onChange,
  disabled = false,
  testID,
}: {
  label: string;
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
      <Text style={[s.checkText, { color: c.fg }]}>{label}</Text>
    </Pressable>
  );
}

export type RowTone = 'blue' | 'yellow' | 'green' | 'red';

/** Icon tile colours (canvas `.ic`, `.ic.y`, `.ic.g`, `.ic.r`): a translucent tint behind a light icon. */
export const TILE: Record<RowTone, { bg: string; fg: string }> = {
  blue: { bg: 'rgba(96,165,250,0.14)', fg: '#93c5fd' },
  yellow: { bg: 'rgba(250,204,21,0.14)', fg: '#facc15' },
  green: { bg: 'rgba(74,222,128,0.14)', fg: '#86efac' },
  red: { bg: 'rgba(248,113,113,0.14)', fg: '#fca5a5' },
};

/** A row that opens another screen (the portal's navigation and quick links). */
export function ListRow({
  icon,
  iconTone = 'blue',
  title,
  text,
  value,
  onPress,
  badge,
}: {
  icon?: IconName;
  iconTone?: RowTone;
  title: string;
  text?: string;
  /** Current setting shown before the chevron („Deutsch“). */
  value?: string;
  onPress: () => void;
  badge?: ReactNode;
}) {
  const c = useTheme();
  const tone = TILE[iconTone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[title, text, value].filter(Boolean).join(', ')}
      onPress={onPress}
      style={({ pressed }) => [
        s.row,
        { backgroundColor: c.glass, borderColor: c.glassBorder, opacity: pressed ? 0.85 : 1 },
      ]}
    >
      {icon && (
        <View testID="row-icon-tile" style={[s.rowIcon, { backgroundColor: tone.bg }]}>
          <Icon name={icon} size={20} color={tone.fg} />
        </View>
      )}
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
        <Text style={[type.label, { color: c.muted, fontWeight: '400' }]}>{value}</Text>
      ) : null}
      {badge}
      <View testID="row-chevron">
        <Icon name="chevronRight" size={18} color={c.muted} />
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
});
