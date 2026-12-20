import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '@/lib/i18n';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { Icon } from './icons';

/** „Details“: long legal or how-to text folded away, one tap to open (P7, P10). */
export function Collapsible({
  title,
  children,
  initiallyOpen = false,
  center = false,
  testID,
}: {
  title: string;
  children: ReactNode;
  initiallyOpen?: boolean;
  /** Title in the middle (the paywall's contract details, owner request 2026-12-19). */
  center?: boolean;
  testID?: string;
}) {
  const c = useTheme();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View style={[s.collapsible, { borderColor: c.border }]}>
      <Pressable
        testID={testID}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={title}
        onPress={() => setOpen((o) => !o)}
        style={s.collapsibleHead}
      >
        <Text
          style={[
            typeScale.label,
            { color: c.primary, flex: 1 },
            center && { textAlign: 'center', paddingLeft: 18 },
          ]}
        >
          {title}
        </Text>
        <View style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
          <Icon name="chevronDown" size={18} color={c.primary} />
        </View>
      </Pressable>
      {open && <View style={s.collapsibleBody}>{children}</View>}
    </View>
  );
}

/**
 * Back button (only with `onBack`), a thin progress line and „1 von 3“ for the sign-up steps
 * (canvas frame 3.1). `label` („Schritt 2 von 4“) stays the progress bar's accessibility label.
 */
export function StepProgress({
  step,
  total,
  label,
  next,
  onBack,
}: {
  step: number;
  total: number;
  label: string;
  /** What comes after this step („Als Nächstes: …“, 2026-11-29). */
  next?: string;
  onBack?: () => void;
}) {
  const c = useTheme();
  const pct = Math.max(0, Math.min(1, step / Math.max(total, 1)));
  return (
    <View style={s.progress}>
      <View style={s.stepsRow}>
        {onBack && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('back')}
            onPress={onBack}
            hitSlop={4}
            style={[s.backBtn, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
          >
            <View style={{ transform: [{ scaleX: -1 }] }}>
              <Icon name="arrowRight" size={20} color={c.fg} />
            </View>
          </Pressable>
        )}
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={label}
          accessibilityValue={{ min: 1, max: total, now: step }}
          style={[s.progressTrack, { backgroundColor: 'rgba(255,255,255,0.1)' }]}
        >
          <View
            style={[s.progressFill, { width: `${pct * 100}%`, backgroundColor: c.highlight }]}
          />
        </View>
        <Text style={[typeScale.caption, { color: c.muted }]}>
          {t('stepCount', { step, total })}
        </Text>
      </View>
      {next && (
        <Text testID="next-hint" style={[typeScale.caption, { color: c.muted }]}>
          {t('nextHint', { text: next })}
        </Text>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  collapsible: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: space.xs },
  collapsibleHead: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  collapsibleBody: { gap: space.sm, paddingBottom: space.sm },
  progress: { gap: space.xs },
  stepsRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressTrack: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: 6, borderRadius: 3 },
});
