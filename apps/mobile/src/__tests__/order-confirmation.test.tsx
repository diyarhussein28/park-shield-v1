import { fireEvent, render, screen } from '@testing-library/react-native';
import type * as ReactModule from 'react';
import { t } from '@/lib/i18n';
import { OrderConfirmation, orderRef } from '@/components/order-confirmation';
import OrderPlaced from '@/app/fahrzeug/bestellt';

/** 2026-11-29: a real confirmation screen after a sticker order (free and paid) and a paid new code. */
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useRouter: () => ({ back: mockBack, push: jest.fn(), replace: jest.fn() }),
  useFocusEffect: (cb: () => void) => {
    const { useEffect } = jest.requireActual<typeof ReactModule>('react');
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useEffect(cb, []);
  },
  Stack: { Screen: () => null },
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const address = {
  name: 'Kim Muster',
  line1: 'Musterweg 1',
  postalCode: '51371',
  city: 'Leverkusen',
  country: 'DE' as const,
};

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

it('the short order number is the first 8 characters of the id, upper case', () => {
  expect(orderRef('7c2e1f40-5b6a-4d3e-9f10-2a3b4c5d6e7f')).toBe('7C2E1F40');
});

it('free sticker: title, number, „Kostenlos“, address and the step in progress', async () => {
  await render(<OrderConfirmation order={{ id: '7c2e1f40-5b6a-4d3e', address }} />);
  expect(screen.getByText(t('orderDoneTitle'))).toBeTruthy();
  expect(screen.getByTestId('order-ref')).toHaveTextContent('#7C2E1F40');
  expect(screen.getByTestId('order-paid')).toHaveTextContent(t('orderFree'));
  expect(screen.getByTestId('order-address')).toHaveTextContent(/Kim Muster/);
  expect(screen.getByTestId('order-address')).toHaveTextContent(/51371 Leverkusen/);
  expect(screen.getByText(t('orderInProgress'))).toBeTruthy();
  expect(screen.getByText(t('orderStepShip'))).toBeTruthy();
});

it('paid new code: the amount and the new-code text', async () => {
  await render(
    <OrderConfirmation order={{ id: 'abcd1234ef', address, paidCents: 300, newCode: true }} />,
  );
  expect(screen.getByTestId('order-paid')).toHaveTextContent(/3,00\s?€|€3\.00/);
  expect(screen.getByText(t('orderDoneTextNewCode'))).toBeTruthy();
});

it('the screen after a paid print reads its params and „Fertig“ goes back', async () => {
  mockParams = {
    orderId: 'abcd1234ef',
    name: 'Kim Muster',
    line1: 'Musterweg 1',
    line2: '',
    postalCode: '51371',
    city: 'Leverkusen',
    paidCents: '300',
  };
  await render(<OrderPlaced />);
  expect(screen.getByTestId('order-ref')).toHaveTextContent('#ABCD1234');
  expect(screen.getByTestId('order-paid')).not.toHaveTextContent(t('orderFree'));
  await fireEvent.press(screen.getByTestId('order-done'));
  expect(mockBack).toHaveBeenCalled();
});
