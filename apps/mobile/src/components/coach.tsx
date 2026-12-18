import { useRouter, type Href } from 'expo-router';
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { coachNext, leaveDemo, setCoach, useDemo, type CoachStep } from '@/lib/demo-mode';
import { t, type Key } from '@/lib/i18n';
import { radius, space, type as typeScale, useTheme } from '@/theme/tokens';
import { Button } from './ui';

const TEXT: Record<Exclude<CoachStep, null>, Key> = {
  welcome: 'coachWelcome',
  try: 'coachTry',
  push: 'demoPushNeeded',
  unavailable: 'demoPushUnavailable',
  reply: 'coachReply',
  done: 'coachDone',
};

interface Router {
  push: (href: Href) => void;
  replace: (href: Href) => void;
}

/**
 * The demo's guide (owner request 2026-12-18): one calm card at the bottom with only what to do next,
 * closed with „Verstanden“. No spotlight, no ring, no second frame; the screen stays usable around it.
 * The last card leads to the sign-up (or the paywall) or lets the visitor keep looking around.
 */
export function Coach({ account, router }: { account: boolean; router?: Router }) {
  const c = useTheme();
  const nav = useRouter();
  const { active, coach } = useDemo();
  const text = coach ? t(TEXT[coach]) : null;

  useEffect(() => {
    if (active && text) AccessibilityInfo.announceForAccessibility(text);
  }, [active, text]);

  if (!active || !coach || !text) return null;
  return (
    <SafeAreaView
      edges={['bottom']}
      pointerEvents="box-none"
      style={[StyleSheet.absoluteFill, { justifyContent: 'flex-end' }]}
    >
      <View
        testID="coach"
        accessibilityLiveRegion="polite"
        style={[
          s.card,
          {
            backgroundColor: c.bg,
            borderColor: c.border,
            marginBottom: space.md,
            shadowColor: '#000',
          },
        ]}
      >
        <Text style={[typeScale.body, { color: c.fg }]}>{text}</Text>
        {coach === 'done' ? (
          <>
            <Button
              label={t('coachProtect')}
              onPress={() => leaveDemo(router ?? nav, account)}
              testID="coach-protect"
            />
            <Button
              label={t('coachStay')}
              variant="secondary"
              onPress={() => setCoach(null)}
              testID="coach-stay"
            />
          </>
        ) : (
          <Button label={t('coachOk')} onPress={coachNext} testID="coach-ok" />
        )}
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  card: {
    marginHorizontal: space.md,
    padding: space.md,
    gap: space.sm,
    borderWidth: 1,
    borderRadius: radius.lg,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
});
