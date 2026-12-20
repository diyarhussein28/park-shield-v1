import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { AppState, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';
import { alertTone, openChipTone } from '@/components/alert-card';
import {
  BlockSenderButton,
  SenderBlockedStatus,
  UnblockSenderButton,
} from '@/components/block-sender';
import { useReducedMotion } from '@/components/celebration';
import { TILE, type RowTone } from '@/components/form';
import { Icon, alertTypeIcon } from '@/components/icons';
import { quoted } from '@/components/open-alert-card';
import { Banner, Button, Card, Chip, Loading, P, Screen, useTheme } from '@/components/ui';
import { HEADING_FONT, space, type as typeScale } from '@/theme/tokens';
import { useAlertSync } from '@/lib/alerts-store';
import { api, ApiError, authHeaders, mediaUrl } from '@/lib/api';
import { minutesSince } from '@/lib/chat';
import { lang, t } from '@/lib/i18n';
import { savePhoto } from '@/lib/photos';
import { clockTime, errorText } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import type { AlertDetail } from '@/lib/types';
import { coachOnAlert, demoActive } from '@/lib/demo-mode';
import { useOptionalLock } from '@/lib/lock';

type Reply = 'coming' | 'in_30_min' | 'not_nearby';
type Photo = AlertDetail['photos'][number];

/** The glow behind the type tile and the tile's rim, per tone (canvas `.ic` tints). */
const GLOW: Record<RowTone, string> = {
  yellow: '#facc15',
  red: '#f87171',
  green: '#4ade80',
  blue: '#3b82f6',
};
const RIM: Record<RowTone, string> = {
  yellow: 'rgba(250,204,21,0.35)',
  red: 'rgba(248,113,113,0.35)',
  green: 'rgba(74,222,128,0.35)',
  blue: 'rgba(96,165,250,0.35)',
};
const GLOW_SIZE = 230;

/**
 * Alert detail (redesign 2027, frame 4.3, spec §4.4). No stock photo: one photo cannot fit all eight
 * alert types and must not slow down an urgent alert, so the header is a large glowing tile with the
 * type's icon, then the title. The finder's message with their photo as a thumbnail (tap: large, with
 * „Speichern“), the replies with „Ich komme“ first and largest, the escalation line and „Absender
 * blockieren“.
 *
 * Opening it marks the alert "seen" (shown to the scanner) and, since 2026-11-22, counts as a
 * reaction: the reminder and the SMS are cancelled, like „Ich komme“, a reply, the chat or
 * „Erledigt“; the screen shows where the escalation stands. Photos are streamed from the API with the
 * session (memory cache only, nothing on disk) and saved to the gallery only on „Speichern“.
 */
export default function AlertScreen() {
  const c = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [a, setA] = useState<AlertDetail | null>(null);
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState<Reply | 'chat' | 'report' | null>(null);
  const [headers, setHeaders] = useState<Record<string, string>>({});
  // The photo shown large.
  const [viewing, setViewing] = useState<Photo | null>(null);
  const { senderChanged, markSeen } = useAlertSync();
  // „Missbrauch melden“: a second tap confirms, because the photos are deleted for good.
  const [confirmReport, setConfirmReport] = useState(false);
  const [reportResult, setReportResult] = useState<{ tone: 'ok' | 'err'; text: string } | null>(
    null,
  );

  const load = useCallback(
    async (reveal = false) => {
      try {
        setA(await api<AlertDetail>(`/v1/app/alerts/${id}${reveal ? '?reveal=1' : ''}`));
        setError(false);
      } catch {
        setError(true);
      }
    },
    [id],
  );

  useEffect(() => {
    void authHeaders().then(setHeaders);
    // Opening = seen: a reaction that cancels the reminder and the SMS (2026-11-22). The badge goes
    // down at once and then takes the server's count.
    markSeen(id);
    void api<{ unseenCount?: number }>(`/v1/app/alerts/${id}/seen`, { body: {} })
      .then((r) => {
        markSeen(id, r.unseenCount);
        // The detail is loaded in parallel and may still show the planned reminder and SMS that
        // opening just cancelled: load it again so the escalation card shows „gestoppt“.
        void load();
      })
      .catch(() => undefined);
    // The read-only demo (2026-12-18): one card explains the reply buttons.
    if (demoActive()) coachOnAlert();
  }, [id, markSeen, load]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  if (!a) return error ? <Banner tone="err">{t('error')}</Banner> : <Loading />;

  const reply = async (r: Reply) => {
    setBusy(r);
    try {
      await api(`/v1/app/alerts/${a.id}/ack`, { body: { reply: r } });
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 409)) setError(true);
    } finally {
      setBusy(null);
      await load(a.revealed && a.contentHidden);
    }
  };

  /**
   * „Missbrauch melden“ (alert photos §5): deletes the photos and the message at once, blocks the
   * sender for this vehicle and pauses photo uploads to it. The same endpoint as the app's history.
   */
  const reportPhotos = async () => {
    setBusy('report');
    try {
      await api(`/v1/portal/alerts/${a.id}/report-abuse`, { method: 'POST' });
      setConfirmReport(false);
      setReportResult({ tone: 'ok', text: pt('alertView.reportDone') });
    } catch (err) {
      setReportResult({ tone: 'err', text: errorText(err) });
    } finally {
      setBusy(null);
      await load();
    }
  };

  const openChat = async () => {
    setBusy('chat');
    try {
      if (a.chat?.status === 'locked') await api(`/v1/app/alerts/${a.id}/chat/open`, { body: {} });
      router.push({ pathname: '/chat/[id]', params: { id: a.id } });
    } catch {
      setError(true);
    } finally {
      setBusy(null);
    }
  };

  const type = lang() === 'en' ? a.type.en : a.type.de;
  const time = new Intl.DateTimeFormat(lang(), {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(a.createdAt));
  const resolved = a.escalation.stopReason === 'resolved';
  const done = a.reply === 'coming' || a.acknowledgedBy !== null || resolved;
  const open = !done && !['expired', 'blocked'].includes(a.status);
  const chat = a.chat;
  const lastSeen = minutesSince(chat?.scanner.lastSeenAt ?? null);
  const urgent = a.severity === 'urgent';
  const tone = alertTone({ severity: urgent ? 'urgent' : 'normal', isTest: a.isTest }, open);
  const hidden = a.contentHidden && !a.revealed;

  // The owner's block of this sender is computed on the server (every alert of that sender says so).
  // A chat the block ended stays closed, also after „Blockierung aufheben“.
  const chatEndedByBlock = chat?.closeReason === 'blocked';
  const senderBlocked = a.senderBlocked || Boolean(chat?.senderBlocked);
  /** After block / unblock: this screen, the list, the badge and the history all refresh. */
  const afterSenderChange = async (blocked: boolean, until: string | null) => {
    await Promise.all([load(a.revealed && a.contentHidden), senderChanged(a.id, blocked, until)]);
  };
  const chatBlock = chat && !chatEndedByBlock && (
    <View style={s.chat}>
      <Text style={[typeScale.label, { color: chat.scanner.online ? c.successFg : c.muted }]}>
        {chat.scanner.online
          ? t('senderOnline')
          : lastSeen !== null
            ? t('senderOffline', { minutes: lastSeen })
            : t('senderOfflineNever')}
      </Text>
      {senderBlocked ? (
        <P muted>{t('chatBlocked')}</P>
      ) : chat.purged ? (
        <P muted>{t('chatPurged')}</P>
      ) : chat.status === 'locked' ? (
        chat.canOpen && (
          <Button
            label={t('chatOpen')}
            variant="secondary"
            onPress={() => void openChat()}
            busy={busy === 'chat'}
            testID="open-chat"
          />
        )
      ) : (
        <Button label={t('chatContinue')} variant="secondary" onPress={() => void openChat()} />
      )}
    </View>
  );

  return (
    <Screen>
      <View style={s.chips}>
        {done ? (
          <Chip tone="ok" testID="alert-status">
            {t(resolved ? 'acknowledged' : 'answered')}
          </Chip>
        ) : a.status === 'expired' ? (
          <Chip tone="neutral" testID="alert-status">
            {t('expired')}
          </Chip>
        ) : open ? (
          // Seen by the owner is still open until a reply: „Offen“ with the live dot (frame 4.3).
          <Chip tone={openChipTone(a.severity)} dot testID="alert-status">
            {t('open')}
          </Chip>
        ) : (
          <Chip tone="neutral" testID="alert-status">
            {t(a.seenAt ? 'seen' : 'open')}
          </Chip>
        )}
        {a.isTest && <Chip tone="neutral">{t('test')}</Chip>}
      </View>

      <TypeTile code={a.type.code} tone={tone} />

      <View style={s.head}>
        <Text style={[typeScale.label, { color: c.muted, fontWeight: '400' }]}>
          {quoted(a.vehicle.nickname)} · {t('at', { time })}
        </Text>
        <HeroTitle text={type} highlight={open ? GLOW[tone] : null} />
      </View>

      {hidden && (
        <Card>
          <P>{t('hiddenContent')}</P>
          <Button label={t('reveal')} variant="secondary" onPress={() => void load(true)} />
        </Card>
      )}
      {((!hidden && a.message) || a.photos.length > 0) && (
        <Card testID="alert-message" style={s.message}>
          {a.photos.map((p) => (
            <Pressable
              key={p.id}
              accessibilityRole="button"
              accessibilityLabel={t('photoOpen', { n: p.position })}
              onPress={() => setViewing(p)}
              style={({ pressed }) => [
                s.thumb,
                { borderColor: c.glassBorder, opacity: pressed ? 0.85 : 1 },
              ]}
            >
              <Image
                source={{ uri: mediaUrl(a.id, p.id), headers }}
                // Memory only: the decrypted photo never lands in a disk cache.
                cachePolicy="memory"
                accessible={false}
                style={s.thumbImage}
                contentFit="cover"
              />
            </Pressable>
          ))}
          <View style={s.messageText}>
            {!hidden && a.message && (
              <Text style={[typeScale.body, { color: c.fg }]}>{quoted(a.message)}</Text>
            )}
            {a.photos.length > 0 && (
              <Text style={[typeScale.caption, { color: c.muted, fontWeight: '400' }]}>
                {pt('history.photos', { count: a.photos.length })}
              </Text>
            )}
          </View>
        </Card>
      )}

      {resolved && a.reply !== 'coming' ? (
        <Banner tone="ok">{t('escStop_resolved')}</Banner>
      ) : done ? (
        <Banner tone="ok">{t('comingDone')}</Banner>
      ) : a.reply === 'in_30_min' ? (
        <Banner tone="ok">{pt('reply.doneIn30')}</Banner>
      ) : a.reply === 'not_nearby' ? (
        <Banner tone="ok">{pt('reply.doneNotNearby')}</Banner>
      ) : null}

      {open && (
        <View style={s.actions}>
          <Button
            label={t('coming')}
            size="lg"
            onPress={() => void reply('coming')}
            busy={busy === 'coming'}
            testID="ack"
          />
          {chatBlock}
          {/* Full width, one under the other at every text size (frame 4.3). */}
          <View style={s.others}>
            <Button
              label={t('in30')}
              variant="secondary"
              onPress={() => void reply('in_30_min')}
              busy={busy === 'in_30_min'}
            />
            <Button
              label={t('notNearby')}
              variant="secondary"
              onPress={() => void reply('not_nearby')}
              busy={busy === 'not_nearby'}
            />
          </View>
          {/* No „Erledigt“ button (owner decision 2026-11-29): „Ich komme“ already says it. */}
        </View>
      )}
      {a.senderBlocked && (
        <Card>
          {chatEndedByBlock && (
            <Banner tone="info" testID="blocked">
              {t('blocked')}
            </Banner>
          )}
          <SenderBlockedStatus until={a.blockedUntil} />
          <UnblockSenderButton
            alertId={a.id}
            onUnblocked={(r) => afterSenderChange(r.senderBlocked, r.blockedUntil)}
          />
        </Card>
      )}
      <EscalationState alert={a} />
      {/* Stage 3: not for test alerts (nobody to block); replaced by the blocked state. */}
      {!a.isTest && !a.senderBlocked && a.status !== 'blocked' && (
        <View style={s.center}>
          <BlockSenderButton
            alertId={a.id}
            variant="link"
            tone="danger"
            onBlocked={(r) => afterSenderChange(true, r.blockedUntil)}
          />
        </View>
      )}
      {!open && chatBlock && <Card>{chatBlock}</Card>}

      {a.photoCount > 0 &&
        (confirmReport ? (
          <Card>
            <Text accessibilityRole="header" style={[typeScale.label, { color: c.fg }]}>
              {pt('alertView.abuseTitle')}
            </Text>
            <P>{pt('alertView.abuseConfirm')}</P>
            <Button
              label={pt('alertView.abuseSend')}
              variant="danger"
              onPress={() => void reportPhotos()}
              busy={busy === 'report'}
              testID="report-abuse-confirm"
            />
            <Button
              label={pt('alertView.abuseCancel')}
              variant="ghost"
              onPress={() => setConfirmReport(false)}
            />
          </Card>
        ) : (
          <Button
            label={pt('alertView.abuseButton')}
            variant="secondary"
            onPress={() => {
              setReportResult(null);
              setConfirmReport(true);
            }}
            testID="report-abuse"
          />
        ))}
      {reportResult && <Banner tone={reportResult.tone}>{reportResult.text}</Banner>}
      {!reportResult && a.photosGone && (
        <P muted>
          {pt(a.photosGone === 'abuse_report' ? 'alertView.goneAbuse' : 'alertView.goneRetention')}
        </P>
      )}

      {error && <Banner tone="err">{t('error')}</Banner>}

      {/* A new key per photo: „Gespeichert“ and errors belong to that photo only. */}
      <PhotoViewer
        key={viewing?.id ?? 'none'}
        alertId={a.id}
        photo={viewing}
        headers={headers}
        onClose={() => setViewing(null)}
      />
    </Screen>
  );
}

/**
 * The header's large tile with the type's icon and a soft glow behind it (spec §4.4): decorative, the
 * title below carries the meaning. Static, no motion.
 */
function TypeTile({ code, tone }: { code: string; tone: RowTone }) {
  const id = `ps-alert-glow-${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  return (
    <View
      style={s.hero}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={s.glow} pointerEvents="none">
        <Svg width={GLOW_SIZE} height={GLOW_SIZE}>
          <Defs>
            <RadialGradient id={id} cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={GLOW[tone]} stopOpacity={0.32} />
              <Stop offset="0.5" stopColor={GLOW[tone]} stopOpacity={0.1} />
              <Stop offset="1" stopColor={GLOW[tone]} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={GLOW_SIZE / 2} cy={GLOW_SIZE / 2} r={GLOW_SIZE / 2} fill={`url(#${id})`} />
        </Svg>
      </View>
      <View
        testID="alert-type-tile"
        style={[s.tile, { backgroundColor: TILE[tone].bg, borderColor: RIM[tone] }]}
      >
        <Icon name={alertTypeIcon(code)} size={44} color={TILE[tone].fg} />
      </View>
    </View>
  );
}

/** The type as the screen's title; while the alert is open its last word in the tone's colour. */
function HeroTitle({ text, highlight }: { text: string; highlight: string | null }) {
  const c = useTheme();
  const at = text.lastIndexOf(' ');
  return (
    <Text accessibilityRole="header" style={[s.title, { color: c.fg }]}>
      {highlight && at > 0 ? (
        <>
          {text.slice(0, at + 1)}
          <Text style={{ color: highlight }}>{text.slice(at + 1)}</Text>
        </>
      ) : (
        text
      )}
    </Text>
  );
}

/**
 * The finder's photo, large (spec §4.6), with „Speichern“ — the only way a photo leaves the app. The
 * same memory-only stream as the thumbnail; nothing is written to disk here (`savePhoto` deletes its
 * temporary file). A modal opens its own window above the app lock, so it closes when the app goes to
 * the background and never shows while the lock is on, unless this alert was opened from its
 * notification (the lock's `pass`, the same rule as the screen itself).
 */
function PhotoViewer({
  alertId,
  photo,
  headers,
  onClose,
}: {
  alertId: string;
  photo: Photo | null;
  headers: Record<string, string>;
  onClose: () => void;
}) {
  const c = useTheme();
  const reduced = useReducedMotion();
  const lock = useOptionalLock();
  const [saved, setSaved] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  }, [onClose]);
  const open = photo !== null;
  useEffect(() => {
    if (!open) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') close.current();
    });
    return () => sub.remove();
  }, [open]);
  const lockedOut = Boolean(lock?.locked && lock.pass !== alertId);
  const save = (p: Photo) => {
    setFailed(false);
    void savePhoto(alertId, p.id, p.position).then(
      () => setSaved(true),
      () => setFailed(true),
    );
  };
  return (
    <Modal
      visible={open && !lockedOut}
      transparent
      animationType={reduced ? 'none' : 'fade'}
      onRequestClose={onClose}
    >
      {photo && !lockedOut && (
        <View testID="photo-viewer" style={[s.viewer, { backgroundColor: 'rgba(2,6,14,0.94)' }]}>
          <SafeAreaView style={s.viewerInner} edges={['top', 'bottom', 'left', 'right']}>
            <View style={s.viewerTop}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('close')}
                onPress={onClose}
                hitSlop={8}
                style={[s.iconBtn, { backgroundColor: c.glass, borderColor: c.glassBorder }]}
              >
                <Icon name="close" size={20} color={c.fg} />
              </Pressable>
            </View>
            <View style={s.viewerImage}>
              <Image
                testID="photo-large"
                source={{ uri: mediaUrl(alertId, photo.id), headers }}
                // Memory only, like the thumbnail.
                cachePolicy="memory"
                accessibilityLabel={t('photoAlt', { n: photo.position })}
                style={[s.large, { aspectRatio: photo.width / Math.max(1, photo.height) }]}
                contentFit="contain"
              />
            </View>
            <View style={s.viewerActions}>
              <Button label={t('savePhoto')} variant="secondary" onPress={() => save(photo)} />
              {saved && <Banner tone="ok">{t('photoSaved')}</Banner>}
              {failed && <Banner tone="err">{t('error')}</Banner>}
            </View>
          </SafeAreaView>
        </View>
      )}
    </Modal>
  );
}

/**
 * Where the owner's escalation stands (2026-11-21): reminder push after 10 min, one SMS after 30 min,
 * both cancelled once the owner reacted. Test alerts have neither planned (nothing shown then). The
 * canvas' quiet line with a clock in front.
 */
function EscalationState({ alert: a }: { alert: AlertDetail }) {
  const c = useTheme();
  const e = a.escalation;
  const lines: string[] = [];
  if (e.remindedAt) lines.push(t('escReminderSent', { time: clockTime(e.remindedAt) }));
  if (e.smsSentAt) lines.push(t('escSmsSent', { time: clockTime(e.smsSentAt) }));
  if (e.stoppedAt) {
    lines.push(
      e.stopReason ? `${t('escStopped')} ${t(`escStop_${e.stopReason}`)}` : t('escStopped'),
    );
  } else if (!['expired', 'blocked'].includes(a.status)) {
    if (e.reminderAt && e.smsDueAt && !e.remindedAt)
      lines.push(
        t('escPlanned', { reminder: clockTime(e.reminderAt), sms: clockTime(e.smsDueAt) }),
      );
    else if (e.smsDueAt && !e.smsSentAt)
      lines.push(t('escPlannedSms', { sms: clockTime(e.smsDueAt) }));
  }
  if (!lines.length) return null;
  return (
    <View testID="escalation" style={s.escalation}>
      <View style={s.escIcon}>
        <Icon name="clock" size={18} color={c.muted} />
      </View>
      <View style={s.escText}>
        <Text accessibilityRole="header" style={[typeScale.label, { color: c.fg }]}>
          {t('escTitle')}
        </Text>
        {lines.map((l) => (
          <Text key={l} style={[typeScale.caption, { color: c.muted, fontWeight: '400' }]}>
            {l}
          </Text>
        ))}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  hero: { height: 150, alignItems: 'center', justifyContent: 'center' },
  glow: {
    position: 'absolute',
    top: (150 - GLOW_SIZE) / 2,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  tile: {
    width: 96,
    height: 96,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  head: { gap: 6 },
  title: { fontFamily: HEADING_FONT, fontSize: 32, lineHeight: 38, letterSpacing: -0.6 },
  message: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10 },
  thumb: { width: 64, height: 64, borderRadius: 14, borderWidth: 1, overflow: 'hidden' },
  thumbImage: { width: '100%', height: '100%' },
  messageText: { flex: 1, gap: 2, paddingVertical: 4, paddingRight: 4 },
  actions: { gap: space.md },
  others: { gap: 10 },
  chat: { gap: space.sm },
  center: { alignItems: 'center' },
  escalation: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  escIcon: { paddingTop: 1 },
  escText: { flex: 1, gap: 2 },
  viewer: { flex: 1 },
  viewerInner: { flex: 1 },
  viewerTop: { flexDirection: 'row', justifyContent: 'flex-end', padding: space.lg },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  viewerImage: { flex: 1, justifyContent: 'center', paddingHorizontal: space.lg },
  large: { width: '100%', maxHeight: '100%', borderRadius: 16 },
  viewerActions: { padding: space.lg, gap: space.sm },
});
