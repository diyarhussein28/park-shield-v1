import { act, renderHook, waitFor } from '@testing-library/react-native';
import {
  fetchSignupMode,
  payFirstActive,
  resetSignupModeForTests,
  useSignupMode,
} from './pay-first';
import { clearSession, setSession } from './session';

const answer = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 300, status, json: async () => body } as Response);

beforeEach(async () => {
  resetSignupModeForTests();
  await clearSession();
});

describe('signup mode (pay first, plan decision 5)', () => {
  it('reads the switch and the coupon flag from the API, without a session', async () => {
    await setSession('session-token-0000000000000000000001');
    global.fetch = jest.fn(() => answer({ payFirst: true, couponsEnabled: true }));
    expect(await fetchSignupMode()).toEqual({ payFirst: true, couponsEnabled: true });
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.test/v1/app/signup-mode');
    expect(init.method ?? 'GET').toBe('GET');
    expect((init.headers as Record<string, string>).authorization).toBeUndefined();
  });

  it('every failure means e-mail first: 404, a network error, an odd answer', async () => {
    global.fetch = jest.fn(() => answer({ error: 'not_found' }, 404));
    expect(await fetchSignupMode()).toEqual({ payFirst: false, couponsEnabled: false });
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    expect(await fetchSignupMode()).toEqual({ payFirst: false, couponsEnabled: false });
    global.fetch = jest.fn(() => answer({ payFirst: 'yes', couponsEnabled: 1 }));
    expect(await fetchSignupMode()).toEqual({ payFirst: false, couponsEnabled: false });
    global.fetch = jest.fn(() => answer(null));
    expect(await fetchSignupMode()).toEqual({ payFirst: false, couponsEnabled: false });
  });

  it('pay first needs the switch and store billing', () => {
    expect(payFirstActive({ payFirst: true, couponsEnabled: false }, false)).toBe(false);
    expect(payFirstActive({ payFirst: true, couponsEnabled: true }, true)).toBe(true);
    expect(payFirstActive({ payFirst: false, couponsEnabled: true }, true)).toBe(false);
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
      expect(first.result.current).toEqual({ payFirst: true, couponsEnabled: false }),
    );
    await act(async () => first.unmount());
    const second = await renderHook(() => useSignupMode());
    expect(second.result.current).toEqual({ payFirst: true, couponsEnabled: false });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('a failed read is not kept: the next screen asks again', async () => {
    global.fetch = jest.fn(() => Promise.reject(new Error('offline')));
    const first = await renderHook(() => useSignupMode());
    await waitFor(() =>
      expect(first.result.current).toEqual({ payFirst: false, couponsEnabled: false }),
    );
    await act(async () => first.unmount());
    global.fetch = jest.fn(() => answer({ payFirst: true, couponsEnabled: true }));
    const second = await renderHook(() => useSignupMode());
    await waitFor(() =>
      expect(second.result.current).toEqual({ payFirst: true, couponsEnabled: true }),
    );
  });
});
