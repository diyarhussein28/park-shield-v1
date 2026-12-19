import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Welcome from '@/app/willkommen';
import { track } from '@/lib/funnel';
import { t } from '@/lib/i18n';
import { getFlag } from '@/lib/prefs';

/** Redesign 2027, Task 10: three photo slides (frames 1.1 to 1.3), one headline and one line each. */
const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockDemo = true;
const mockStart = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: jest.fn() }),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/funnel', () => ({ track: jest.fn() }));
jest.mock('@/lib/ad-measurement', () => ({ HAS_ANALYTICS: true }));
jest.mock('@/lib/demo-mode', () => ({
  startDemo: () => mockStart(),
  useDemoEnabled: () => mockDemo,
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockDemo = true;
});

const next = async () => fireEvent.press(screen.getByTestId('ob-next'));

describe('welcome slides', () => {
  it('has three slides with one headline and one line each', async () => {
    await render(<Welcome />);
    expect(screen.getByLabelText(t('obPage', { n: 1, total: 3 }))).toBeTruthy();
    for (const n of [1, 2, 3] as const) {
      // Headline and line are in the tree (pages are only hidden from VoiceOver, not removed).
      expect(screen.getByText(t(`ob${n}Text`), { hidden: true })).toBeTruthy();
      const title = t(`ob${n}Title`);
      const hl = t(`ob${n}Hl`);
      expect(title).toContain(hl);
      expect(screen.getByText(hl, { hidden: true })).toBeTruthy();
    }
    expect(screen.queryByText(t('ob4Title', { price: '19,99 €' }), { hidden: true })).toBeNull();
    expect(screen.queryByTestId('ob-steps')).toBeNull();
    await next();
    await next();
    expect(screen.getByLabelText(t('obPage', { n: 3, total: 3 }))).toBeTruthy();
    expect(screen.queryByTestId('ob-next')).toBeNull();
  });

  it('offers the demo on every slide and Datenschutz-Einstellungen on the last', async () => {
    await render(<Welcome />);
    for (let i = 0; i < 3; i++) {
      expect(screen.getByTestId('ob-demo')).toBeTruthy();
      if (i === 2) expect(screen.getByTestId('measure-link')).toBeTruthy();
      else expect(screen.queryByTestId('measure-link')).toBeNull();
      if (i < 2) await next();
    }
    await fireEvent.press(screen.getByTestId('measure-link'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/messung', params: { from: 'link' } });
    await fireEvent.press(screen.getByTestId('ob-demo'));
    expect(mockStart).toHaveBeenCalled();
    expect(mockReplace).toHaveBeenCalledWith('/');
  });

  it('hides the demo while it is switched off', async () => {
    mockDemo = false;
    await render(<Welcome />);
    expect(screen.queryByTestId('ob-demo')).toBeNull();
  });

  it('„Mein Auto schützen“ goes to the sign-up, „Ich habe schon ein Konto“ to the sign-in', async () => {
    await render(<Welcome />);
    await next();
    await next();
    expect(screen.getByText(t('obStart'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('ob-start'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/registrieren'));
    expect(await getFlag('onboarded')).toBe(true);
    await fireEvent.press(screen.getByTestId('ob-signin'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/anmelden'));
  });

  it('„Überspringen“ jumps to the last slide', async () => {
    await render(<Welcome />);
    // Slide 1 offers „Anmelden“ at the top (frame 1.1), slides 2 and 3 „Überspringen“.
    await fireEvent.press(screen.getByTestId('ob-top-signin'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/anmelden'));
    await next();
    await fireEvent.press(screen.getByTestId('ob-skip'));
    expect(screen.getByLabelText(t('obPage', { n: 3, total: 3 }))).toBeTruthy();
    expect(screen.queryByTestId('ob-skip')).toBeNull();
  });

  it('counts welcome_1 to welcome_3', async () => {
    await render(<Welcome />);
    await next();
    await next();
    expect((track as jest.Mock).mock.calls.map((c) => c[0])).toEqual([
      'welcome_1',
      'welcome_2',
      'welcome_3',
    ]);
  });
});
