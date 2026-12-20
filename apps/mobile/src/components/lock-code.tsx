import { useEffect, useRef, useState } from 'react';
import { AppState, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '@/lib/api';
import { decalChanged } from '@/lib/decal';
import { lang, t } from '@/lib/i18n';
import { useOptionalLock } from '@/lib/lock';
import { errorText, euro, type PortalVehicle } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { HEADING_FONT, space, type as typeScale, useTheme } from '@/theme/tokens';
import { useReducedMotion } from './celebration';
import { Choice, IconTile } from './form';
import { Icon } from './icons';
import { Banner, Button } from './ui';

const REASONS = ['leaked', 'car_sold', 'damaged', 'other'] as const;
type Reason = (typeof REASONS)[number];

/**
 * „Code sperren?“ (redesign 2027, frame 5.3): a bottom sheet over the vehicle. „Sperren“ (2026-11-21)
 * stops the code at once and creates NO new code. The frame's three facts carry the approved wording of
 * the earlier four-line dialog, every line that says what is final or what it costs: 1 the old sticker
 * stops working at once; 2 the lock is free, at once, and no new code is made; 3 a new code is free once
 * per contract year and at most every {days} days, printing it yourself is free and having it printed
 * and sent costs {price}. The reason goes with the request as before. „Jetzt sperren“ / „Abbrechen“.
 * A modal opens its own window above the app lock, so the sheet closes when the app goes to the
 * background and never shows while the lock is on (the vehicle screens are no exception to the lock).
 */
export function LockCodeSheet({
  visible,
  vehicleId,
  shipPriceCents,
  cooldownDays,
  onClose,
  onRevoked,
}: {
  visible: boolean;
  vehicleId: string;
  shipPriceCents: number;
  cooldownDays: number;
  onClose: () => void;
  onRevoked: (v: PortalVehicle) => void;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const [reason, setReason] = useState<Reason>('leaked');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  const price = euro(shipPriceCents, lang());
  const facts = [
    t('revokeConfirm1'),
    `${t('revokeFactFree')} ${t('revokeConfirm2')}`,
    `${t('revokeConfirm3', { days: cooldownDays })} ${t('revokeConfirm4', { price })}`,
  ];

  const lock = async () => {
    setBusy(true);
    setError(null);
    try {
      const v = await api<PortalVehicle>(`/v1/vehicles/${vehicleId}/tokens/revoke`, {
        body: { confirm: true, reason },
      });
      onRevoked(v);
      decalChanged();
    } catch (err) {
      setError(errorText(err));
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
          accessibilityLabel={t('close')}
          onPress={onClose}
        />
        <View
          testID="revoke-sheet"
          accessibilityViewIsModal
          style={[s.sheet, { backgroundColor: c.surface, borderColor: c.sheetRim }]}
        >
          <SafeAreaView edges={['bottom']} style={s.inner}>
            <View style={[s.grabber, { backgroundColor: c.grabber }]} />
            <ScrollView contentContainerStyle={s.body}>
              <IconTile icon="ban" tone="red" size={64} />
              <Text accessibilityRole="header" style={[s.title, { color: c.fg }]}>
                {t('revokeSheetTitle')}
              </Text>
              <View style={s.facts}>
                {facts.map((fact, i) => (
                  <View key={i} style={s.fact} testID={`revoke-fact-${i + 1}`}>
                    <Icon name="check" size={20} color={c.tileBlueFg} />
                    <Text style={[typeScale.body, s.flex, { color: c.fg }]}>{fact}</Text>
                  </View>
                ))}
              </View>
              <Choice
                legend={t('revokeReason')}
                options={REASONS}
                value={reason}
                onChange={setReason}
                label={(r) => t(`revokeReason_${r}`)}
              />
              {error && <Banner tone="err">{error}</Banner>}
              <Button
                label={t('revokeNow')}
                variant="danger"
                busy={busy}
                onPress={() => void lock()}
                testID="revoke-confirm"
              />
              <Button label={pt('common.cancel')} variant="secondary" onPress={onClose} />
            </ScrollView>
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  scrim: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '92%',
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderTopWidth: 1,
  },
  inner: { flexShrink: 1 },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, marginTop: space.md },
  body: { paddingHorizontal: 22, paddingTop: space.lg, paddingBottom: space.xxl, gap: space.md },
  title: { fontFamily: HEADING_FONT, fontSize: 27, lineHeight: 32 },
  facts: { gap: space.md },
  fact: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
});
