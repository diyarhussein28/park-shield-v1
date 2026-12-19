import { StyleSheet } from 'react-native';
import * as RN from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { dark } from '@/theme/tokens';
import type { AlertListItem } from '@/lib/types';
import { AlertCard } from './alert-card';

const alert = (code: string): AlertListItem => ({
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
});

it('keeps the dark card colours when the system is in light mode', async () => {
  const spy = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
  await render(<AlertCard alert={alert('blocking')} onPress={() => {}} />);
  const card = screen.getByTestId('alert-card-a1');
  expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe(dark.surface);
  spy.mockRestore();
});

it('uses the dark purple for custom messages in light mode', async () => {
  const spy = jest.spyOn(RN, 'useColorScheme').mockReturnValue('light');
  await render(<AlertCard alert={alert('custom')} onPress={() => {}} />);
  const card = screen.getByTestId('alert-card-a1');
  expect(StyleSheet.flatten(card.props.style).backgroundColor).toBe('#1c1631');
  spy.mockRestore();
});
