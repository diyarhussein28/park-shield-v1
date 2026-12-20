import type * as RN from 'react-native';
import type * as LockModule from '@/lib/lock';
import { AppState, StyleSheet } from 'react-native';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { AlertCard } from '@/components/alert-card';
import { TILE } from '@/components/form';
import { alertTypeIcon, ICON_PATHS } from '@/components/icons';
import { YELLOW_CHIP } from '@/components/ui';
import { mediaUrl } from '@/lib/api';
import { setLang, t } from '@/lib/i18n';
import { savePhoto } from '@/lib/photos';
import { pt } from '@/lib/portal-i18n';
import { setSession } from '@/lib/session';
import type { AlertDetail, AlertListItem } from '@/lib/types';
import { blend, dark } from '@/theme/tokens';
import AlertScreen from '@/app/alerts/[id]';

const ALERT = '3f1e6a3c-1b2d-4c5e-8f90-1a2b3c4d5e6f';
const mockPush = jest.fn();

jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ id: '3f1e6a3c-1b2d-4c5e-8f90-1a2b3c4d5e6f' }),
  useRouter: () => ({ push: mockPush, back: jest.fn(), replace: jest.fn() }),
  // The screen loads on focus; in a test it is focused once, on mount.
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
}));
// Every image the screen draws, with its source and cache policy (a bundled stock photo would show here).
jest.mock('expo-image', () => {
  const { Text } = jest.requireActual<typeof RN>('react-native');
  return {
    Image: (p: { testID?: string; source: { uri?: string } | number; cachePolicy?: string }) => (
      <Text testID={p.testID ?? 'image'} accessibilityHint={p.cachePolicy}>
        {typeof p.source === 'number' ? `bundled:${p.source}` : p.source.uri}
      </Text>
    ),
  };
});
jest.mock('@/lib/photos', () => ({ savePhoto: jest.fn(async () => undefined) }));
// The app lock (null = rendered without a LockProvider, as most tests here).
const mockLock: { value: { locked: boolean; pass: string | null } | null } = { value: null };
jest.mock('@/lib/lock', () => ({
  ...jest.requireActual<typeof LockModule>('@/lib/lock'),
  useOptionalLock: () => mockLock.value,
}));
jest.mock('expo-media-library', () => ({}));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Paths: {} }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const detail = (over: Partial<AlertDetail> = {}): AlertDetail => ({
  id: ALERT,
  type: { code: 'custom', de: 'Eigene Nachricht', en: 'Custom message' },
  severity: 'normal',
  status: 'delivered',
  isTest: false,
  createdAt: '2026-11-19T12:00:00Z',
  expiresAt: '2026-11-19T14:00:00Z',
  seenAt: null,
  reply: null,
  acknowledgedAt: null,
  acknowledgedBy: null,
  escalation: {
    stage: 'none',
    reminderAt: '2026-11-19T12:10:00Z',
    remindedAt: null,
    smsDueAt: '2026-11-19T12:30:00Z',
    smsSentAt: null,
    stoppedAt: null,
    stopReason: null,
  },
  vehicle: { id: 'v1', nickname: 'Der Blaue' },
  contentHidden: false,
  revealed: true,
  message: 'Bitte Auto wegfahren',
  photos: [],
  photoCount: 0,
  photosGone: null,
  reported: false,
  chat: {
    status: 'locked',
    openedAt: null,
    closedAt: null,
    closeReason: null,
    purged: false,
    remaining: 20,
    limits: { maxChars: 500, maxPerSide: 20, inactivityMinutes: 20, maxMinutes: 180 },
    scanner: { online: true, lastSeenAt: '2026-11-19T12:01:00Z' },
    readByOther: null,
    messages: [],
    canOpen: true,
    senderBlocked: false,
  },
  senderBlocked: false,
  blockedUntil: null,
  ...over,
});

const respond = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: async () => body } as Response);

beforeEach(async () => {
  mockPush.mockReset();
  mockLock.value = null;
  await setSession('session-token-0000000000000000000001');
});

it('shows the alert, marks it seen, and „Ich komme" acknowledges it', async () => {
  let current = detail();
  const calls: string[] = [];
  global.fetch = jest.fn((url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url.replace('https://api.test', '')}`);
    if (url.endsWith('/ack')) {
      current = detail({ reply: 'coming', acknowledgedBy: { kind: 'owner', name: null } });
      return respond({ reply: 'coming', escalating: false });
    }
    if (url.endsWith('/seen')) return respond({ seenAt: '2026-11-19T12:02:00Z' });
    return respond(current);
  }) as unknown as typeof fetch;

  await render(<AlertScreen />);
  expect(await screen.findByText('Eigene Nachricht')).toBeTruthy();
  expect(screen.getByText('„Bitte Auto wegfahren“')).toBeTruthy();
  expect(screen.getByText('Absender ist gerade online')).toBeTruthy();
  expect(calls).toContain(`POST /v1/app/alerts/${ALERT}/seen`);

  fireEvent.press(screen.getByTestId('ack'));
  expect(
    await screen.findByText('Sie haben „Ich komme“ gesendet. Die Person am Fahrzeug sieht das.'),
  ).toBeTruthy();
  expect(calls).toContain(`POST /v1/app/alerts/${ALERT}/ack`);
  expect(screen.queryByTestId('ack')).toBeNull();
  // A reply is not „Erledigt“ (that is its own button): the chip says „Beantwortet“ (QA 2026-11-25).
  expect(screen.getByText(t('answered'))).toBeTruthy();
  expect(screen.queryByText(t('acknowledged'))).toBeNull();
});

it('opens the chat only on the owner’s tap, and never for a blocked sender', async () => {
  const calls: string[] = [];
  global.fetch = jest.fn((url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url.replace('https://api.test', '')}`);
    return respond(url.endsWith('/chat/open') ? { status: 'active' } : detail());
  }) as unknown as typeof fetch;
  await render(<AlertScreen />);
  fireEvent.press(await screen.findByTestId('open-chat'));
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/chat/[id]', params: { id: ALERT } }),
  );
  expect(calls).toContain(`POST /v1/app/alerts/${ALERT}/chat/open`);
});

it('no chat for blocked senders', async () => {
  const blocked = detail({
    acknowledgedBy: { kind: 'owner', name: null },
    reply: 'coming',
    chat: { ...detail().chat!, canOpen: false, senderBlocked: true },
  });
  global.fetch = jest.fn(() => respond(blocked)) as unknown as typeof fetch;
  await render(<AlertScreen />);
  expect(await screen.findByText(t('comingDone'))).toBeTruthy();
  expect(screen.getByText('Ein Chat ist mit diesem Absender nicht möglich.')).toBeTruthy();
  expect(screen.queryByTestId('open-chat')).toBeNull();
});

describe('owner escalation (reminder after 10 min, one SMS after 30 min)', () => {
  const at = (iso: string) =>
    new Intl.DateTimeFormat('de-DE', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

  it('an open alert says when the reminder and the SMS will come; no trusted contacts', async () => {
    global.fetch = jest.fn(() => respond(detail())) as unknown as typeof fetch;
    await render(<AlertScreen />);
    expect(
      await screen.findByText(
        t('escPlanned', { reminder: at('2026-11-19T12:10:00Z'), sms: at('2026-11-19T12:30:00Z') }),
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/Vertrauensperson|Notfallkontakt/)).toBeNull();
  });

  it('shows the reminder and the SMS that went out', async () => {
    global.fetch = jest.fn(() =>
      respond(
        detail({
          escalation: {
            stage: 'sms_sent',
            reminderAt: null,
            remindedAt: '2026-11-19T12:10:00Z',
            smsDueAt: null,
            smsSentAt: '2026-11-19T12:30:00Z',
            stoppedAt: null,
            stopReason: null,
          },
        }),
      ),
    ) as unknown as typeof fetch;
    await render(<AlertScreen />);
    expect(
      await screen.findByText(t('escReminderSent', { time: at('2026-11-19T12:10:00Z') })),
    ).toBeTruthy();
    expect(screen.getByText(t('escSmsSent', { time: at('2026-11-19T12:30:00Z') }))).toBeTruthy();
  });

  it('no „Erledigt“ button (2026-11-29): „Ich komme“ is the one way to say it', async () => {
    global.fetch = jest.fn((url: string) =>
      url.endsWith('/seen') ? respond({ seenAt: '2026-11-19T12:02:00Z' }) : respond(detail()),
    ) as jest.Mock;
    await render(<AlertScreen />);
    expect(await screen.findByTestId('ack')).toBeTruthy();
    expect(screen.queryByTestId('resolve')).toBeNull();
  });

  it('an alert closed earlier with „Erledigt“ still shows as done', async () => {
    global.fetch = jest.fn((url: string) =>
      url.endsWith('/seen')
        ? respond({ seenAt: '2026-11-19T12:02:00Z' })
        : respond(
            detail({
              escalation: {
                ...detail().escalation,
                reminderAt: null,
                smsDueAt: null,
                stoppedAt: '2026-11-19T12:03:00Z',
                stopReason: 'resolved',
              },
            }),
          ),
    ) as jest.Mock;
    await render(<AlertScreen />);
    expect(await screen.findByText(`${t('escStopped')} ${t('escStop_resolved')}`)).toBeTruthy();
    expect(screen.queryByTestId('ack')).toBeNull();
    expect(screen.getByText(t('acknowledged'))).toBeTruthy();
  });
});

it('urgent actions come first, in order: „Ich komme“, the chat, then the two other replies', async () => {
  global.fetch = jest.fn((url: string) =>
    url.endsWith('/seen') ? respond({ seenAt: '2026-11-19T12:02:00Z' }) : respond(detail()),
  ) as jest.Mock;
  await render(<AlertScreen />);
  await screen.findByText('„Bitte Auto wegfahren“');
  const order = screen
    .getAllByRole('button')
    .map((b) => b.props.accessibilityLabel as string)
    .filter((l) => [t('coming'), t('chatOpen'), t('in30'), t('notNearby')].includes(l));
  expect(order).toEqual([t('coming'), t('chatOpen'), t('in30'), t('notNearby')]);
  const coming = screen.getByLabelText(t('coming'));
  const flat = StyleSheet.flatten(
    typeof coming.props.style === 'function'
      ? coming.props.style({ pressed: false })
      : coming.props.style,
  );
  expect(flat.minHeight).toBe(58);
});

it('„Missbrauch melden“ under the photos asks once more, deletes them and says so', async () => {
  const photos = [
    { id: 'm1', position: 1, width: 1600, height: 1200 },
    { id: 'm2', position: 2, width: 1600, height: 1200 },
  ];
  let current = detail({ photos, photoCount: 2 });
  const calls: string[] = [];
  global.fetch = jest.fn((url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url.replace('https://api.test', '')}`);
    if (url.endsWith('/report-abuse')) {
      current = detail({ photosGone: 'abuse_report', reported: true, message: null });
      return respond({ deleted: 2, blocked: true });
    }
    if (url.endsWith('/seen')) return respond({ seenAt: '2026-11-19T12:02:00Z' });
    return respond(current);
  }) as unknown as typeof fetch;

  await render(<AlertScreen />);
  fireEvent.press(await screen.findByTestId('report-abuse'));
  expect(
    await screen.findByText(
      'Die Fotos und die Nachricht werden sofort gelöscht, und der Absender kann Ihr Fahrzeug nicht mehr benachrichtigen. Fortfahren?',
    ),
  ).toBeTruthy();
  // Nothing is deleted on the first tap.
  expect(calls.some((c) => c.includes('report-abuse'))).toBe(false);
  fireEvent.press(screen.getByTestId('report-abuse-confirm'));
  expect(
    await screen.findByText(
      'Danke. Die Fotos wurden gelöscht und der Absender wurde für dieses Fahrzeug gesperrt.',
    ),
  ).toBeTruthy();
  expect(calls).toContain(`POST /v1/portal/alerts/${ALERT}/report-abuse`);
  await waitFor(() => expect(screen.queryByTestId('report-abuse')).toBeNull());
});

it('cancelling the report deletes nothing; deleted photos say why they are gone', async () => {
  const calls: string[] = [];
  global.fetch = jest.fn((url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`);
    return respond(
      detail({ photos: [{ id: 'm1', position: 1, width: 4, height: 3 }], photoCount: 1 }),
    );
  }) as unknown as typeof fetch;
  await render(<AlertScreen />);
  fireEvent.press(await screen.findByTestId('report-abuse'));
  fireEvent.press(await screen.findByLabelText('Abbrechen'));
  expect(await screen.findByTestId('report-abuse')).toBeTruthy();
  expect(calls.some((c) => c.includes('report-abuse'))).toBe(false);

  global.fetch = jest.fn(() =>
    respond(detail({ photosGone: 'retention' })),
  ) as unknown as typeof fetch;
  await render(<AlertScreen />);
  expect(
    await screen.findByText('Die Fotos zu diesem Alarm wurden nach 30 Tagen automatisch gelöscht.'),
  ).toBeTruthy();
  expect(screen.queryByTestId('report-abuse')).toBeNull();
});

it('„In ca. 30 Min“ and „Bin nicht in der Nähe“ confirm what the person at the vehicle now sees', async () => {
  let current = detail();
  global.fetch = jest.fn((url: string, init?: RequestInit) => {
    if (url.endsWith('/ack')) {
      const { reply } = JSON.parse(String(init?.body)) as { reply: 'in_30_min' | 'not_nearby' };
      current = detail({ reply });
      return respond({ reply, escalating: reply === 'not_nearby' });
    }
    if (url.endsWith('/seen')) return respond({ seenAt: '2026-11-19T12:02:00Z' });
    return respond(current);
  }) as unknown as typeof fetch;

  await render(<AlertScreen />);
  fireEvent.press(await screen.findByLabelText(t('in30')));
  expect(
    await screen.findByText('Danke! Die Person sieht, dass Sie in etwa 30 Minuten da sind.'),
  ).toBeTruthy();
  // „Ich komme“ is still possible afterwards.
  expect(screen.getByTestId('ack')).toBeTruthy();

  fireEvent.press(screen.getByLabelText(t('notNearby')));
  expect(await screen.findByText(pt('reply.doneNotNearby'))).toBeTruthy();
});

/** All props objects below a rendered node (the icon's path is a prop of the SVG mock). */
type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null };
const allProps = (node: Node | null): Record<string, unknown>[] => {
  if (!node) return [];
  const kids = (node.children ?? []).filter((k): k is Node => typeof k !== 'string');
  return [node.props ?? {}, ...kids.flatMap(allProps)];
};
const flat = (el: { props: { style?: unknown } }) =>
  StyleSheet.flatten(
    (typeof el.props.style === 'function'
      ? (el.props.style as (s: { pressed: boolean }) => unknown)({ pressed: false })
      : el.props.style) as Parameters<typeof StyleSheet.flatten>[0],
  ) as Record<string, unknown>;

describe('alert header (spec §4.4): the type tile and the title, no stock photo', () => {
  const TYPES: [string, string][] = [
    ['blocking', 'Fahrzeug versperrt Ausfahrt'],
    ['lights_on', 'Licht brennt noch'],
    ['window_open', 'Fenster offen'],
    ['damage', 'Schaden am Fahrzeug'],
    ['alarm', 'Alarmanlage'],
    ['towing_risk', 'Abschleppgefahr'],
    ['custom', 'Eigene Nachricht'],
    ['waiting', 'Ich warte'],
  ];

  it.each(TYPES)('shows the type tile and title, no stock photo: %s', async (code, label) => {
    global.fetch = jest.fn((url: string) =>
      url.endsWith('/seen')
        ? respond({ seenAt: '2026-11-19T12:02:00Z' })
        : respond(detail({ type: { code, de: label, en: label }, message: null })),
    ) as unknown as typeof fetch;
    await render(<AlertScreen />);
    const title = await screen.findByText(label);
    expect(title.props.accessibilityRole).toBe('header');
    const tile = screen.getByTestId('alert-type-tile', { includeHiddenElements: true });
    const icon = ICON_PATHS[alertTypeIcon(code) as keyof typeof ICON_PATHS];
    expect(icon).toBeTruthy();
    expect(allProps(tile as unknown as Node).some((p) => p.d === icon)).toBe(true);
    // The tile is big (spec: a large glowing tile), never a photo.
    expect(flat(tile).width).toBeGreaterThanOrEqual(80);
    expect(screen.queryAllByTestId('image', { includeHiddenElements: true })).toHaveLength(0);
  });
});

it('shows the finder photo as a thumbnail that opens large, and keeps Speichern and Missbrauch melden', async () => {
  const photos = [{ id: 'm1', position: 1, width: 1600, height: 1200 }];
  global.fetch = jest.fn((url: string) =>
    url.endsWith('/seen')
      ? respond({ seenAt: '2026-11-19T12:02:00Z' })
      : respond(detail({ photos, photoCount: 1, message: 'Vorne links ist das Licht an.' })),
  ) as unknown as typeof fetch;
  await render(<AlertScreen />);
  const thumb = await screen.findByLabelText(t('photoOpen', { n: 1 }));
  // Next to the finder's text, with the approved deletion notice; streamed, memory cache only.
  expect(screen.getByText('„Vorne links ist das Licht an.“')).toBeTruthy();
  expect(screen.getByText(pt('history.photos', { count: 1 }))).toBeTruthy();
  const small = within(thumb).getByTestId('image', { includeHiddenElements: true });
  expect(small.props.children).toBe(mediaUrl(ALERT, 'm1'));
  expect(small.props.accessibilityHint).toBe('memory');
  expect(Number(flat(thumb).width)).toBeGreaterThanOrEqual(44);
  expect(screen.queryByTestId('photo-viewer')).toBeNull();

  fireEvent.press(thumb);
  const viewer = await screen.findByTestId('photo-viewer');
  const large = within(viewer).getByTestId('photo-large');
  expect(large.props.children).toBe(mediaUrl(ALERT, 'm1'));
  expect(large.props.accessibilityHint).toBe('memory');
  fireEvent.press(within(viewer).getByLabelText(t('savePhoto')));
  await waitFor(() => expect(savePhoto).toHaveBeenCalledWith(ALERT, 'm1', 1));
  expect(await within(viewer).findByText(t('photoSaved'))).toBeTruthy();
  fireEvent.press(within(viewer).getByLabelText(t('close')));
  await waitFor(() => expect(screen.queryByTestId('photo-viewer')).toBeNull());
  expect(screen.getByTestId('report-abuse')).toBeTruthy();
});

it('Ich komme stays the first and largest reply', async () => {
  global.fetch = jest.fn((url: string) =>
    url.endsWith('/seen') ? respond({ seenAt: '2026-11-19T12:02:00Z' }) : respond(detail()),
  ) as jest.Mock;
  await render(<AlertScreen />);
  await screen.findByTestId('ack');
  const replies = screen
    .getAllByRole('button')
    .filter((b) =>
      [t('coming'), t('in30'), t('notNearby')].includes(b.props.accessibilityLabel as string),
    );
  expect(replies.map((b) => b.props.accessibilityLabel)).toEqual([
    t('coming'),
    t('in30'),
    t('notNearby'),
  ]);
  const [coming, ...others] = replies;
  expect(flat(coming!).minHeight).toBe(58);
  for (const o of others) {
    expect(Number(flat(o).minHeight)).toBeGreaterThanOrEqual(56);
    expect(Number(flat(o).minHeight)).toBeLessThan(58);
  }
  // Full width, one under the other (frame 4.3), at any text size: one column, not a row of halves.
  expect(others[0]!.parent).toBe(others[1]!.parent);
  expect(flat(others[0]!.parent!).flexDirection ?? 'column').toBe('column');
  const size = (b: typeof coming) =>
    Number(
      StyleSheet.flatten(within(b!).getByText(b!.props.accessibilityLabel).props.style).fontSize,
    );
  expect(size(coming)).toBeGreaterThan(size(others[0]));
});

it('an open alert says „Offen“ with a live dot; the title has its yellow word', async () => {
  global.fetch = jest.fn((url: string) =>
    url.endsWith('/seen')
      ? respond({ seenAt: '2026-11-19T12:02:00Z' })
      : respond(detail({ seenAt: '2026-11-19T12:02:00Z' })),
  ) as jest.Mock;
  await render(<AlertScreen />);
  await screen.findByTestId('ack');
  // Seen by the owner is still open until a reply (the list keeps „Gesehen“).
  const chip = screen.getByTestId('alert-status');
  expect(chip).toHaveTextContent(t('open'));
  expect(within(chip).getByTestId('chip-dot')).toBeTruthy();
  const word = screen.getByText('Nachricht');
  expect(flat(word).color).toBe('#facc15');
});

describe('contrast of the new alert, list, chat and sheet colours (≥ 4.5:1 text, ≥ 3:1 icons)', () => {
  const luminance = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const v = parseInt(hex.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  };
  const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi! + 0.05) / (lo! + 0.05);
  };
  const glass = blend(dark.glass, dark.bg);

  it('text pairs', () => {
    const pairs: [string, string, string][] = [
      ['yellow chip', YELLOW_CHIP.fg, blend(YELLOW_CHIP.bg, glass)],
      ['yellow chip on the page', YELLOW_CHIP.fg, blend(YELLOW_CHIP.bg, dark.bg)],
      ['title word yellow', dark.highlightYellow, dark.bg],
      ['title word red', dark.urgent, dark.bg],
      ['row subtitle', dark.muted, glass],
      ['finder bubble', dark.fg, blend('rgba(255,255,255,0.08)', dark.bg)],
      ['own bubble', dark.actionFg, dark.action],
      ['chat time', dark.muted, dark.bg],
      ['quick reply', dark.highlight, glass],
      ['duration chosen', YELLOW_CHIP.fg, blend('rgba(250,204,21,0.14)', dark.surface)],
      ['sheet muted', dark.muted, dark.surface],
      ['block link', dark.urgent, dark.bg],
      ['accent button', dark.accentFg, dark.accent],
    ];
    for (const [name, fg, bg] of pairs)
      expect([name, contrast(fg, bg) >= 4.5]).toEqual([name, true]);
  });

  it('icon tiles and the input outline (non-text, ≥ 3:1)', () => {
    for (const [name, tone] of Object.entries(TILE))
      expect([name, contrast(tone.fg, blend(tone.bg, glass)) >= 3]).toEqual([name, true]);
    expect(contrast(dark.borderStrong, dark.bg)).toBeGreaterThanOrEqual(3);
    expect(contrast(dark.borderStrong, dark.surface)).toBeGreaterThanOrEqual(3);
  });
});

describe('the large photo and the app lock', () => {
  const photos = [{ id: 'm1', position: 1, width: 1600, height: 1200 }];
  const withPhoto = () => {
    global.fetch = jest.fn((url: string) =>
      url.endsWith('/seen')
        ? respond({ seenAt: '2026-11-19T12:02:00Z' })
        : respond(detail({ photos, photoCount: 1 })),
    ) as unknown as typeof fetch;
  };

  it('closes when the app goes to the background', async () => {
    const handlers: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, h) => {
      handlers.push(h as (s: string) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    withPhoto();
    await render(<AlertScreen />);
    fireEvent.press(await screen.findByLabelText(t('photoOpen', { n: 1 })));
    expect(await screen.findByTestId('photo-viewer')).toBeTruthy();
    await act(async () => handlers.forEach((h) => h('background')));
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    spy.mockImplementation(
      () => ({ remove: jest.fn() }) as unknown as ReturnType<typeof AppState.addEventListener>,
    );
  });

  it('never shows while the lock is on, unless this alert came from its notification', async () => {
    withPhoto();
    await render(<AlertScreen />);
    fireEvent.press(await screen.findByLabelText(t('photoOpen', { n: 1 })));
    expect(await screen.findByTestId('photo-viewer')).toBeTruthy();
    // The lock comes on (back after the lock time): the photo and „Speichern“ are gone.
    mockLock.value = { locked: true, pass: null };
    await screen.rerender(<AlertScreen />);
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    expect(screen.queryByLabelText(t('savePhoto'))).toBeNull();
    // Another alert's pass does not open it either.
    mockLock.value = { locked: true, pass: 'other-alert' };
    await screen.rerender(<AlertScreen />);
    expect(screen.queryByTestId('photo-viewer')).toBeNull();
    // This alert, opened from its notification while locked: like the screen itself.
    mockLock.value = { locked: true, pass: ALERT };
    await screen.rerender(<AlertScreen />);
    expect(screen.getByTestId('photo-viewer')).toBeTruthy();
  });

  it('a failed „Speichern“ says so in the viewer only', async () => {
    (savePhoto as jest.Mock).mockRejectedValueOnce(new Error('permission'));
    withPhoto();
    await render(<AlertScreen />);
    fireEvent.press(await screen.findByLabelText(t('photoOpen', { n: 1 })));
    const viewer = await screen.findByTestId('photo-viewer');
    fireEvent.press(within(viewer).getByLabelText(t('savePhoto')));
    expect(await within(viewer).findByText(t('error'))).toBeTruthy();
    fireEvent.press(within(viewer).getByLabelText(t('close')));
    await waitFor(() => expect(screen.queryByTestId('photo-viewer')).toBeNull());
    // The screen itself shows no error for it.
    expect(screen.queryByText(t('error'))).toBeNull();
  });
});

describe('the list row and the alert screen agree about the same alert', () => {
  const row = (over: Partial<AlertListItem>): AlertListItem => ({
    id: ALERT,
    type: { code: 'custom', de: 'Eigene Nachricht', en: 'Custom message' },
    severity: 'normal',
    status: 'delivered',
    isTest: false,
    createdAt: '2026-11-19T12:00:00Z',
    seenAt: '2026-11-19T12:02:00Z',
    acknowledged: false,
    acknowledgedBy: null,
    escalationStage: 'none',
    vehicle: { id: 'v1', nickname: 'Der Blaue' },
    photoCount: 0,
    chatStatus: null,
    senderBlocked: false,
    blockedUntil: null,
    ...over,
  });
  const chip = (id: string) => {
    const el = screen.getByTestId(id);
    return { text: el, bg: StyleSheet.flatten(el.props.style).backgroundColor };
  };

  it.each([
    ['seen', 'normal', 'none', t('seen')],
    ['escalated', 'urgent', 'sms_sent', t('escalated')],
  ])(
    'an open, %s alert: „Offen“ in the same colour; the finer state in the row',
    async (_n, severity, stage, finer) => {
      const item = row({
        severity: severity as AlertListItem['severity'],
        escalationStage: stage as AlertListItem['escalationStage'],
      });
      await render(<AlertCard alert={item} onPress={() => {}} />);
      const listChip = chip(`alert-chip-${ALERT}`);
      expect(listChip.text).toHaveTextContent(t('open'));
      const label = screen.getByRole('button', { name: /^Eigene Nachricht/ }).props
        .accessibilityLabel;
      expect(label).toContain(`${t('open')}, ${finer}`);
      expect(screen.getByText(new RegExp(`· ${finer} ·`))).toBeTruthy();
      await screen.unmount();

      global.fetch = jest.fn((url: string) =>
        url.endsWith('/seen')
          ? respond({ seenAt: '2026-11-19T12:02:00Z' })
          : respond(detail({ severity, seenAt: '2026-11-19T12:02:00Z' })),
      ) as unknown as typeof fetch;
      await render(<AlertScreen />);
      await screen.findByTestId('ack');
      const detailChip = chip('alert-status');
      expect(detailChip.text).toHaveTextContent(t('open'));
      expect(detailChip.bg).toBe(listChip.bg);
    },
  );
});

describe('quotes follow the language', () => {
  it('English shows “…” around the car and the message, German „…“', async () => {
    global.fetch = jest.fn((url: string) =>
      url.endsWith('/seen') ? respond({ seenAt: '2026-11-19T12:02:00Z' }) : respond(detail()),
    ) as unknown as typeof fetch;
    setLang('en');
    try {
      await render(<AlertScreen />);
      expect(await screen.findByText('“Bitte Auto wegfahren”')).toBeTruthy();
      expect(screen.getByText(/^“Der Blaue” · /)).toBeTruthy();
      expect(screen.queryByText(/„/)).toBeNull();
      await screen.unmount();
      const item: AlertListItem = {
        id: ALERT,
        type: { code: 'custom', de: 'Eigene Nachricht', en: 'Custom message' },
        severity: 'normal',
        status: 'delivered',
        isTest: false,
        createdAt: '2026-11-19T12:00:00Z',
        seenAt: null,
        acknowledged: false,
        acknowledgedBy: null,
        escalationStage: 'none',
        vehicle: { id: 'v1', nickname: 'Der Blaue' },
        photoCount: 0,
        chatStatus: null,
        senderBlocked: false,
        blockedUntil: null,
      };
      await render(<AlertCard alert={item} onPress={() => {}} />);
      expect(screen.getByText(/^“Der Blaue”/)).toBeTruthy();
      expect(screen.queryByText(/„/)).toBeNull();
    } finally {
      setLang('de');
    }
  });
});
