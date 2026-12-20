import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  AppState,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BlockSenderButton } from '@/components/block-sender';
import { Icon } from '@/components/icons';
import { Banner, Chip, useTheme } from '@/components/ui';
import { useAlertSync } from '@/lib/alerts-store';
import { api } from '@/lib/api';
import { useChat, type ChatError } from '@/lib/chat';
import { lang, t, type Key } from '@/lib/i18n';
import { looksPersonal } from '@/lib/personal';
import type { AlertDetail } from '@/lib/types';
import { HEADING_FONT_BOLD, type as typeScale } from '@/theme/tokens';

/** The finder's bubble (canvas `.bubble.them`): a light glass over the page. */
const THEIRS = 'rgba(255,255,255,0.08)';
const REPLY_KEY: Record<NonNullable<AlertDetail['reply']>, Key> = {
  coming: 'coming',
  in_30_min: 'in30',
  not_nearby: 'notNearby',
};

/**
 * The owner's chat with the scanner (redesign 2027, frame 4.4). Text only, 500 characters, 20
 * messages per side; quick replies; a warning before personal data; „Chat beenden“ ends it for both
 * sides; „Absender blockieren“ ends it at once, stops the reminder and the SMS and blocks the sender
 * (not for test alerts). Above the messages the alert and „Live“ while connected; the finder's
 * bubbles on the left on glass, the owner's blue on the right, the time below each.
 */
export default function Chat() {
  const c = useTheme();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const chat = useChat(id, true);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const { senderChanged } = useAlertSync();
  // Whether blocking is offered: not for test alerts, not when the sender is already blocked.
  const [canBlock, setCanBlock] = useState(false);
  // The alert's title and the owner's reply, for the header and the first line of the chat.
  const [info, setInfo] = useState<{ title: string; reply: AlertDetail['reply'] } | null>(null);
  useEffect(() => {
    let live = true;
    void api<AlertDetail>(`/v1/app/alerts/${id}`)
      .then((a) => {
        if (live) {
          setCanBlock(
            !a.isTest && !a.senderBlocked && !a.chat?.senderBlocked && a.status !== 'blocked',
          );
          setInfo({
            title: (lang() === 'en' ? a.type?.en : a.type?.de) ?? '',
            reply: a.reply ?? null,
          });
        }
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [id]);
  const list = useRef<FlatList>(null);
  const endedByBlock = blocked || chat.state?.closeReason === 'blocked';
  const status = endedByBlock ? 'closed' : chat.state?.status;
  const active = status === 'active';
  const max = chat.state?.limits.maxChars ?? 500;
  const mine = chat.messages.filter((m) => m.from === 'owner').length;
  // Only the person at the vehicle has a limit by default; the owner one only if ops sets it.
  const cap = chat.state?.limits.maxOwnerMessages ?? 0;
  const remaining = cap > 0 ? Math.max(0, cap - mine) : null;
  // „Gelesen“ under the owner's last message once the person at the vehicle read it.
  const lastOwn = [...chat.messages].reverse().find((m) => m.from === 'owner')?.id;

  // iOS: returning from the background with the keyboard open, KeyboardAvoidingView measures the
  // keyboard wrongly (the list collapses, the composer overlaps itself). So the keyboard closes when
  // the app leaves, and the layout is rebuilt once when it comes back; the typed text stays.
  const [layoutKey, setLayoutKey] = useState(0);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') Keyboard.dismiss();
      else if (st === 'active') setLayoutKey((k) => k + 1);
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (chat.messages.length) {
      list.current?.scrollToEnd({ animated: true });
      chat.seen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chat.messages.length, layoutKey]);

  const deliver = async (value: string) => {
    setBusy(true);
    const r = await chat.send(value);
    setBusy(false);
    if (r.ok) {
      setText('');
      chat.setTyping(false);
    }
  };

  const send = (value: string) => {
    const v = value.trim();
    if (!v || !active) return;
    if (looksPersonal(v)) {
      Alert.alert(t('chatPersonalTitle'), t('chatPersonalText'), [
        { text: t('chatPersonalCancel'), style: 'cancel' },
        { text: t('chatPersonalSend'), onPress: () => void deliver(v) },
      ]);
      return;
    }
    void deliver(v);
  };

  const close = async () => {
    await api(`/v1/app/alerts/${id}/chat/close`, { body: {} }).catch(() => undefined);
    router.back();
  };

  const time = (iso: string) =>
    new Intl.DateTimeFormat(lang(), { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  const errorKey = (e: ChatError) => `chatErr_${e}` as Key;
  const sendDisabled = !text.trim() || remaining === 0 || busy;

  return (
    <SafeAreaView style={[s.flex, { backgroundColor: c.bg }]} edges={['bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        key={layoutKey}
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={90}
      >
        <View style={[s.head, { borderBottomColor: c.glassBorder }]}>
          <View style={s.flex}>
            {info?.title ? (
              <Text accessibilityRole="header" style={[s.headTitle, { color: c.fg }]}>
                {info.title}
              </Text>
            ) : null}
            <Text style={[typeScale.caption, { color: c.muted, fontWeight: '400' }]}>
              {t('chatSub')}
            </Text>
          </View>
          {chat.connected && active && (
            <Chip tone="ok" dot>
              {t('chatLive')}
            </Chip>
          )}
        </View>
        <FlatList
          ref={list}
          // The list gives way to the keyboard; the composer below never shrinks.
          style={s.flex}
          contentInsetAdjustmentBehavior="automatic"
          data={chat.messages}
          keyExtractor={(m) => m.id}
          contentContainerStyle={s.log}
          accessibilityLiveRegion="polite"
          ListHeaderComponent={
            info?.reply ? (
              <Text style={[s.sys, { color: c.muted, backgroundColor: c.glass }]}>
                {t('chatSysReply', { reply: t(REPLY_KEY[info.reply]) })}
              </Text>
            ) : undefined
          }
          renderItem={({ item: m }) => {
            const own = m.from === 'owner';
            const who = own ? t('chatYou') : t('chatScanner');
            // Only a message written before the person at the vehicle last read the chat.
            const read =
              own &&
              m.id === lastOwn &&
              Boolean(chat.readAt) &&
              Date.parse(chat.readAt!) >= Date.parse(m.at);
            return (
              <View style={[s.item, { alignSelf: own ? 'flex-end' : 'flex-start' }]}>
                <View
                  testID={`bubble-${m.id}`}
                  accessible
                  accessibilityLabel={`${who}, ${time(m.at)}: ${m.text}${read ? `, ${t('chatRead')}` : ''}`}
                  style={[
                    s.bubble,
                    own
                      ? {
                          alignSelf: 'flex-end',
                          backgroundColor: c.action,
                          borderBottomRightRadius: 6,
                        }
                      : {
                          alignSelf: 'flex-start',
                          backgroundColor: THEIRS,
                          borderBottomLeftRadius: 6,
                        },
                  ]}
                >
                  <Text style={[s.bubbleText, { color: own ? c.actionFg : c.fg }]}>{m.text}</Text>
                </View>
                <Text
                  accessibilityElementsHidden
                  importantForAccessibility="no"
                  style={[s.time, { color: c.muted, alignSelf: own ? 'flex-end' : 'flex-start' }]}
                >
                  {time(m.at)}
                  {read ? ` · ${t('chatRead')}` : ''}
                </Text>
              </View>
            );
          }}
          ListFooterComponent={
            <View style={s.footer}>
              {chat.typing && <Text style={{ color: c.muted }}>{t('chatTyping')}</Text>}
              {endedByBlock ? (
                <Banner tone="info" testID="chat-blocked">
                  {t('blocked')}
                </Banner>
              ) : (
                status === 'closed' && <Banner tone="info">{t('chatClosed')}</Banner>
              )}
              {canBlock && !endedByBlock && (
                <BlockSenderButton
                  alertId={id}
                  variant="link"
                  tone="danger"
                  onBlocked={(r) => {
                    Keyboard.dismiss();
                    setBlocked(true);
                    setCanBlock(false);
                    // The alert list, the detail and the history show the block at once.
                    void senderChanged(id, true, r.blockedUntil);
                  }}
                />
              )}
              {chat.error && <Banner tone="err">{t(errorKey(chat.error))}</Banner>}
              {!chat.connected && status !== 'closed' && (
                <Banner tone="warn">
                  {chat.connectError ? `${t('offline')} (${chat.connectError})` : t('offline')}
                </Banner>
              )}
            </View>
          }
        />
        {active && (
          <View style={[s.composer, { borderTopColor: c.glassBorder }]}>
            <Text style={[typeScale.caption, s.privacy, { color: c.muted }]}>
              {t('chatPrivacy')}
            </Text>
            <View style={s.quick}>
              {(chat.state?.quickReplies ?? []).map((q) => (
                <Pressable
                  key={q}
                  accessibilityRole="button"
                  onPress={() => send(q)}
                  style={[s.chip, { borderColor: c.primary, backgroundColor: c.glass }]}
                >
                  <Text style={{ color: c.highlight, fontWeight: '600' }}>{q}</Text>
                </Pressable>
              ))}
            </View>
            <View style={s.inputRow}>
              <TextInput
                accessibilityLabel={t('chatPlaceholder')}
                placeholder={t('chatPlaceholder')}
                placeholderTextColor={c.muted}
                value={text}
                maxLength={max}
                multiline
                onChangeText={(v) => {
                  setText(v);
                  chat.setTyping(v.length > 0);
                }}
                // The strong outline keeps the field visible (≥ 3:1 against the page).
                style={[
                  s.input,
                  { color: c.fg, borderColor: c.borderStrong, backgroundColor: c.glass },
                ]}
                testID="chat-input"
              />
              <Pressable
                testID="chat-send"
                accessibilityRole="button"
                accessibilityLabel={t('chatSend')}
                accessibilityState={{ disabled: sendDisabled, busy }}
                disabled={sendDisabled}
                onPress={() => send(text)}
                style={({ pressed }) => [
                  s.send,
                  {
                    backgroundColor: c.action,
                    opacity: sendDisabled && !busy ? 0.5 : pressed ? 0.85 : 1,
                  },
                ]}
              >
                {busy ? (
                  <ActivityIndicator color={c.actionFg} />
                ) : (
                  <Icon name="send" size={20} color={c.actionFg} />
                )}
              </Pressable>
            </View>
            <Text style={[typeScale.caption, { color: c.muted }]}>
              {text.length} / {max}
              {remaining !== null ? ` · ${t('chatRemaining', { count: remaining })}` : ''}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('chatClose')}
              onPress={() => void close()}
              style={s.closeLink}
            >
              <Text style={[typeScale.label, { color: c.highlight }]}>{t('chatClose')}</Text>
            </Pressable>
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headTitle: { fontFamily: HEADING_FONT_BOLD, fontSize: 17, lineHeight: 22 },
  log: { padding: 16, gap: 10 },
  sys: {
    alignSelf: 'center',
    fontSize: 13,
    lineHeight: 17,
    fontWeight: '600',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 6,
    textAlign: 'center',
  },
  item: { maxWidth: '80%', gap: 4 },
  bubble: { borderRadius: 20, paddingHorizontal: 14, paddingVertical: 11 },
  bubbleText: { fontSize: 16, lineHeight: 22 },
  time: { fontSize: 12, lineHeight: 16, fontWeight: '600', marginHorizontal: 6 },
  footer: { gap: 8, marginTop: 8 },
  composer: { borderTopWidth: StyleSheet.hairlineWidth, padding: 12, gap: 8, flexShrink: 0 },
  privacy: { textAlign: 'center', fontWeight: '400' },
  quick: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    borderWidth: 1.5,
    borderRadius: 999,
    paddingHorizontal: 12,
    minHeight: 48,
    justifyContent: 'center',
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  input: {
    flex: 1,
    minHeight: 50,
    maxHeight: 120,
    borderWidth: 2,
    borderRadius: 25,
    paddingHorizontal: 16,
    paddingTop: 13,
    paddingBottom: 13,
    fontSize: 17,
  },
  send: { width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center' },
  closeLink: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
