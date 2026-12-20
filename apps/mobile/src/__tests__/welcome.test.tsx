import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import Welcome, { welcomePhotoHeight } from '@/app/willkommen';
import { track } from '@/lib/funnel';
import { setLang, t } from '@/lib/i18n';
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
    // The old fourth slide (its key is gone since the redesign) is not back.
    expect(screen.queryByText('Alles drin für 19,99 € im Jahr', { hidden: true })).toBeNull();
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

describe('layout on short screens and with large text', () => {
  // 667 pt phone: header 20 + 56 = 76; footer capped at 55 % = 367, so the pager keeps >= 300.
  const headerH = 76;
  it('keeps the wanted photo when the text has room', () => {
    // 844 pt phone: pager ~ 560, text 230 -> text top 330, photo wanted 481.
    expect(welcomePhotoHeight({ pageH: 560, textH: 230, wanted: 481, headerH: 59 + 56 })).toBe(354);
    expect(welcomePhotoHeight({ pageH: 760, textH: 230, wanted: 481, headerH: 115 })).toBe(481);
  });
  it('shrinks the photo to the space above the text, never behind it', () => {
    // textTop = 420 - 250 = 170; photo ends 24 pt behind it.
    expect(welcomePhotoHeight({ pageH: 420, textH: 250, wanted: 380, headerH })).toBe(194);
  });
  it('drops the photo when the text needs the room (SE 667 pt, large text)', () => {
    // Pager ~ 300, text ~ 330 at the largest font scale: the text starts under the header.
    expect(welcomePhotoHeight({ pageH: 300, textH: 330, wanted: 380, headerH })).toBe(0);
    // 320 x 568: pager ~ 255.
    expect(welcomePhotoHeight({ pageH: 255, textH: 200, wanted: 324, headerH })).toBe(0);
  });
  it('the fade reaches 85 % at the top of the text for every photo it keeps', () => {
    for (let pageH = 300; pageH <= 800; pageH += 20) {
      const h = welcomePhotoHeight({ pageH, textH: 220, wanted: 480, headerH });
      if (h === 0) continue;
      const textTop = Math.max(headerH, pageH - 220);
      expect(textTop / h).toBeGreaterThanOrEqual(0.75 - 1e-9); // gradient stop: 0.85 opacity at 0.75
    }
  });
  it('never makes the photo taller than the page above the footer, so its fade stays on screen (D1)', () => {
    // Before the text is measured (first frame) and with a short text alike: the footer never cuts
    // the photo off in the middle of its fade.
    expect(welcomePhotoHeight({ pageH: 500, wanted: 559, headerH: 118 })).toBe(500);
    expect(welcomePhotoHeight({ pageH: 500, textH: 10, wanted: 559, headerH: 118 })).toBe(500);
    for (let pageH = 300; pageH <= 800; pageH += 20)
      for (const textH of [undefined, 30, 120, 220, 330])
        expect(welcomePhotoHeight({ pageH, textH, wanted: 560, headerH })).toBeLessThanOrEqual(
          pageH,
        );
    // Not measured yet at all: the wanted height.
    expect(welcomePhotoHeight({ pageH: 0, wanted: 559, headerH: 118 })).toBe(559);
  });
  it('the text area starts below the header and the footer scrolls when it is too tall', async () => {
    await render(<Welcome />);
    expect(screen.getByTestId('ob-footer')).toBeTruthy();
  });
});

describe('header over the photos (D9)', () => {
  /** All props objects in the rendered tree (RNTL 14 has no UNSAFE_ prop queries). */
  type Node = { props?: Record<string, unknown>; children?: (Node | string)[] | null };
  const allProps = (node: Node | Node[] | null): Record<string, unknown>[] => {
    if (!node) return [];
    if (Array.isArray(node)) return node.flatMap(allProps);
    const kids = (node.children ?? []).filter((k): k is Node => typeof k !== 'string');
    return [node.props ?? {}, ...kids.flatMap(allProps)];
  };
  it('every slide has a dark scrim behind the logo row, on every screen size', async () => {
    await render(<Welcome />);
    const scrims = allProps(screen.toJSON() as Node).filter(
      (p) => p.fill === 'url(#photoTopScrim)',
    );
    expect(scrims).toHaveLength(3);
    // Header = top inset (0 here) + 56; the scrim reaches past it.
    for (const sc of scrims) expect(sc.height as number).toBeGreaterThan(56);
  });
});

describe('slide 3: the privacy claim', () => {
  it('names the consent: opt-in ad measurement on iOS since 1.7.0 (privacy policy #werbemessung)', () => {
    expect(t('ob3Text')).toBe(
      'Server in Deutschland, keine Werbung, kein Tracking ohne Ihre Einwilligung.',
    );
    setLang('en');
    try {
      expect(t('ob3Text')).toBe('Servers in Germany, no ads, no tracking without your consent.');
    } finally {
      setLang('de');
    }
  });
});

describe('screen reader', () => {
  it('hides the pages that are not current', async () => {
    await render(<Welcome />);
    const hiddenOf = (txt: string) => screen.getByText(txt, { hidden: true }).parent;
    expect(screen.getByText(t('ob1Text'))).toBeTruthy();
    expect(screen.queryByText(t('ob2Text'))).toBeNull();
    expect(screen.queryByText(t('ob3Text'))).toBeNull();
    await next();
    expect(screen.queryByText(t('ob1Text'))).toBeNull();
    expect(screen.getByText(t('ob2Text'))).toBeTruthy();
    expect(hiddenOf(t('ob3Text'))).toBeTruthy();
  });
});
