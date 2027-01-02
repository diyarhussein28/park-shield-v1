import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  fetchSignupMode,
  payFirstActive,
  resetSignupModeForTests,
  SIGNUP_MODE_TIMEOUT_MS,
  useSignupMode,
} from './pay-first';
import { clearSession, setSession } from './session';

const answer = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: async () => body } as Response);

beforeEach(async () => {
  resetSignupModeForTests();
  await clearSession();
});

/** An answer without the trial flags (an older server): off. */
const NO_TRIAL = { monthlyEnabled: false, trialEnabled: false };

describe('signup mode (pay first, plan decision 5)', () => {
  it('reads the switch and the coupon flag from the API, without a session', async () => {
    await setSession('session-token-0000000000000000000001');
    global.fetch = jest.fn(() => answer({ payFirst: true, couponsEnabled: true }));
    expect(await fetchSignupMode()).toEqual({ payFirst: true, couponsEnabled: true, ...NO_TRIAL });
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.test/v1/app/signup-mode');
    expect(init.method ?? 'GET').toBe('GET');
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it('every failure means e-mail first: 404, a network error, an odd answer', async () => {
    global.fetch = jest.fn(() => answer({ error: 'not_found' }, 404));
    expect(await fetchSignupMode()).toEqual({
      payFirst: false,
      couponsEnabled: false,
      ...NO_TRIAL,
    });
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    expect(await fetchSignupMode()).toEqual({
      payFirst: false,
      couponsEnabled: false,
      ...NO_TRIAL,
    });
    global.fetch = jest.fn(() => answer({ payFirst: 'yes', couponsEnabled: 1 }));
    expect(await fetchSignupMode()).toEqual({
      payFirst: false,
      couponsEnabled: false,
      ...NO_TRIAL,
    });
    global.fetch = jest.fn(() => answer(null));
    expect(await fetchSignupMode()).toEqual({
      payFirst: false,
      couponsEnabled: false,
      ...NO_TRIAL,
    });
  });

  it('pay first needs the switch and store billing', () => {
    expect(payFirstActive({ payFirst: true }, false)).toBe(false);
    expect(payFirstActive({ payFirst: true }, true)).toBe(true);
    expect(payFirstActive({ payFirst: false }, true)).toBe(false);
    expect(payFirstActive(undefined, true)).toBe(false);
  });

  it('the hook is undefined until the answer, then keeps it for the run', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    global.fetch = jest.fn(async () => {
      await gate;
      return answer({ payFirst: true, couponsEnabled: false });
    });
    const first = await renderHook(() => useSignupMode());
    expect(first.result.current).toBeUndefined();
    await act(async () => release());
    await waitFor(() =>
      expect(first.result.current).toEqual({ payFirst: true, couponsEnabled: false, ...NO_TRIAL }),
    );
    await act(async () => first.unmount());
    const second = await renderHook(() => useSignupMode());
    expect(second.result.current).toEqual({ payFirst: true, couponsEnabled: false, ...NO_TRIAL });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('asks only while enabled, and takes an answer another screen got meanwhile', async () => {
    global.fetch = jest.fn(() => answer({ payFirst: true, couponsEnabled: true }));
    // Not needed here (e.g. a full session, a build without store billing): no request at all.
    const idle = await renderHook(({ on }: { on: boolean }) => useSignupMode({ enabled: on }), {
      initialProps: { on: false },
    });
    await act(async () => undefined);
    expect(idle.result.current).toBeUndefined();
    expect(global.fetch).not.toHaveBeenCalled();
    // Another screen reads the mode meanwhile.
    const other = await renderHook(() => useSignupMode());
    await waitFor(() =>
      expect(other.result.current).toEqual({ payFirst: true, couponsEnabled: true, ...NO_TRIAL }),
    );
    // Now needed (signed out): the answer of this run, at once and without a second request.
    await idle.rerender({ on: true });
    await waitFor(() =>
      expect(idle.result.current).toEqual({ payFirst: true, couponsEnabled: true, ...NO_TRIAL }),
    );
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('an answer that never comes counts as e-mail first after a few seconds', async () => {
    jest.useFakeTimers();
    try {
      // Never answers (and ignores the abort, like a stuck connection).
      const fetchMock = jest.fn(
        (_url: string, _init?: RequestInit) => new Promise<Response>(() => undefined),
      );
      global.fetch = fetchMock as unknown as typeof fetch;
      const { result } = await renderHook(() => useSignupMode());
      expect(result.current).toBeUndefined();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(SIGNUP_MODE_TIMEOUT_MS + 10);
      });
      expect(result.current).toEqual({ payFirst: false, couponsEnabled: false, ...NO_TRIAL });
      const init = fetchMock.mock.calls[0]![1]!;
      expect(init.signal?.aborted).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('a failed read is not kept: the next screen asks again', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const first = await renderHook(() => useSignupMode());
    await waitFor(() =>
      expect(first.result.current).toEqual({ payFirst: false, couponsEnabled: false, ...NO_TRIAL }),
    );
    await act(async () => first.unmount());
    global.fetch = jest.fn(() => answer({ payFirst: true, couponsEnabled: true }));
    const second = await renderHook(() => useSignupMode());
    await waitFor(() =>
      expect(second.result.current).toEqual({ payFirst: true, couponsEnabled: true, ...NO_TRIAL }),
    );
  });
});
