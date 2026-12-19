/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/consistent-type-imports -- isolateModules needs require */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

/** Files in the app's own storage, kept across module reloads like on a phone across app starts. */
const mockFiles = new Map<string, string>();
jest.mock('expo-file-system', () => {
  class File {
    mockKey: string;
    constructor(_dir: unknown, mockName: string) {
      this.mockKey = mockName;
    }
    get exists() {
      return mockFiles.has(this.mockKey);
    }
    create() {
      mockFiles.set(this.mockKey, '');
    }
    textSync() {
      return mockFiles.get(this.mockKey) ?? '';
    }
    writeSync(s: string) {
      mockFiles.set(this.mockKey, s);
    }
  }
  return { File, Paths: { document: 'document' } };
});

const mockAnalytics = {
  getAnalytics: jest.fn(() => 'analytics'),
  setConsent: jest.fn(async () => undefined),
  setAnalyticsCollectionEnabled: jest.fn(async () => undefined),
  resetAnalyticsData: jest.fn(async () => undefined),
  logEvent: jest.fn(async () => undefined),
  setUserId: jest.fn(async () => undefined),
};
jest.mock('@react-native-firebase/analytics', () => mockAnalytics, { virtual: true });

const mockTrack = jest.fn();
jest.mock('./funnel', () => ({ track: (...a: unknown[]) => mockTrack(...a) }));

const mockConfig = { firebase: true };
jest.mock('./config', () => ({
  get HAS_FIREBASE() {
    return mockConfig.firebase;
  },
}));

type Mod = typeof import('./ad-measurement');

/** Loads the module as a fresh app start on the given device. */
function load(o: { os?: 'ios' | 'android'; firebase?: boolean; native?: boolean } = {}): Mod {
  mockConfig.firebase = o.firebase ?? true;
  const native = o.native ?? true;
  let m!: Mod;
  jest.isolateModules(() => {
    // the module sees the react-native of its own registry
    const rn = require('react-native') as typeof import('react-native');
    rn.Platform.OS = o.os ?? 'ios';
    jest
      .spyOn(rn.TurboModuleRegistry, 'get')
      .mockImplementation((name: string) =>
        native && /Analytics/.test(name) ? ({} as never) : null,
      );
    m = require('./ad-measurement') as Mod;
  });
  return m;
}

beforeEach(() => {
  mockFiles.clear();
  jest.clearAllMocks();
});

test('granted on iOS sets consent then enables collection, and sends no event', async () => {
  const m = load();
  expect(m.HAS_ANALYTICS).toBe(true);
  await m.setAdChoice('granted');
  expect(mockAnalytics.setConsent).toHaveBeenCalledWith('analytics', {
    analytics_storage: true,
    ad_storage: true,
    ad_user_data: true,
    ad_personalization: false,
  });
  expect(mockAnalytics.setAnalyticsCollectionEnabled).toHaveBeenCalledWith('analytics', true);
  expect(mockAnalytics.setConsent.mock.invocationCallOrder[0]).toBeLessThan(
    mockAnalytics.setAnalyticsCollectionEnabled.mock.invocationCallOrder[0]!,
  );
  expect(mockAnalytics.logEvent).not.toHaveBeenCalled();
  expect(mockAnalytics.setUserId).not.toHaveBeenCalled();
  expect(mockTrack).toHaveBeenCalledWith('measure_yes');
});

test('denied disables collection, denies every consent and resets the analytics data', async () => {
  const m = load();
  await m.setAdChoice('denied');
  expect(mockAnalytics.setAnalyticsCollectionEnabled).toHaveBeenCalledWith('analytics', false);
  expect(mockAnalytics.setConsent).toHaveBeenCalledWith('analytics', {
    analytics_storage: false,
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
  });
  expect(mockAnalytics.resetAnalyticsData).toHaveBeenCalledWith('analytics');
  expect(mockTrack).toHaveBeenCalledWith('measure_no');
});

test('the choice survives a restart and is unknown until it was read', async () => {
  await load().setAdChoice('granted');
  await load().setAdChoice('denied'); // changed later from Konto → Daten
  const m = load();
  expect(m.peekAdChoice()).toBeNull();
  expect(await m.getAdChoice()).toBe('denied');
  expect(m.peekAdChoice()).toBe('denied');
  expect(mockAnalytics.setAnalyticsCollectionEnabled).toHaveBeenLastCalledWith('analytics', false);
});

test('a fresh install has no choice', async () => {
  const m = load();
  expect(await m.getAdChoice()).toBeUndefined();
  expect(m.peekAdChoice()).toBeUndefined();
});

test.each([
  ['a build without the native module', { native: false }],
  ['a build without Firebase', { firebase: false }],
  ['Android', { os: 'android' as const }],
])('%s: stores the choice, never touches Firebase or the counter', async (_name, opts) => {
  const m = load(opts);
  expect(m.HAS_ANALYTICS).toBe(false);
  await expect(m.setAdChoice('granted')).resolves.toBeUndefined();
  expect(await m.getAdChoice()).toBe('granted');
  for (const fn of Object.values(mockAnalytics)) expect(fn).not.toHaveBeenCalled();
  expect(mockTrack).not.toHaveBeenCalled();
});

test('offline or a Firebase error: the choice is stored and nothing throws', async () => {
  mockTrack.mockImplementationOnce(() => {
    throw new Error('offline');
  });
  mockAnalytics.setConsent.mockRejectedValueOnce(new Error('native error'));
  const m = load();
  await expect(m.setAdChoice('granted')).resolves.toBeUndefined();
  expect(await load().getAdChoice()).toBe('granted');
});

test('asks only on a fresh iOS install before anyone signed in or saw the slides', () => {
  const { shouldAskAdMeasurement: ask } = load();
  const fresh = { hasAnalytics: true, choice: undefined, signedIn: false, onboarded: false };
  expect(ask(fresh)).toBe(true);
  expect(ask({ ...fresh, hasAnalytics: false })).toBe(false);
  expect(ask({ ...fresh, choice: null })).toBe(false); // not read yet
  expect(ask({ ...fresh, choice: 'denied' })).toBe(false);
  expect(ask({ ...fresh, choice: 'granted' })).toBe(false);
  expect(ask({ ...fresh, signedIn: true })).toBe(false);
  expect(ask({ ...fresh, onboarded: true })).toBe(false);
});

/** Every source file of the app (tests excluded). */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === '__tests__' ? [] : sources(p);
    return /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

test('only this module reaches Firebase Analytics, and it sends no user id, property or other event', () => {
  const own = join(__dirname, 'ad-measurement.ts');
  const offenders = sources(join(__dirname, '..')).filter(
    (f) => f !== own && readFileSync(f, 'utf8').includes('@react-native-firebase/analytics'),
  );
  const code = readFileSync(own, 'utf8');
  if (/\bsetUserId\b|\bsetUserPropert|\bsetDefaultEventParameters\b/.test(code))
    offenders.push(own);
  for (const call of code.match(/\blogEvent\s*\([^)]*\)/g) ?? [])
    if (!/^logEvent\(\s*analytics\s*,\s*'ad_consent'\s*\)$/.test(call)) offenders.push(call);
  expect(offenders).toEqual([]);
});

test('syncAdChoice counts a choice made offline again on the next start and re-applies it', async () => {
  await load().setAdChoice('granted');
  jest.clearAllMocks();
  const m = load();
  await m.getAdChoice();
  await m.syncAdChoice();
  expect(mockTrack).toHaveBeenCalledWith('measure_yes'); // the funnel sends a step once, so this is safe
  expect(mockAnalytics.setAnalyticsCollectionEnabled).toHaveBeenCalledWith('analytics', true);
});

test('a withdrawal that did not reach Firebase is applied on the next start, without a second reset', async () => {
  mockAnalytics.setAnalyticsCollectionEnabled.mockRejectedValueOnce(new Error('app killed'));
  await load().setAdChoice('denied');
  jest.clearAllMocks();
  const m = load();
  await m.getAdChoice();
  await m.syncAdChoice();
  expect(mockAnalytics.setAnalyticsCollectionEnabled).toHaveBeenCalledWith('analytics', false);
  expect(mockAnalytics.setConsent).toHaveBeenCalledWith('analytics', {
    analytics_storage: false,
    ad_storage: false,
    ad_user_data: false,
    ad_personalization: false,
  });
  expect(mockAnalytics.resetAnalyticsData).not.toHaveBeenCalled();
  expect(mockTrack).toHaveBeenCalledWith('measure_no');
});

test('syncAdChoice does nothing without a stored choice or without analytics', async () => {
  const fresh = load();
  await fresh.getAdChoice();
  await fresh.syncAdChoice();
  await load({ os: 'android' }).setAdChoice('granted');
  const android = load({ os: 'android' });
  await android.getAdChoice();
  await android.syncAdChoice();
  for (const fn of Object.values(mockAnalytics)) expect(fn).not.toHaveBeenCalled();
  expect(mockTrack).not.toHaveBeenCalled();
});
