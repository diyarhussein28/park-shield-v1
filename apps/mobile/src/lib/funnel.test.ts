import { resetFunnelForTests, track } from './funnel';

const flush = () => new Promise((r) => setTimeout(r, 0));
let fetchMock: jest.Mock;

beforeEach(() => {
  resetFunnelForTests();
  fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 204 });
  global.fetch = fetchMock as unknown as typeof fetch;
});

test('sends a step once per install, also across a restart of the app', async () => {
  track('paywall_view');
  track('paywall_view');
  await flush();
  await flush();
  track('paywall_view');
  await flush();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  resetFunnelForTests(); // a new run reads the sent steps back from the device
  track('paywall_view');
  await flush();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('sends only the step, the platform and the app version, without a session', async () => {
  track('register_open');
  await flush();
  const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
  expect(url).toMatch(/\/v1\/app\/funnel$/);
  expect(init.headers).toEqual({ 'content-type': 'application/json' });
  expect(JSON.parse(String(init.body))).toEqual({
    step: 'register_open',
    platform: expect.stringMatching(/^(ios|android)$/),
    appVersion: expect.stringMatching(/^\d+\.\d+\.\d+$/),
  });
});

test('a failed request is swallowed and tried again on the next call', async () => {
  fetchMock.mockRejectedValueOnce(new Error('offline'));
  track('welcome_1');
  await flush();
  fetchMock.mockResolvedValueOnce({ ok: false, status: 429 });
  track('welcome_1');
  await flush();
  track('welcome_1');
  await flush();
  track('welcome_1');
  await flush();
  expect(fetchMock).toHaveBeenCalledTimes(3);
});
