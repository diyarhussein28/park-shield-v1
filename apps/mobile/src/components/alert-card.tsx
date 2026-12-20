import { Pressable, StyleSheet, Text, View } from 'react-native';
import { lang, t } from '@/lib/i18n';
import { isOpen } from '@/lib/open-alerts';
import type { AlertListItem } from '@/lib/types';
import { space, type as typeScale, useTheme } from '@/theme/tokens';
import {
  BlockSenderButton,
  blockedText,
  SenderBlockedStatus,
  UnblockSenderButton,
} from './block-sender';
import { TILE, type RowTone } from './form';
import { Icon, alertTypeIcon } from './icons';
import { quoted } from './open-alert-card';
import { Chip } from './ui';

/** Done = „Ich komme“ or „Erledigt“ (resolved). */
export const isDone = (a: AlertListItem) => a.acknowledged || Boolean(a.resolved);

export function statusLabel(a: AlertListItem): string {
  if (a.resolved) return t('acknowledged');
  if (isDone(a)) return t('answered');
  if (a.status === 'expired') return t('expired');
  // The owner did not react for 30 minutes: the one SMS went out.
  if (a.escalationStage === 'sms_sent') return t('escalated');
  if (a.seenAt) return t('seen');
  return t('open');
}

/**
 * The chip of an open alert, the same in the list and on the alert screen (frames 4.3 / 4.5):
 * „Offen“, red when urgent, else the canvas' yellow.
 */
export const openChipTone = (severity: string): 'urgent' | 'yellow' =>
  severity === 'urgent' ? 'urgent' : 'yellow';

/** „21.11., 23:11“ (de) · „11/21, 11:11 PM“ (en). */
export const shortTime = (iso: string) =>
  new Intl.DateTimeFormat(lang() === 'en' ? 'en-US' : 'de-DE', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));

/** Same calendar day on this phone (the list's „Heute“ group). */
export function isToday(iso: string, now = new Date()): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate()
  );
}

/** The row's right-hand time (canvas 4.5): the clock today, the date before („12. Dez.“). */
function when(iso: string): string {
  const locale = lang() === 'en' ? 'en-US' : 'de-DE';
  const opts: Intl.DateTimeFormatOptions = isToday(iso)
    ? { hour: '2-digit', minute: '2-digit' }
    : { day: 'numeric', month: 'short' };
  return new Intl.DateTimeFormat(locale, opts).format(new Date(iso));
}

/**
 * The type's icon tile (canvas `.ic`): yellow while the alert waits for the owner, red when it is
 * urgent too, green for a finished test, blue for everything answered.
 */
export function alertTone(a: Pick<AlertListItem, 'severity' | 'isTest'>, open: boolean): RowTone {
  if (open) return a.severity === 'urgent' ? 'red' : 'yellow';
  return a.isTest ? 'green' : 'blue';
}

/**
 * One alert in the Warnungen tab (redesign 2027, frame 4.5): a row in the group's glass list — the
 * type's icon tile, the title, the car and the state below, and on the right the yellow chip while it
 * is open or the time. Below a hairline the block action — or, once the sender is blocked
 * (server-side, every alert of that sender), the blocked state and „Blockierung aufheben“. Never for
 * test alerts. The screen reader reads the whole row as one button, as before.
 */
export function AlertCard({
  alert: a,
  onPress,
  onSenderChanged,
}: {
  alert: AlertListItem;
  onPress: () => void;
  onSenderChanged?: (blocked: boolean, until: string | null) => void | Promise<void>;
}) {
  const c = useTheme();
  const open = isOpen(a);
  const tone = TILE[alertTone(a, open)];
  const type = lang() === 'en' ? a.type.en : a.type.de;
  const status = statusLabel(a);
  const photos = a.photoCount ? t('photos', { count: a.photoCount }) : null;
  const time = shortTime(a.createdAt);
  // Open: „Offen“ is the chip on the right (as on the alert screen); a finer state („Gesehen“,
  // „SMS gesendet“) and the time go below. Answered: the state below, the time on the right.
  const detail = open && status !== t('open') ? status : null;
  const subtitle = [
    quoted(a.vehicle.nickname),
    photos,
    a.isTest ? t('test') : null,
    open ? detail : status,
    open ? when(a.createdAt) : null,
  ]
    .filter(Boolean)
    .join(' · ');
  const footer = !a.isTest && onSenderChanged;

  return (
    <View testID={`alert-card-${a.id}`}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={[
          type,
          a.vehicle.nickname,
          photos,
          time,
          open ? t('open') : null,
          open ? detail : status,
          a.isTest ? t('test') : null,
          a.senderBlocked ? blockedText(a.blockedUntil) : null,
        ]
          .filter(Boolean)
          .join(', ')}
        style={({ pressed }) => [s.row, { opacity: pressed ? 0.85 : 1 }]}
      >
        <View
          testID={`alert-tile-${a.id}`}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[s.tile, { backgroundColor: tone.bg }]}
        >
          <Icon name={alertTypeIcon(a.type.code)} size={20} color={tone.fg} />
        </View>
        <View style={s.text}>
          <Text style={[typeScale.body, s.title, { color: c.fg }]}>{type}</Text>
          <Text style={[typeScale.caption, { color: c.muted, fontWeight: '400' }]}>{subtitle}</Text>
        </View>
        {open ? (
          <Chip tone={openChipTone(a.severity)} testID={`alert-chip-${a.id}`}>
            {t('open')}
          </Chip>
        ) : (
          <Text style={[typeScale.caption, s.when, { color: c.muted }]}>{when(a.createdAt)}</Text>
        )}
      </Pressable>
      {footer && (
        <View style={[s.footer, { borderTopColor: c.glassBorder }]}>
          {a.senderBlocked ? (
            <>
              <SenderBlockedStatus until={a.blockedUntil} />
              <UnblockSenderButton
                alertId={a.id}
                variant="link"
                testID={`unblock-${a.id}`}
                onUnblocked={(r) => onSenderChanged(r.senderBlocked, r.blockedUntil)}
              />
            </>
          ) : (
            <BlockSenderButton
              alertId={a.id}
              variant="link"
              testID={`block-${a.id}`}
              onBlocked={(r) => onSenderChanged(true, r.blockedUntil)}
            />
          )}
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 62,
    paddingHorizontal: space.lg,
    paddingVertical: 13,
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1, gap: 2 },
  title: { fontWeight: '600', fontSize: 16, lineHeight: 21 },
  when: { flexShrink: 0, fontWeight: '600' },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: space.lg,
    paddingVertical: space.xs,
  },
});
