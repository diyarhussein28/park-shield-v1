import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { BrandTabBar, TAB_BAR_SPACE, barTop, contentClearance } from '@/components/tab-bar';
import Account from '@/app/(tabs)/konto';
import { setSession } from '@/lib/session';
import { StyleSheet } from 'react-native';
import { openAlertCount } from '@/lib/alerts-store';
import { isOpen } from '@/lib/open-alerts';
import { t } from '@/lib/i18n';
import type { AlertListItem } from '@/lib/types';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 20, left: 0, right: 0 }),
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn() }),
  useLocalSearchParams: () => ({}),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
}));
jest.mock('expo-linking', () => ({ useURL: () => null, getInitialURL: async () => null }));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ signOut: jest.fn(), requestLink: jest.fn(), consume: jest.fn() }),
  tokenFromLink: () => null,
}));
jest.mock('@/lib/lock', () => ({
  useLock: () => ({ enabled: false, lockAfterSeconds: 300, setEnabled: jest.fn() }),
}));
jest.mock('@/lib/profile', () => ({ useProfile: () => ({ data: null }) }));

const alert = (over: Partial<AlertListItem>): AlertListItem => ({
  id: 'a',
  type: { code: 'lights_on', de: 'Licht brennt noch', en: 'Lights are on' },
  severity: 'normal',
  status: 'delivered',
  isTest: false,
  createdAt: '2026-11-19T12:00:00Z',
  seenAt: null,
  acknowledged: false,
  acknowledgedBy: null,
  escalationStage: 'none',
  vehicle: { id: 'v', nickname: 'Blue' },
  photoCount: 0,
  chatStatus: null,
  senderBlocked: false,
  blockedUntil: null,
  ...over,
});

it('counts open alerts: not acknowledged, not closed („Erledigt“) and not expired', () => {
  const list = [
    alert({ id: '1' }),
    alert({ id: '2', seenAt: '2026-11-19T12:01:00Z' }),
    alert({ id: '3', acknowledged: true }),
    alert({ id: '4', status: 'expired' }),
    alert({ id: '5', resolved: true }),
  ];
  expect(openAlertCount(list)).toBe(2);
  expect(openAlertCount([])).toBe(0);
  // One meaning of „offen“: the store counts exactly what the Warnungen tab filters.
  expect(list.filter(isOpen).map((a) => a.id)).toEqual(['1', '2']);
});

const routes = ['index', 'alerts', 'fahrzeuge', 'konto'].map((name) => ({
  key: `${name}-k`,
  name,
}));
const props = (index = 0) => ({
  state: { index, routes },
  emitter: { emit: jest.fn(() => ({ defaultPrevented: false })) },
  navigateToTab: jest.fn(),
  insets: { top: 0, bottom: 20, left: 0, right: 0 },
});

describe('the tab bar', () => {
  it('shows four labelled tabs, the active one selected; a press switches by route key', async () => {
    const p = props(0);
    await render(<BrandTabBar {...p} />);
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(4);
    for (const label of [t('tabHome'), t('tabAlerts'), t('tabVehicles'), t('tabAccount')]) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(tabs[0]!.props.accessibilityState.selected).toBe(true);
    expect(tabs[2]!.props.accessibilityState.selected).toBe(false);
    await fireEvent.press(tabs[3]!);
    expect(p.emitter.emit).toHaveBeenCalledWith({
      type: 'tabPress',
      target: 'konto-k',
      canPreventDefault: true,
    });
    expect(p.navigateToTab).toHaveBeenCalledWith('konto-k');
  });

  it('labels stay on one line at large text sizes', async () => {
    await render(<BrandTabBar {...props()} />);
    const label = screen.getByText(t('tabVehicles'));
    expect(label.props.numberOfLines).toBe(1);
    expect(label.props.adjustsFontSizeToFit).toBe(true);
  });

  it('the tab bar floats as a rounded pill', async () => {
    const { toJSON } = await render(<BrandTabBar {...props()} />);
    const bar = toJSON() as unknown as { props: { accessibilityRole: string; style: never } };
    expect(bar.props.accessibilityRole).toBe('tablist');
    const style = StyleSheet.flatten(bar.props.style);
    expect(style.position).toBe('absolute');
    expect(style.borderRadius).toBe(35);
    expect(style.height).toBe(70);
    expect(style.left).toBe(14);
    expect(style.right).toBe(14);
    // Above the home indicator / navigation bar.
    expect(style.bottom).toBeGreaterThanOrEqual(20);
  });

  it('the active tab is a tinted pill and the badge is yellow', async () => {
    await render(<BrandTabBar {...props(1)} badges={{ alerts: 2 }} />);
    const tabs = screen.getAllByRole('tab');
    const on = StyleSheet.flatten(tabs[1]!.props.style);
    const off = StyleSheet.flatten(tabs[0]!.props.style);
    expect(on.backgroundColor).toBe('rgba(96,165,250,0.16)');
    expect(on.borderRadius).toBe(29);
    expect(off.backgroundColor).toBeUndefined();
    const badge = StyleSheet.flatten(screen.getByTestId('tab-badge').props.style);
    expect(badge.backgroundColor).toBe('#facc15');
  });

  it('the alerts badge shows the count, „99+“ above 99, nothing at 0', async () => {
    const { rerender } = await render(<BrandTabBar {...props()} badges={{ alerts: 3 }} />);
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getAllByRole('tab')[1]!.props.accessibilityLabel).toContain('3');
    await rerender(<BrandTabBar {...props()} badges={{ alerts: 120 }} />);
    expect(screen.getByText('99+')).toBeTruthy();
    await rerender(<BrandTabBar {...props()} badges={{ alerts: 0 }} />);
    expect(screen.queryByText('0')).toBeNull();
  });
});

it('push targets stay outside the tab group; the old overview is gone', () => {
  const app = join(__dirname, '../app');
  for (const route of [
    'alerts/[id].tsx',
    'chat/[id].tsx',
    'fahrzeug/[id].tsx',
    'app/alerts/[id].tsx',
  ]) {
    expect([route, existsSync(join(app, route))]).toEqual([route, true]);
    expect([route, existsSync(join(app, '(tabs)', route))]).toEqual([route, false]);
  }
  // Start · Warnungen · Fahrzeuge · Konto (owner decision 2026-11-20); „Mehr“ and „Verlauf“ merged.
  for (const tab of ['index.tsx', 'alerts.tsx', 'fahrzeuge.tsx', 'konto.tsx', '_layout.tsx']) {
    expect([tab, existsSync(join(app, '(tabs)', tab))]).toEqual([tab, true]);
  }
  expect(existsSync(join(app, '(tabs)', 'mehr.tsx'))).toBe(false);
  expect(existsSync(join(app, 'verlauf.tsx'))).toBe(false);
  expect(existsSync(join(app, 'uebersicht.tsx'))).toBe(false);
});

it('the last row of the Konto list can scroll above the bar', async () => {
  await setSession('session-token-0000000000000000000001');
  global.fetch = jest.fn(async () => ({ ok: true, status: 200, json: async () => ({}) })) as never;
  const { toJSON } = await render(<Account />);
  type N = { props?: Record<string, unknown>; children?: N[] | string[] | null } | string | null;
  const find = (n: N | N[]): N | null => {
    if (!n || typeof n === 'string') return null;
    if (Array.isArray(n)) return n.map(find).find(Boolean) ?? null;
    if (n.props?.contentContainerStyle) return n;
    return ((n.children ?? []) as N[]).map(find).find(Boolean) ?? null;
  };
  const scroll = find(toJSON());
  expect(scroll).toBeTruthy();
  const padding = StyleSheet.flatten(
    (scroll as { props: { contentContainerStyle: never } }).props.contentContainerStyle,
  ).paddingBottom;
  expect(padding).toBeGreaterThanOrEqual(TAB_BAR_SPACE);
});

it('content clears the bar by a visible gap at insets 0, 22 and 34', () => {
  for (const inset of [0, 22, 34]) {
    expect([inset, contentClearance(inset) >= 12]).toEqual([inset, true]);
    expect([inset, barTop(inset) > 0]).toEqual([inset, true]);
  }
});

it('every tab screen scrolls to the bottom edge, with the tab-bar space and the bottom inset in its content', () => {
  // Simulator screen test 2026-12-20 (D2): a bottom safe-area edge around a scroll view cut the
  // content off in a hard line above the home indicator. The scroll view runs to the edge; the inset
  // is in the content's bottom padding (scrollEndPadding), with the floating tab bar's space.
  // Fahrzeuge has its own large title since the redesign (frame 5.1), like Warnungen.
  for (const f of ['index', 'alerts', 'fahrzeuge', 'konto']) {
    const src = readFileSync(join(__dirname, '../app/(tabs)', `${f}.tsx`), 'utf8');
    expect([f, /scrollEndPadding\(insets\.bottom, \{[^}]*tabBar: true/.test(src)]).toEqual([
      f,
      true,
    ]);
    expect([f, /edges=\{\[[^\]]*'bottom'/.test(src)]).toEqual([f, false]);
  }
  const ui = readFileSync(join(__dirname, '../components/ui.tsx'), 'utf8');
  expect(ui).toContain('scrollEndPadding(insets.bottom, { tabBar })');
  // A screen that does not scroll keeps the bottom safe area.
  expect(ui).toMatch(/edges=\{\['bottom', 'left', 'right'\]\}/);
});
