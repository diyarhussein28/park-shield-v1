import { useState } from 'react';
import { AppState } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { StatusSheet } from '@/components/be-right-back';
import { LockCodeSheet } from '@/components/lock-code';

/**
 * A React Native modal opens its own native window, above the app lock's screen. The bottom sheets of
 * the vehicle screens („Code sperren?“, „Bin gleich zurück“) therefore close when the app goes to the
 * background and never show while the lock is on — like the alert's photo viewer, but without the
 * notification pass (only an alert opened from its notification may show while locked).
 */

jest.mock('expo-router', () => ({ useFocusEffect: () => undefined }));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
}));
const mockLock: { value: { locked: boolean; pass: string | null } | null } = { value: null };
jest.mock('@/lib/lock', () => ({ useOptionalLock: () => mockLock.value }));

const V = '5b0c2a7e-3d4f-4a1b-9c8d-7e6f5a4b3c2d';

function RevokeHost() {
  const [open, setOpen] = useState(true);
  return (
    <LockCodeSheet
      visible={open}
      vehicleId={V}
      shipPriceCents={300}
      cooldownDays={10}
      onClose={() => setOpen(false)}
      onRevoked={() => setOpen(false)}
    />
  );
}

function StatusHost() {
  const [open, setOpen] = useState(true);
  return (
    <StatusSheet
      visible={open}
      vehicleId={V}
      onClose={() => setOpen(false)}
      onActivated={() => setOpen(false)}
    />
  );
}

const sheets = [
  { name: '„Code sperren?“', Host: RevokeHost, id: 'revoke-sheet' },
  { name: '„Bin gleich zurück“', Host: StatusHost, id: 'brb-sheet' },
];

beforeEach(() => {
  mockLock.value = null;
});

describe.each(sheets)('the $name sheet and the app lock', ({ Host, id }) => {
  it('closes when the app goes to the background', async () => {
    const handlers: ((s: string) => void)[] = [];
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation((_e, h) => {
      handlers.push(h as (s: string) => void);
      return { remove: jest.fn() } as unknown as ReturnType<typeof AppState.addEventListener>;
    });
    try {
      await render(<Host />);
      expect(screen.getByTestId(id)).toBeTruthy();
      // „inactive“ (a system sheet or the app switcher over the app) changes nothing.
      await act(async () => handlers.forEach((h) => h('inactive')));
      expect(screen.getByTestId(id)).toBeTruthy();
      await act(async () => handlers.forEach((h) => h('background')));
      expect(screen.queryByTestId(id)).toBeNull();
    } finally {
      // React Native's jest set-up mocks AppState itself: keep a listener that can be removed.
      spy.mockImplementation(
        () => ({ remove: jest.fn() }) as unknown as ReturnType<typeof AppState.addEventListener>,
      );
    }
  });

  it('never shows while the lock is on, whatever alert has the notification pass', async () => {
    await render(<Host />);
    expect(screen.getByTestId(id)).toBeTruthy();
    mockLock.value = { locked: true, pass: null };
    await screen.rerender(<Host />);
    expect(screen.queryByTestId(id)).toBeNull();
    // The pass belongs to an alert; the vehicle screens never show while locked.
    mockLock.value = { locked: true, pass: V };
    await screen.rerender(<Host />);
    expect(screen.queryByTestId(id)).toBeNull();
    // Unlocked again: the sheet the owner left open is there again.
    mockLock.value = { locked: false, pass: null };
    await screen.rerender(<Host />);
    expect(screen.getByTestId(id)).toBeTruthy();
  });
});
