import { AppState, Keyboard, StyleSheet } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { t } from '@/lib/i18n';
import { setSession } from '@/lib/session';
import type { ChatMessage } from '@/lib/types';
import Chat from '@/app/chat/[id]';

const mockChat: { messages: ChatMessage[]; readAt: string | null } = { messages: [], readAt: null };

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: 'a1' }),
  useRouter: () => ({ push: jest.fn(), back: jest.fn(), replace: jest.fn() }),
  Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));
jest.mock('@/lib/chat', () => ({
  useChat: () => ({
    state: {
      status: 'active',
      limits: { maxChars: 500, maxPerSide: 20, inactivityMinutes: 20, maxMinutes: 180 },
      quickReplies: ['Ich bin in 2 Minuten am Fahrzeug.'],
      scanner: { online: true, lastSeenAt: null },
    },
    messages: mockChat.messages,
    typing: false,
    connected: true,
    error: null,
    readAt: mockChat.readAt,
    seen: jest.fn(),
    send: jest.fn(),
    setTyping: jest.fn(),
  }),
}));

it('quick replies are full touch targets and the input has the strong outline', async () => {
  await render(<Chat />);
  const quick = screen.getByRole('button', { name: 'Ich bin in 2 Minuten am Fahrzeug.' });
  const flat = (el: { props: { style?: unknown } }) =>
    StyleSheet.flatten(el.props.style as Parameters<typeof StyleSheet.flatten>[0]) as Record<
      string,
      unknown
    >;
  expect(flat(quick).minHeight).toBeGreaterThanOrEqual(48);
  expect(flat(screen.getByTestId('chat-input')).borderColor).toBe('#64748b');
});

it('the owner has no message limit by default: no „messages left“ counter', async () => {
  await render(<Chat />);
  expect(screen.queryByText(/Noch \d+ Nachrichten/)).toBeNull();
  expect(screen.getByText('0 / 500')).toBeTruthy();
});

it('closes the keyboard in the background and rebuilds the layout on return', async () => {
  let onChange: ((s: string) => void) | undefined;
  const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_t, handler) => {
    onChange = handler as (s: string) => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
  });
  const dismiss = jest.spyOn(Keyboard, 'dismiss');
  await render(<Chat />);
  await act(async () => onChange!('background'));
  expect(dismiss).toHaveBeenCalled();
  await act(async () => onChange!('active'));
  // Rebuilt, still usable.
  expect(screen.getByTestId('chat-input')).toBeTruthy();
  spy.mockRestore();
});

describe('the chat in the new look (frame 4.4)', () => {
  const flat = (el: { props: { style?: unknown } }) =>
    StyleSheet.flatten(
      (typeof el.props.style === 'function'
        ? (el.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false })
        : el.props.style) as Parameters<typeof StyleSheet.flatten>[0],
    ) as Record<string, unknown>;

  beforeEach(async () => {
    await setSession('session-token-0000000000000000000001');
    // The keyboard test above restores its AppState spy to a mock without a subscription.
    jest
      .spyOn(AppState, 'addEventListener')
      .mockImplementation(
        () => ({ remove: jest.fn() }) as unknown as ReturnType<typeof AppState.addEventListener>,
      );
    mockChat.messages = [
      {
        id: 'm1',
        from: 'scanner',
        text: 'Danke! Ich warte kurz hier am Auto.',
        at: '2026-11-19T20:48:00Z',
      },
      { id: 'm2', from: 'owner', text: 'Bin in 5 Minuten da.', at: '2026-11-19T20:49:00Z' },
    ];
    mockChat.readAt = '2026-11-19T20:50:00Z';
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        id: 'a1',
        type: { code: 'lights_on', de: 'Licht brennt noch', en: 'Lights are on' },
        isTest: false,
        status: 'delivered',
        reply: 'coming',
        senderBlocked: false,
        chat: { senderBlocked: false },
      }),
    })) as unknown as typeof fetch;
  });
  afterEach(() => {
    mockChat.messages = [];
    mockChat.readAt = null;
  });

  it('bubbles: the finder on the left on glass, mine blue on the right, the time below', async () => {
    await render(<Chat />);
    const theirs = screen.getByTestId('bubble-m1');
    const mine = screen.getByTestId('bubble-m2');
    expect(flat(theirs).alignSelf).toBe('flex-start');
    expect(flat(theirs).backgroundColor).toBe('rgba(255,255,255,0.08)');
    expect(flat(mine).alignSelf).toBe('flex-end');
    expect(flat(mine).backgroundColor).toBe('#2563eb');
    // Who wrote it stays readable for screen readers.
    expect(theirs.props.accessibilityLabel).toContain(t('chatScanner'));
    expect(mine.props.accessibilityLabel).toContain(t('chatYou'));
    // The owner's last message says it was read (the bubble's label says it to screen readers).
    expect(
      screen.getByText(new RegExp(`· ${t('chatRead')}$`), { includeHiddenElements: true }),
    ).toBeTruthy();
    expect(mine.props.accessibilityLabel).toContain(t('chatRead'));
    expect(theirs.props.accessibilityLabel).not.toContain(t('chatRead'));
  });

  it('„Gelesen“ only under a message written before the chat was last read', async () => {
    mockChat.readAt = '2026-11-19T20:48:30Z';
    await render(<Chat />);
    expect(
      screen.queryByText(new RegExp(`· ${t('chatRead')}$`), { includeHiddenElements: true }),
    ).toBeNull();
    expect(screen.getByTestId('bubble-m2').props.accessibilityLabel).not.toContain(t('chatRead'));
  });

  it('a header with the alert, „Live“ while connected, the privacy line and a round send button', async () => {
    await render(<Chat />);
    expect(await screen.findByText('Licht brennt noch')).toBeTruthy();
    expect(screen.getByText(t('chatSub'))).toBeTruthy();
    expect(screen.getByText(t('chatLive'))).toBeTruthy();
    expect(screen.getByText(t('chatSysReply', { reply: t('coming') }))).toBeTruthy();
    expect(screen.getByText(t('chatPrivacy'))).toBeTruthy();
    expect(t('chatPrivacy')).toBe(
      'ParkShield zeigt dem Finder weder Ihre Nummer noch Ihren Namen oder Ihr Kennzeichen.',
    );
    const send = screen.getByTestId('chat-send');
    expect(send.props.accessibilityLabel).toBe(t('chatSend'));
    expect(flat(send).width).toBeGreaterThanOrEqual(44);
    expect(flat(send).height).toBeGreaterThanOrEqual(44);
    expect(flat(send).borderRadius).toBe(Number(flat(send).width) / 2);
    expect(screen.getByLabelText(t('chatClose'))).toBeTruthy();
    expect(t('chatClose')).toBe('Chat beenden');
  });
});
