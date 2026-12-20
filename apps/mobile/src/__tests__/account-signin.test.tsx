import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Alert, StyleSheet } from 'react-native';
import { APP_ICON_PATHS } from '@/components/icons';
import { lang, setLang, t } from '@/lib/i18n';
import { loadLang, saveLang } from '@/lib/language';
import { pt } from '@/lib/portal-i18n';
import { setSession } from '@/lib/session';
import { endDemo, startDemo } from '@/lib/demo-mode';
import SignIn from '@/app/anmelden';
import Account from '@/app/(tabs)/konto';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockSignOut = jest.fn(async () => undefined);
const mockDismissAll = jest.fn();

jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    replace: mockReplace,
    back: jest.fn(),
    navigate: jest.fn(),
    canDismiss: () => true,
    dismissAll: mockDismissAll,
  }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof import('react')>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
}));
jest.mock('expo-linking', () => ({ useURL: () => null, getInitialURL: async () => null }));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ signOut: mockSignOut, requestLink: jest.fn(), consume: jest.fn() }),
  tokenFromLink: () => null,
}));
const mockSetEnabled = jest.fn(async () => true);
jest.mock('@/lib/lock', () => ({
  useLock: () => ({ enabled: false, lockAfterSeconds: 300, setEnabled: mockSetEnabled }),
}));
const KIM = {
  firstName: 'Kim',
  lastName: 'Muster',
  street: 'Ring 1',
  postalCode: '50667',
  city: 'Köln',
  country: 'DE',
  source: 'signup',
  completedAt: '',
};
/** The signed-in profile; `null` = an account without a name (sign-up is e-mail only). */
let mockName: typeof KIM | null = KIM;
jest.mock('@/lib/profile', () => ({
  useProfile: () => ({
    data: {
      email: 'kim@example.de',
      complete: mockName !== null,
      phone: null,
      profile: mockName,
    },
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 34, left: 0, right: 0 }),
}));

/** All props objects in the rendered tree (RNTL 14 has no UNSAFE_ prop queries). */
type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null };
const allProps = (node: Node | Node[] | null): Record<string, unknown>[] => {
  if (!node) return [];
  if (Array.isArray(node)) return node.flatMap(allProps);
  const kids = (node.children ?? []).filter((k): k is Node => typeof k !== 'string');
  return [node.props ?? {}, ...kids.flatMap(allProps)];
};

beforeEach(async () => {
  jest.clearAllMocks();
  mockName = KIM;
  await setSession('session-token-0000000000000000000001');
  global.fetch = jest.fn(async (url: string) => ({
    ok: true,
    status: 200,
    json: async () =>
      url.endsWith('/v1/channels')
        ? {
            order: [],
            email: { address: 'kim@example.de' },
            push: { publicKey: '', devices: [] },
            app: { devices: [] },
            sms: null,
            available: { sms: true },
          }
        : url.endsWith('/v1/billing/subscription')
          ? {
              subscription: {
                plan: 'standard',
                status: 'active',
                contractNo: 'PS-1',
                currentPeriodEnd: null,
                cancelAtPeriodEnd: false,
              },
            }
          : {},
  })) as unknown as typeof fetch;
});

it('Konto has every former „Mehr“ item, the lock switch, and sign-out as the last row (P12)', async () => {
  await render(<Account />);
  expect(await screen.findByText('Kim Muster')).toBeTruthy();
  // One plan, no Plus/Premium; no trusted contacts any more (2026-11-21).
  expect(await screen.findByText(`ParkShield · ${pt('account.statusActive')}`)).toBeTruthy();
  expect(screen.queryByTestId('row-contacts')).toBeNull();
  expect(screen.queryByText(/Plus|Premium|Notfallkontakt|Vertrauensperson/)).toBeNull();
  // No app device and no number yet: the row says so.
  expect(screen.getByText(`${t('notifPushOff')} · ${t('notifNoPhone')}`)).toBeTruthy();
  const rows: [string, unknown][] = [
    ['row-plan', '/abo'],
    ['row-notifications', '/benachrichtigungen'],
    ['row-profile', { pathname: '/profil', params: { flow: 'edit' } }],
    ['row-delivery', '/zustellung'],
    ['row-data', '/daten'],
    ['row-help', '/hilfe'],
  ];
  for (const [id, route] of rows) {
    await fireEvent.press(screen.getByTestId(id));
    expect(mockPush).toHaveBeenLastCalledWith(route);
  }
  // A native switch, not a checkbox (P14); switching on asks for Face ID inside setEnabled.
  const lock = screen.getByTestId('lock-switch');
  expect(lock.props.accessibilityLabel).toBe(t('lockSetting', { method: 'Face ID' }));
  await fireEvent(lock, 'valueChange', true);
  expect(mockSetEnabled).toHaveBeenCalledWith(true);

  expect(screen.getByText(t('appVersion', { version: '1.0.0' }))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('sign-out'));
  expect(mockSignOut).toHaveBeenCalled();
  // Back to the first onboarding slide, with nothing of the app beneath it (2026-11-22).
  await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/willkommen'));
  expect(mockDismissAll).toHaveBeenCalled();
});

it('Konto groups Tarif, Einstellungen, Ihre Daten, Hilfe', async () => {
  await render(<Account />);
  await screen.findByText('Kim Muster');
  // The large title, then the four groups of frame 6.1 in this order (canvas copy).
  const headers = screen.getAllByRole('header').map((h) => h.props.children);
  expect(headers).toEqual(['Konto', 'Tarif', 'Einstellungen', 'Ihre Daten', 'Hilfe']);
  // „Konto → Ihre Daten“ is where the approved ad-measurement text says the choice can be changed.
  expect(t('measureText')).toContain('Konto → Ihre Daten');
  const inGroup = (group: string, ids: string[]) => {
    const g = screen.getByTestId(group);
    for (const id of ids)
      expect([group, id, within(g).queryByTestId(id) !== null]).toEqual([group, id, true]);
  };
  inGroup('group-plan', ['row-plan']);
  inGroup('group-settings', ['row-notifications', 'lock-switch', 'row-language']);
  inGroup('group-data', ['row-profile', 'row-data']);
  inGroup('group-help', ['row-help', 'row-delivery']);
  // E-mail and mobile number moved into „Ihre Angaben“ (frame 6.4).
  expect(screen.queryByTestId('row-email')).toBeNull();
  expect(screen.queryByTestId('row-phone')).toBeNull();
  expect(screen.getByTestId('row-data').props.accessibilityLabel).toContain(t('measureLink'));
  // Who is signed in, with the plan chip (an active plan without a period end: „Aktiv“).
  const card = screen.getByTestId('account-card');
  expect(within(card).getByText('kim@example.de')).toBeTruthy();
  expect(within(card).getByText(pt('account.statusActive'))).toBeTruthy();
  expect(within(card).queryByText(t('homeProtected'))).toBeNull();
  // Sign-out stays a red, full-width target at the end (≥ 44 pt).
  const out = screen.getByTestId('sign-out');
  expect(StyleSheet.flatten(out.props.style).minHeight).toBeGreaterThanOrEqual(44);
});

describe('the avatar (simulator screen test 2026-12-20, D6)', () => {
  it('shows the initials when the profile has a name', async () => {
    await render(<Account />);
    await screen.findByText('Kim Muster');
    const avatar = screen.getByTestId('account-avatar');
    expect(within(avatar).getByText('KM')).toBeTruthy();
    expect(allProps(avatar as unknown as Node).some((p) => p.d === APP_ICON_PATHS.user)).toBe(
      false,
    );
  });

  it('shows a person icon, not a dot, for an account without a name', async () => {
    mockName = null;
    await render(<Account />);
    // The e-mail address stands in for the name.
    expect(await screen.findByText('kim@example.de')).toBeTruthy();
    const avatar = screen.getByTestId('account-avatar');
    expect(within(avatar).queryByText('·')).toBeNull();
    expect(allProps(avatar as unknown as Node).some((p) => p.d === APP_ICON_PATHS.user)).toBe(true);
  });
});

describe('the plan chip (frame 6.1): plan wording, never „Geschützt“', () => {
  const answer = (subscription: object | null) => {
    global.fetch = jest.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (url.endsWith('/v1/billing/subscription') ? { subscription } : {}),
    })) as unknown as typeof fetch;
  };
  const plan = (over: object = {}) => ({
    plan: 'standard',
    status: 'active',
    contractNo: 'PS-1',
    currentPeriodEnd: '2027-12-19T12:00:00Z',
    cancelAtPeriodEnd: false,
    interval: 'year',
    ...over,
  });
  /** The chip's text (the chip appears once the subscription is loaded). */
  const chipShows = async (text: string) =>
    expect(within(await screen.findByTestId('account-chip')).getByText(text)).toBeTruthy();

  it('a renewing plan: „Aktiv · verlängert sich am …“', async () => {
    answer(plan());
    await render(<Account />);
    await chipShows('Aktiv · verlängert sich am 19.12.2027');
    expect(t('accountRenewsOn', { date: '19.12.2027' })).toBe(
      'Aktiv · verlängert sich am 19.12.2027',
    );
  });

  it.each([
    ['a cancellation scheduled', { cancelAtPeriodEnd: true }],
    ['a store plan that will not renew', { provider: 'app_store', willRenew: false }],
    [
      'the store says CANCEL_SCHEDULED',
      { provider: 'play_store', unifiedStatus: 'CANCEL_SCHEDULED' },
    ],
    ['a free access with an end', { provider: 'complimentary' }],
  ])('%s: „Aktiv bis …“', async (_name, over) => {
    answer(plan(over));
    await render(<Account />);
    await chipShows('Aktiv bis 19.12.2027');
  });

  it('Lifetime: „Aktiv · Lifetime“', async () => {
    answer(plan({ lifetime: true, interval: 'lifetime', currentPeriodEnd: null }));
    await render(<Account />);
    await chipShows(`${pt('account.statusActive')} · ${t('planTermLifetime')}`);
    await chipShows('Aktiv · Lifetime');
  });

  it('payment open and no plan keep their honest chips', async () => {
    answer(plan({ status: 'past_due' }));
    const view = await render(<Account />);
    await chipShows(pt('account.statusPastDue'));
    await view.unmount();
    // No plan (also a paused Google Play plan: no live subscription): „Nicht geschützt“.
    answer(null);
    await render(<Account />);
    await chipShows(t('homeNoPlanChip'));
  });

  it('English: „Active · renews on …“ and „Active until …“', async () => {
    setLang('en');
    try {
      answer(plan());
      const view = await render(<Account />);
      await chipShows('Active · renews on 19/12/2027');
      await view.unmount();
      answer(plan({ cancelAtPeriodEnd: true }));
      await render(<Account />);
      await chipShows('Active until 19/12/2027');
    } finally {
      setLang('de');
    }
  });

  it('never says „Geschützt“ / „Protected“ for any plan', () => {
    for (const l of ['de', 'en'] as const) {
      setLang(l);
      expect(t('accountRenewsOn', { date: 'x' })).not.toMatch(/geschützt|protected/i);
      expect(t('accountActiveUntil', { date: 'x' })).not.toMatch(/geschützt|protected/i);
    }
    setLang('de');
  });
});

it('„Sprache“ in Konto: German by default; English is saved on the device and in the account', async () => {
  const store = (jest.requireMock('expo-secure-store') as { __store: Map<string, string> }).__store;
  expect(lang()).toBe('de');
  const alert = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons) => {
    buttons?.find((b) => b.text === 'English')?.onPress?.();
  });
  await render(<Account />);
  const row = await screen.findByTestId('row-language');
  expect(screen.getByText('Deutsch')).toBeTruthy();
  await fireEvent.press(row);
  expect(alert).toHaveBeenCalled();
  await waitFor(() => expect(lang()).toBe('en'));
  expect(store.get('ps.lang')).toBe('en');
  const patch = (global.fetch as jest.Mock).mock.calls.find(
    ([u, i]: [string, RequestInit | undefined]) => u.endsWith('/v1/me') && i?.method === 'PATCH',
  ) as [string, RequestInit] | undefined;
  expect(JSON.parse(String(patch?.[1].body))).toEqual({ preferredLang: 'en' });
  // Persists: the next start reads the saved choice.
  setLang('de');
  expect(await loadLang()).toBe('en');
  expect(lang()).toBe('en');
  await saveLang('de');
});

it('sign-in shows the website logo and wordmark', async () => {
  await render(<SignIn />);
  const props = allProps(screen.toJSON() as Node);
  expect(
    props.some(
      (p) => p.d === 'M16 2 4 6.5v8.6C4 22.4 9.1 28.2 16 30c6.9-1.8 12-7.6 12-14.9V6.5L16 2Z',
    ),
  ).toBe(true);
  // Text and button both speak of a code (P4); a way to a new account (P2).
  expect(screen.getByText(t('signInIntro'))).toBeTruthy();
  expect(t('signInIntro')).toMatch(/Code/);
  expect(screen.getByLabelText(t('sendCode'))).toBeTruthy();
  await fireEvent.press(screen.getByTestId('to-signup'));
  expect(mockReplace).toHaveBeenCalledWith('/registrieren');
});

describe('the plan row says „Abo“ only for a subscription (owner recording 2026-12-20)', () => {
  const withPlan = (plan: Record<string, unknown>) => {
    global.fetch = jest.fn(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () =>
        url.endsWith('/v1/billing/subscription')
          ? {
              subscription: {
                plan: 'standard',
                status: 'active',
                contractNo: 'PS-1',
                currentPeriodEnd: null,
                cancelAtPeriodEnd: false,
                ...plan,
              },
            }
          : {},
    })) as unknown as typeof fetch;
  };

  it('yearly: „Abo & Rechnungen“', async () => {
    withPlan({ interval: 'year' });
    await render(<Account />);
    await screen.findByText(`ParkShield · ${pt('account.statusActive')}`);
    expect(within(screen.getByTestId('row-plan')).getByText(t('planRow'))).toBeTruthy();
  });

  it('Lifetime: „Tarif & Rechnungen“, no „Abo“', async () => {
    withPlan({ interval: 'lifetime', lifetime: true });
    await render(<Account />);
    await screen.findByText(`ParkShield · ${pt('account.statusActive')}`);
    const row = screen.getByTestId('row-plan');
    await waitFor(() => expect(within(row).getByText(t('planRowLifetime'))).toBeTruthy());
    expect(t('planRowLifetime')).toBe('Tarif & Rechnungen');
    expect(within(row).queryByText(t('planRow'))).toBeNull();
  });
});

describe('„Abmelden“ in the demo (owner request 2026-12-20)', () => {
  afterEach(() => endDemo());

  it('is shown but cannot be pressed while the demo runs', async () => {
    startDemo();
    await render(<Account />);
    await screen.findByText('Kim Muster');
    const out = screen.getByTestId('sign-out');
    expect(screen.getByText(t('signOut'))).toBeTruthy();
    expect(out.props.accessibilityState).toMatchObject({ disabled: true });
    await fireEvent.press(out);
    expect(mockSignOut).not.toHaveBeenCalled();
    expect(mockReplace).not.toHaveBeenCalledWith('/willkommen');
  });

  it('works again outside the demo', async () => {
    await render(<Account />);
    await screen.findByText('Kim Muster');
    expect(screen.getByTestId('sign-out').props.accessibilityState).toMatchObject({
      disabled: false,
    });
  });
});
