import { StyleSheet } from 'react-native';
import * as RN from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { dark } from '@/theme/tokens';
import type { AlertListItem } from '@/lib/types';
import { AlertCard } from './alert-card';

const alert = (code: string, over: Partial<AlertListItem> = {}): AlertListItem => ({
  id: 'a1',
  type: { code, de: 'Eigene Nachricht', en: 'Custom message' },
  severity: 'info',
  status: 'delivered',
  isTest: true,
  createdAt: new Date().toISOString(),
  seenAt: null,
  acknowledged: false,
  acknowledgedBy: null,
  escalationStage: 'none',
  vehicle: { id: 'v1', nickname: 'Blue' },
  photoCount: 0,
  chatStatus: null,
  senderBlocked: false,
  blockedUntil: null,
  ...over,
});

const bg = (testID: string) =>
  StyleSheet.flatten(screen.getByTestId(testID, { includeHiddenElements: true }).props.style)
    ?.backgroundColor;

it('keeps the dark colours when the system is in light mode (the group draws the glass)', async () => {
  const spy = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
  await render(<AlertCard alert={alert('blocking')} onPress={() => {}} />);
  expect(StyleSheet.flatten(screen.getByText('Eigene Nachricht').props.style).color).toBe(dark.fg);
  expect(bg('alert-card-a1')).toBeUndefined();
  spy.mockRestore();
});

it('the icon tile is yellow while open, red when urgent and open, blue once answered', async () => {
  await render(<AlertCard alert={alert('lights_on', { isTest: false })} onPress={() => {}} />);
  expect(bg('alert-tile-a1')).toBe('rgba(250,204,21,0.14)');
  await render(
    <AlertCard
      alert={alert('blocking', { isTest: false, severity: 'urgent' })}
      onPress={() => {}}
    />,
  );
  expect(bg('alert-tile-a1')).toBe('rgba(248,113,113,0.14)');
  await render(
    <AlertCard
      alert={alert('blocking', { isTest: false, acknowledged: true })}
      onPress={() => {}}
    />,
  );
  expect(bg('alert-tile-a1')).toBe('rgba(96,165,250,0.14)');
});
