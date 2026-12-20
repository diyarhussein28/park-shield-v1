import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { AuthProvider } from '@/lib/auth';
import { t } from '@/lib/i18n';
import { clearSignInIntent, peekSignInIntent, setSignInIntent } from '@/lib/pay-first';
import { clearAccountFlags, getFlag, peekFlag, setFlag } from '@/lib/prefs';
import { clearSession, getSession, setSession } from '@/lib/session';
import Callback from '@/app/auth/callback';
import SignIn from '@/app/anmelden';

const mockReplace = jest.fn();
let mockParams: Record<string, string> = {};

jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => mockParams,
}));
jest.mock('expo-linking', () => ({
  createURL: (path: string) => `exp://192.168.178.25:8082/--/${path}`,
  useURL: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

type Route = (body: Record<string, unknown>) => { status?: number; body: unknown };
const calls: { path: string; body: Record<string, unknown> }[] = [];
function api(routes: Record<string, Route>) {
  calls.length = 0;
  global.fetch = jest.fn(async (url: string, init: RequestInit = {}) => {
    const path = url.replace('https://api.test', '');
    const body = init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ path, body });
    const r = routes[path]?.(body) ?? { body: {} };
    const status = r.status ?? 200;
    return { ok: status < 300, status, json: async () => r.body } as Response;
  }) as unknown as typeof fetch;
}

/** Lets pending requests finish inside act (no overlapping act scopes between tests). */
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });

const show = (el: React.ReactElement) => render(<AuthProvider>{el}</AuthProvider>);

beforeEach(async () => {
  jest.clearAllMocks();
  mockParams = {};
  clearSignInIntent();
  await clearSession();
  await clearAccountFlags();
});

describe('a sign-in link while a purchase waits for „Konto sichern“ (pay first, task 11)', () => {
  it('is kept unspent, and the link screen does not move (the gate shows „Konto sichern“)', async () => {
    await setSession('provisional-token-00000000000000000001', 'provisional');
    await setFlag('mustSecure', true);
    mockParams = { token: 'link-token-0000000000000000000003' };
    api({ '/v1/auth/email/verify-link': () => ({ body: { token: 'x'.repeat(43) } }) });
    await show(<Callback />);
    await settle();
    expect(calls.map((c) => c.path)).not.toContain('/v1/auth/email/verify-link');
    expect(mockReplace).not.toHaveBeenCalled();
    expect(screen.queryByText(t('linkInvalid'))).toBeNull();
    expect(await getSession()).toBe('provisional-token-00000000000000000001');
  });
});

describe('sign-in with the 6-digit code', () => {
  const ask = async () => {
    await show(<SignIn />);
    await fireEvent.changeText(screen.getByLabelText(t('email')), 'kim@example.de');
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    await screen.findByText(t('codeTitle'));
  };

  it('asks for the code right after the e-mail, with the app’s return address', async () => {
    api({ '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }) });
    await ask();
    expect(calls.find((c) => c.path === '/v1/auth/email/request')!.body).toEqual({
      email: 'kim@example.de',
      locale: 'de',
      redirectUri: 'exp://192.168.178.25:8082/--/auth/callback',
    });
  });

  it('the code boxes are six, the current one outlined', async () => {
    api({ '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }) });
    await ask();
    const box = (i: number) =>
      StyleSheet.flatten(screen.getByTestId(`code-box-${i}`, { hidden: true }).props.style);
    expect(screen.queryByTestId('code-box-6', { hidden: true })).toBeNull();
    for (let i = 0; i < 6; i++) expect(box(i)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), '48');
    // Two digits in: box 2 is the current one (thick outline), the others are thin.
    expect(box(2).borderWidth).toBeGreaterThan(box(0).borderWidth as number);
    expect(box(2).borderColor).not.toEqual(box(0).borderColor);
    expect(box(3).borderWidth).toEqual(box(0).borderWidth);
  });

  it('six digits sign in by themselves (P17) and keep the session in the Keychain', async () => {
    api({
      '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }),
      '/v1/auth/email/verify-code': () => ({
        body: { token: 'session-token-0000000000000000000009' },
      }),
    });
    await ask();
    await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), '482913');
    await settle();
    expect(await getSession()).toBe('session-token-0000000000000000000009');
    const verify = calls.filter((c) => c.path === '/v1/auth/email/verify-code');
    expect(verify).toHaveLength(1);
    expect(verify[0]!.body).toMatchObject({ email: 'kim@example.de', code: '482913' });
  });

  it('digits typed on an Arabic keyboard are converted, not dropped (P17)', async () => {
    api({
      '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }),
      '/v1/auth/email/verify-code': () => ({
        body: { token: 'session-token-0000000000000000000009' },
      }),
    });
    await ask();
    await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), '٤٨٢ ۹۱۳');
    await settle();
    expect(calls.find((c) => c.path === '/v1/auth/email/verify-code')!.body).toMatchObject({
      code: '482913',
    });
  });

  it('the e-mail field stays left-to-right whatever the keyboard (P16)', async () => {
    await show(<SignIn />);
    const style = StyleSheet.flatten(screen.getByLabelText(t('email')).props.style) as Record<
      string,
      unknown
    >;
    expect(style).toMatchObject({ writingDirection: 'ltr', textAlign: 'left' });
  });

  it('a wrong code says so; an expired one offers a new code', async () => {
    let answer: Route = () => ({ status: 400, body: { error: 'code_invalid' } });
    api({
      '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }),
      '/v1/auth/email/verify-code': (b) => answer(b),
    });
    await ask();
    await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), '000000');
    expect(await screen.findByText(t('codeInvalid'))).toBeTruthy();

    answer = () => ({ status: 400, body: { error: 'code_expired' } });
    await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), '111111');
    expect(await screen.findByText(t('codeExpired'))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(t('codeNew')));
    await waitFor(() =>
      expect(calls.filter((c) => c.path === '/v1/auth/email/request')).toHaveLength(2),
    );
  });

  it('after a failed „Konto sichern“ the sign-in starts with the address filled in', async () => {
    api({ '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }) });
    mockParams = { email: 'kim@example.de' };
    await show(<SignIn />);
    expect(screen.getByLabelText(t('email')).props.value).toBe('kim@example.de');
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    await screen.findByText(t('codeTitle'));
    expect(calls.find((c) => c.path === '/v1/auth/email/request')!.body).toMatchObject({
      email: 'kim@example.de',
    });
  });

  it('the sign-in intent (memory only) fills the address in, and a sign-in clears it', async () => {
    api({
      '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }),
      '/v1/auth/email/verify-code': () => ({
        body: { token: 'session-token-0000000000000000000009' },
      }),
    });
    setSignInIntent('kim@example.de');
    await show(<SignIn />);
    expect(screen.getByLabelText(t('email')).props.value).toBe('kim@example.de');
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    await screen.findByText(t('codeTitle'));
    await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), '482913');
    await settle();
    expect(await getSession()).toBe('session-token-0000000000000000000009');
    expect(peekSignInIntent()).toBeNull();
  });

  it('leaving the sign-in on purpose clears the sign-in intent', async () => {
    setSignInIntent('kim@example.de');
    await show(<SignIn />);
    await fireEvent.press(screen.getByTestId('to-signup'));
    expect(mockReplace).toHaveBeenCalledWith('/registrieren');
    expect(peekSignInIntent()).toBeNull();
  });

  it('leaving the sign-in on purpose also ends the restore after a sign-in (final review F4)', async () => {
    // `owned_elsewhere` → „Anmelden“ set it; „Neues Konto“ must not restore the other customer's
    // purchase into the new account (and end that customer's contract).
    await setFlag('restoreAfterSignIn', true);
    await show(<SignIn />);
    await fireEvent.press(screen.getByTestId('to-signup'));
    expect(mockReplace).toHaveBeenCalledWith('/registrieren');
    expect(peekFlag('restoreAfterSignIn')).toBe(false);
    expect(await getFlag('restoreAfterSignIn')).toBe(false);
  });

  it('too many tries say so (429), for the code request and the code alike', async () => {
    let request: Route = () => ({ status: 429, body: { error: 'rate_limited' } });
    api({
      '/v1/auth/email/request': (b) => request(b),
      '/v1/auth/email/verify-code': () => ({ status: 429, body: { error: 'rate_limited' } }),
    });
    await show(<SignIn />);
    await fireEvent.changeText(screen.getByLabelText(t('email')), 'kim@example.de');
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    expect(await screen.findByText(t('tooManyTries'))).toBeTruthy();
    request = () => ({ status: 202, body: { ok: true } });
    await fireEvent.press(screen.getByLabelText(t('sendCode')));
    await screen.findByText(t('codeTitle'));
    await fireEvent.changeText(screen.getByLabelText(t('codeLabel')), '482913');
    expect(await screen.findByText(t('tooManyTries'))).toBeTruthy();
  });

  it('„Code erneut senden“ waits 60 seconds', async () => {
    api({ '/v1/auth/email/request': () => ({ status: 202, body: { ok: true } }) });
    await ask();
    const resend = screen.getByLabelText(new RegExp(`^${t('codeResend')}`));
    expect(resend.props.accessibilityState.disabled).toBe(true);
  });
});

describe('the link from the bridge page (auth/callback)', () => {
  it('redeems the token once, even if the link arrives twice, then opens the app', async () => {
    api({
      '/v1/auth/email/verify-link': () => ({
        body: { token: 'session-token-0000000000000000000010' },
      }),
    });
    mockParams = { token: 'LinkToken_000000000000000000000000001' };
    // The same link arriving twice at once (cold start and the already running app).
    await show(
      <>
        <Callback />
        <Callback />
      </>,
    );
    await settle();
    expect(mockReplace).toHaveBeenCalledWith('/');
    expect(await getSession()).toBe('session-token-0000000000000000000010');
    expect(calls.filter((c) => c.path === '/v1/auth/email/verify-link')).toHaveLength(1);
  });

  it('a used or broken link explains itself and leads back to the code screen', async () => {
    api({
      '/v1/auth/email/verify-link': () => ({
        status: 401,
        body: { error: 'link_invalid_or_used' },
      }),
    });
    mockParams = { token: 'LinkToken_000000000000000000000000002' };
    await show(<Callback />);
    expect(await screen.findByText(t('linkInvalid'))).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(t('signInTitle')));
    expect(mockReplace).toHaveBeenCalledWith('/anmelden');
  });
});
