import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import SignIn from '@/app/anmelden';
import DataScreen from '@/app/daten';
import Measure from '@/app/messung';
import Welcome from '@/app/willkommen';
import { WEBSITE_URL } from '@/lib/config';
import { messages, t } from '@/lib/i18n';
import { pt } from '@/lib/portal-i18n';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, back: mockBack }),
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (cb: () => void) =>
    (require('react') as typeof import('react')).useEffect(cb, [cb]),
  Stack: { Screen: () => null },
}));
jest.mock('@/lib/api', () => ({
  api: async () => ({ welcomeLetter: false }),
  ApiError: class ApiError extends Error {},
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: unknown }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));
jest.mock('@/lib/auth', () => ({
  useAuth: () => ({ signedIn: false, consume: jest.fn(), signOut: jest.fn() }),
  tokenFromLink: () => null,
}));

let mockHas = true;
let mockChoice: 'granted' | 'denied' | undefined;
const mockSetAdChoice = jest.fn(async (c: 'granted' | 'denied') => {
  mockChoice = c;
});
jest.mock('@/lib/ad-measurement', () => ({
  get HAS_ANALYTICS() {
    return mockHas;
  },
  getAdChoice: async () => mockChoice,
  peekAdChoice: () => mockChoice,
  setAdChoice: (c: 'granted' | 'denied') => mockSetAdChoice(c),
}));

const mockOpen = jest.fn(async (_url: string) => undefined);
jest.mock('@/lib/portal', () => ({
  ...jest.requireActual('@/lib/portal'),
  openInBrowser: (url: string) => mockOpen(url),
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockHas = true;
  mockChoice = undefined;
});

describe('consent screen /messung (2026-12-19)', () => {
  it('asks with two equal buttons and no pre-selection', async () => {
    await render(<Measure />);
    expect(screen.getByText(t('measureTitle'))).toBeTruthy();
    expect(screen.getByText(t('measureText'))).toBeTruthy();
    const yes = screen.getByTestId('measure-yes');
    const no = screen.getByTestId('measure-no');
    expect(StyleSheet.flatten(yes.props.style)).toEqual(StyleSheet.flatten(no.props.style));
    expect(screen.getByText(t('measureYes'))).toBeTruthy();
    expect(screen.getByText(t('measureNo'))).toBeTruthy();
    expect(mockSetAdChoice).not.toHaveBeenCalled();
  });

  it('both consent answers look and weigh the same', async () => {
    await render(<Measure />);
    const yes = screen.getByTestId('measure-yes');
    const no = screen.getByTestId('measure-no');
    // Same box, same text style, same size; neither is filled or pre-selected.
    expect(StyleSheet.flatten(yes.props.style)).toEqual(StyleSheet.flatten(no.props.style));
    const label = (key: 'measureYes' | 'measureNo') =>
      StyleSheet.flatten(screen.getByText(t(key)).props.style);
    expect(label('measureYes')).toEqual(label('measureNo'));
    expect(yes.props.accessibilityState?.selected).toBeFalsy();
    expect(no.props.accessibilityState?.selected).toBeFalsy();
    // Stacked full width, „Zustimmen“ first as before; the highlighted title word is its own run.
    const row = within(screen.getByTestId('measure-choices'));
    const choices = StyleSheet.flatten(screen.getByTestId('measure-choices').props.style);
    expect(choices.flexDirection).toBe('column');
    for (const id of ['measure-yes', 'measure-no'])
      expect(StyleSheet.flatten(screen.getByTestId(id).parent?.props.style).alignSelf).toBe(
        'stretch',
      );
    expect(row.getByTestId('measure-yes')).toBeTruthy();
    expect(row.getByTestId('measure-no')).toBeTruthy();
    expect(screen.getByText(t('measureTitleHl'))).toBeTruthy();
    expect(screen.getByTestId('measure-logo')).toBeTruthy();
  });

  it('on the first launch „Zustimmen“ stores the choice and goes on to the welcome slides', async () => {
    await render(<Measure />);
    await fireEvent.press(screen.getByTestId('measure-yes'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/willkommen'));
    expect(mockSetAdChoice).toHaveBeenCalledWith('granted');
  });

  it('„Ablehnen“ stores the refusal the same way', async () => {
    await render(<Measure />);
    await fireEvent.press(screen.getByTestId('measure-no'));
    await waitFor(() => expect(mockReplace).toHaveBeenCalledWith('/willkommen'));
    expect(mockSetAdChoice).toHaveBeenCalledWith('denied');
  });

  it('opened later from a link or Konto: shows the current choice and goes back after a change', async () => {
    mockParams = { from: 'settings' };
    mockChoice = 'granted';
    await render(<Measure />);
    expect(await screen.findByText(t('measureNowGranted'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('measure-no'));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockSetAdChoice).toHaveBeenCalledWith('denied');
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('links to the section of the privacy policy', async () => {
    await render(<Measure />);
    await fireEvent.press(screen.getByTestId('measure-privacy'));
    expect(mockOpen).toHaveBeenCalledWith(`${WEBSITE_URL}/datenschutz#werbemessung`);
  });
});

describe('„Datenschutz-Einstellungen“ without an account', () => {
  it('is on the welcome slides and the sign-in screen and opens /messung', async () => {
    await render(<Welcome />);
    // Only on the last slide (frame 1.3).
    expect(screen.queryByTestId('measure-link')).toBeNull();
    await fireEvent.press(screen.getByTestId('ob-next'));
    await fireEvent.press(screen.getByTestId('ob-next'));
    await fireEvent.press(screen.getByTestId('measure-link'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/messung', params: { from: 'link' } });
    await render(<SignIn />);
    expect(screen.getAllByText(t('measureLink')).length).toBeGreaterThan(0);
  });

  it('is not shown where nothing is measured (Android, Expo Go, older builds)', async () => {
    mockHas = false;
    await render(<Welcome />);
    expect(screen.queryByTestId('measure-link')).toBeNull();
    await render(<SignIn />);
    expect(screen.queryByTestId('measure-link')).toBeNull();
  });
});

describe('Konto → Daten (2026-12-19)', () => {
  it('shows the current choice and opens /messung to change it', async () => {
    mockChoice = 'granted';
    await render(<DataScreen />);
    expect(screen.getByText(t('measureSettingsTitle'))).toBeTruthy();
    expect(await screen.findByText(t('measureNowGranted'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('measure-change'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/messung', params: { from: 'settings' } });
  });

  it('Datenschutz shows the ad-measurement card with Wahl ändern', async () => {
    mockChoice = 'denied';
    await render(<DataScreen />);
    const card = screen.getByTestId('measure-card');
    expect(within(card).getByText(t('measureSettingsTitle'))).toBeTruthy();
    expect(await within(card).findByText(t('measureNowDenied'))).toBeTruthy();
    const change = within(card).getByTestId('measure-change');
    expect(change.props.accessibilityLabel).toBe('Wahl ändern');
    // The card only shows the choice and opens it: the approved text and its two buttons stay on /messung.
    expect(screen.queryByText(t('measureText'))).toBeNull();
    expect(screen.queryByTestId('measure-yes')).toBeNull();
    await fireEvent.press(change);
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/messung', params: { from: 'settings' } });
    // „Ihre Daten“: export, the privacy policy and deletion are all still here.
    // Each row's label carries its visible text too (title, then the line under it).
    expect(
      screen.getByLabelText(`${pt('privacy.exportJson')}, ${t('dataExportText')}`),
    ).toBeTruthy();
    expect(screen.getByLabelText(pt('privacy.exportPdf'))).toBeTruthy();
    expect(screen.getByLabelText(pt('privacy.deleteButton'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('privacy-policy'));
    expect(mockOpen).toHaveBeenCalledWith(`${WEBSITE_URL}/datenschutz`);
  });

  it('says when nothing was chosen yet', async () => {
    await render(<DataScreen />);
    expect(await screen.findByText(t('measureNowNone'))).toBeTruthy();
  });

  it('is not shown where nothing is measured', async () => {
    mockHas = false;
    await render(<DataScreen />);
    expect(screen.queryByText(t('measureSettingsTitle'))).toBeNull();
  });
});

describe('consent text (review 2026-12-19)', () => {
  it('names what is measured and the real place to change the choice', () => {
    for (const w of ['Sitzungen', 'Käufe im App Store', 'Mitteilungen', 'Konto → Ihre Daten'])
      expect(messages.de.measureText).toContain(w);
    for (const w of ['sessions', 'App Store purchases', 'notifications', 'Account → Your data'])
      expect(messages.en.measureText).toContain(w);
  });
});
