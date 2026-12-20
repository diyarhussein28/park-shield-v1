// The paywall approved by the owner and the lawyer on 2026-12-20: yearly or Lifetime as two plan cards
// (yearly when it opens), the term line for the chosen plan, the contract texts word for word in a bottom
// sheet, the immediate-start declaration with „Mehr lesen“, one order button for the chosen plan, and
// „Gutscheincode · AGB · Datenschutz“ under it.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import * as WebBrowser from 'expo-web-browser';
import { StyleSheet } from 'react-native';
import { CheckoutForm, stickerValueText } from '@/components/subscription';
import { setLang, t } from '@/lib/i18n';
import { euro } from '@/lib/portal';
import { pt } from '@/lib/portal-i18n';
import { dark } from '@/theme/tokens';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock('expo-web-browser', () => ({
  openAuthSessionAsync: jest.fn(),
  openBrowserAsync: jest.fn(async () => ({ type: 'opened' })),
}));
jest.mock('expo-linking', () => ({ createURL: (path: string) => `parkshield://${path}` }));
jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, api: jest.fn() };
});
let mockStore = false;
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => mockStore,
  loginPurchases: jest.fn(async () => undefined),
  yearlyPackage: jest.fn(async () => ({ product: { priceString: '19,99 €', price: 19.99 } })),
  lifetimePackage: jest.fn(async () => ({ product: { priceString: '29,99 €', price: 29.99 } })),
}));

const { api } = jest.requireMock('@/lib/api') as { api: jest.Mock };

const FIRST =
  'Ich verlange ausdrücklich, dass ParkShield bereits vor Ablauf der Widerrufsfrist mit der Leistung beginnt.';
const REST =
  'Mir ist bekannt, dass ich bei einem Widerruf einen anteiligen Betrag (Wertersatz) für die bis dahin erbrachte Leistung zahlen muss.';
const CONSENT = `${FIRST} ${REST}`;
const TEXTS = {
  immediateStart: { version: 4, text: CONSENT },
  terms: { version: 2, text: 'Mit Ihrer Bestellung gelten unsere AGB.' },
  renewalRule:
    'Der Vertrag läuft 12 Monate und verlängert sich um jeweils weitere 12 Monate, wenn Sie nicht vor Ablauf kündigen.',
};

let couponsEnabled = false;
let checkoutBody: Record<string, unknown> | null = null;
function routeApi(texts = TEXTS) {
  api.mockImplementation(async (path: string, init?: { body?: Record<string, unknown> }) => {
    if (path.startsWith('/v1/legal/checkout-texts')) return texts;
    if (path === '/v1/billing/subscription') return { subscription: null, hadSubscription: false };
    if (path === '/v1/me') return { id: 'u1' };
    if (path === '/v1/app/config') return { couponsEnabled };
    if (path === '/v1/billing/checkout') {
      checkoutBody = init?.body ?? null;
      return { url: 'https://checkout.stripe.com/c/pay/cs_test_1' };
    }
    if (path === '/v1/billing/checkout/confirm') return { status: 'pending' };
    if (path === '/v1/billing/promo/check')
      return {
        code: 'ALEX25',
        pct: 25,
        reservedUntil: '2026-12-20T12:30:00Z',
        offers: [
          {
            term: 'year',
            priceCents: 1499,
            renewalCents: 1999,
            platform: 'ios',
            ios: { appleCode: 'PSA25X' },
          },
        ],
      };
    if (path === '/v1/billing/promo/release') return { ok: true };
    throw new Error(`unexpected ${path}`);
  });
}

const show = () => render(<CheckoutForm onPaid={jest.fn()} showFeatures={false} />);
type Node = { props: { testID?: string }; children: (Node | string)[] | null };
/** Position of a testID in the rendered tree (depth first), -1 when missing. */
function order(root: Node, testID: string): number {
  let i = 0;
  let found = -1;
  const walk = (n: Node) => {
    if (found >= 0) return;
    if (n.props.testID === testID) found = i;
    i++;
    for (const ch of n.children ?? []) if (typeof ch !== 'string') walk(ch);
  };
  walk(root);
  return found;
}
const pay = () => screen.getByTestId('pay');
const bg = (el: { props: Record<string, unknown> }) =>
  StyleSheet.flatten(el.props.style as Parameters<typeof StyleSheet.flatten>[0])?.backgroundColor;

beforeEach(() => {
  jest.clearAllMocks();
  setLang('de');
  mockStore = false;
  couponsEnabled = false;
  checkoutBody = null;
  routeApi();
  (WebBrowser.openAuthSessionAsync as jest.Mock).mockResolvedValue({ type: 'cancel' });
});

describe('the plan choice', () => {
  it('opens with yearly chosen; the two cards are radios in one group', async () => {
    await show();
    const group = await screen.findByTestId('plan-choice');
    expect(group.props.accessibilityRole).toBe('radiogroup');
    const year = within(group).getByTestId('plan-year');
    const life = within(group).getByTestId('plan-lifetime');
    expect(year.props.accessibilityRole).toBe('radio');
    expect(life.props.accessibilityRole).toBe('radio');
    expect(year.props.accessibilityState).toMatchObject({ checked: true });
    expect(life.props.accessibilityState).toMatchObject({ checked: false });
    expect(
      within(year).getByText(t('planCardYearlyTitle', { price: euro(1999, 'de') })),
    ).toBeTruthy();
    expect(within(year).getByText(t('planCardYearlySub'))).toBeTruthy();
    expect(
      within(life).getByText(t('planCardLifetimeTitle', { price: euro(2999, 'de') })),
    ).toBeTruthy();
    expect(within(life).getByText(t('planCardLifetimeSub'))).toBeTruthy();
    expect(within(life).getByText(t('planCardLifetimeChip'))).toBeTruthy();
    expect(t('planCardLifetimeChip')).toBe('Für immer');

    await fireEvent.press(life);
    expect(screen.getByTestId('plan-lifetime').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByTestId('plan-year').props.accessibilityState).toMatchObject({
      checked: false,
    });
    await fireEvent.press(screen.getByTestId('plan-year'));
    expect(screen.getByTestId('plan-year').props.accessibilityState).toMatchObject({
      checked: true,
    });
  });

  it('the facts line under the plans follows the chosen plan', async () => {
    await show();
    await screen.findByTestId('pay-facts');
    expect(screen.getByTestId('pay-facts-term')).toHaveTextContent(
      `${pt('checkout.summaryTerm')} · ${t('paywallYearly')}`,
    );
    expect(`${pt('checkout.summaryTerm')} · ${t('paywallYearly')}`).toBe(
      'Laufzeit: 12 Monate ab Zahlung · jährlich, verlängert sich automatisch',
    );
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    expect(screen.getByTestId('pay-facts-term')).toHaveTextContent(t('lifetimeNoRenew'));
  });

  describe.each([
    ['Stripe', false],
    ['the store', true],
  ])('VAT above the button (PAngV § 6), %s', (_name, store) => {
    it('yearly: the former plan header’s wording; Lifetime: the same for its price', async () => {
      mockStore = store;
      const view = await show();
      const vat = await screen.findByTestId('pay-facts-vat');
      expect(vat).toHaveTextContent(pt('landing.priceInclVat', { price: euro(1999, 'de') }));
      expect(pt('landing.priceInclVat', { price: euro(1999, 'de') }).replace(/\s/g, ' ')).toBe(
        '19,99 € / Jahr inkl. 19 % MwSt.',
      );
      // Inside the facts, above the button.
      const root = view.toJSON() as unknown as Node;
      expect(order(root, 'pay-facts-vat')).toBeLessThan(order(root, 'pay'));
      await fireEvent.press(screen.getByTestId('plan-lifetime'));
      expect(screen.getByTestId('pay-facts-vat')).toHaveTextContent(
        t('lifetimePriceInclVat', { price: euro(2999, 'de') }),
      );
      expect(t('lifetimePriceInclVat', { price: euro(2999, 'de') }).replace(/\s/g, ' ')).toBe(
        '29,99 € einmalig inkl. 19 % MwSt.',
      );
    });
  });

  it('one button: blue with the yearly label, yellow with the Lifetime label', async () => {
    await show();
    await screen.findByTestId('pay');
    expect(pay().props.accessibilityLabel).toBe(t('payButton', { price: euro(1999, 'de') }));
    expect(bg(pay())).toBe(dark.action);
    expect(within(pay()).getByText(t('payButtonMain'))).toBeTruthy();
    expect(
      within(pay()).getByText(t('payButtonYearSub', { price: euro(1999, 'de') })),
    ).toBeTruthy();
    expect(t('payButtonMain')).toBe('Zahlungspflichtig bestellen');

    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    expect(pay().props.accessibilityLabel).toBe(
      t('lifetimePayButton', { price: euro(2999, 'de') }),
    );
    expect(bg(pay())).toBe(dark.accent);
    expect(within(pay()).getByText(t('payButtonMain'))).toBeTruthy();
    expect(
      within(pay()).getByText(t('payButtonOnceSub', { price: euro(2999, 'de') })),
    ).toBeTruthy();
    // Locked until the declaration is ticked, for either plan; the hint under it until then.
    expect(pay().props.accessibilityState.disabled).toBe(true);
    expect(screen.getByText(pt('checkout.immediateRequired'))).toBeTruthy();
  });

  it('buys the chosen plan: Lifetime sends term=lifetime, yearly none', async () => {
    await show();
    await fireEvent.press(await screen.findByTestId('immediate-start'));
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    await fireEvent.press(pay());
    await waitFor(() => expect(checkoutBody).not.toBeNull());
    expect(checkoutBody).toMatchObject({
      plan: 'standard',
      term: 'lifetime',
      immediateStart: true,
    });

    checkoutBody = null;
    await fireEvent.press(screen.getByTestId('plan-year'));
    await fireEvent.press(pay());
    await waitFor(() => expect(checkoutBody).not.toBeNull());
    expect(checkoutBody).toMatchObject({ plan: 'standard', immediateStart: true });
    expect(checkoutBody).not.toHaveProperty('term');
  });

  it('without a Lifetime product in the store only the yearly card shows', async () => {
    mockStore = true;
    const purchases = jest.requireMock('@/lib/purchases') as { lifetimePackage: jest.Mock };
    purchases.lifetimePackage.mockResolvedValueOnce(null);
    await show();
    await waitFor(() =>
      expect(pay().props.accessibilityLabel).toBe(t('payButton', { price: '19,99 €' })),
    );
    expect(screen.getByTestId('plan-year').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.queryByTestId('plan-lifetime')).toBeNull();
  });
});

describe('„Vertrag, Verlängerung und Widerruf“', () => {
  it('opens a sheet with the three sections, every text word for word', async () => {
    await show();
    expect(screen.queryByTestId('pay-details-sheet')).toBeNull();
    const row = await screen.findByTestId('pay-details');
    expect(row.props.accessibilityLabel).toBe(t('paywallDetails'));
    await fireEvent.press(row);
    const sheet = screen.getByTestId('pay-details-sheet');
    expect(within(sheet).getByRole('header', { name: t('paywallDetails') })).toBeTruthy();

    const renewal = within(sheet).getByTestId('pay-details-renewal');
    expect(within(renewal).getByText(t('payDetailsRenewal'))).toBeTruthy();
    expect(within(renewal).getByText(TEXTS.renewalRule)).toBeTruthy();

    const sticker = within(sheet).getByTestId('pay-details-sticker');
    expect(within(sticker).getByText(t('payDetailsSticker'))).toBeTruthy();
    expect(within(sticker).getByText(stickerValueText())).toBeTruthy();
    expect(within(sticker).getByText(t('stickerNotice'))).toBeTruthy();

    const withdrawal = within(sheet).getByTestId('pay-details-withdrawal');
    expect(within(withdrawal).getByText(t('payDetailsWithdrawal'))).toBeTruthy();
    expect(
      within(withdrawal).getByText(
        `${pt('checkout.withdrawalNotice')} ${pt('checkout.withdrawalLink')}. ${TEXTS.terms.text}`,
      ),
    ).toBeTruthy();
    await fireEvent.press(within(withdrawal).getByText(pt('checkout.withdrawalLink')));
    expect(WebBrowser.openBrowserAsync).toHaveBeenCalledWith(expect.stringMatching(/\/widerruf$/));
  });

  it('for Lifetime the term section says that nothing renews', async () => {
    await show();
    await fireEvent.press(await screen.findByTestId('plan-lifetime'));
    await fireEvent.press(screen.getByTestId('pay-details'));
    const renewal = screen.getByTestId('pay-details-renewal');
    expect(within(renewal).getByText(t('lifetimeNoRenew'))).toBeTruthy();
    expect(within(renewal).queryByText(TEXTS.renewalRule)).toBeNull();
  });

  it('closes with the ✕, a tap on the dimmed page, and Android’s back', async () => {
    await show();
    const open = async () => {
      await fireEvent.press(screen.getByTestId('pay-details'));
      expect(screen.getByTestId('pay-details-sheet')).toBeTruthy();
    };
    await screen.findByTestId('pay-details');
    await open();
    const close = screen.getByTestId('pay-details-close');
    expect(close.props.accessibilityLabel).toBe(t('close'));
    await fireEvent.press(close);
    expect(screen.queryByTestId('pay-details-sheet')).toBeNull();

    await open();
    // The dimmed page is hidden from VoiceOver behind the modal sheet (which has the ✕).
    await fireEvent.press(
      screen.getByTestId('pay-details-backdrop', { includeHiddenElements: true }),
    );
    expect(screen.queryByTestId('pay-details-sheet')).toBeNull();

    await open();
    await fireEvent(screen.getByTestId('pay-details-sheet'), 'requestClose');
    expect(screen.queryByTestId('pay-details-sheet')).toBeNull();
  });
});

describe('the immediate-start declaration', () => {
  it('shows the first sentence and „Mehr lesen“; the link never ticks the box', async () => {
    await show();
    const box = await screen.findByTestId('immediate-start');
    // Screen readers always get the whole declaration.
    expect(box.props.accessibilityLabel).toBe(CONSENT);
    expect(box).toHaveTextContent(`${FIRST} ${t('consentMore')}`);
    expect(screen.queryByText(REST, { exact: false })).toBeNull();

    await fireEvent.press(screen.getByTestId('consent-more'));
    expect(screen.getByTestId('immediate-start')).toHaveTextContent(
      `${CONSENT} ${t('consentLess')}`,
    );
    expect(screen.getByTestId('immediate-start').props.accessibilityState).toMatchObject({
      checked: false,
    });
    expect(screen.getByTestId('immediate-start').props.accessibilityLabel).toBe(CONSENT);

    await fireEvent.press(screen.getByTestId('consent-more'));
    expect(screen.getByTestId('immediate-start')).toHaveTextContent(`${FIRST} ${t('consentMore')}`);
    expect(screen.getByTestId('immediate-start').props.accessibilityState).toMatchObject({
      checked: false,
    });
    expect(pay().props.accessibilityState.disabled).toBe(true);

    // A tap on the box (or its text) ticks it, as before.
    await fireEvent.press(screen.getByTestId('immediate-start'));
    expect(screen.getByTestId('immediate-start').props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(pay().props.accessibilityState.disabled).toBeFalsy();
    expect(screen.queryByText(pt('checkout.immediateRequired'))).toBeNull();
  });

  it('a one-sentence declaration has no „Mehr lesen“', async () => {
    routeApi({
      ...TEXTS,
      immediateStart: { version: 4, text: 'Ich verlange den sofortigen Beginn.' },
    });
    await show();
    expect(await screen.findByTestId('immediate-start')).toHaveTextContent(
      'Ich verlange den sofortigen Beginn.',
    );
    expect(screen.queryByTestId('consent-more')).toBeNull();
  });
});

describe('under the button', () => {
  it('Stripe: „Gutscheincode“ opens the promo field in place, which stays while a code is in it', async () => {
    await show();
    await screen.findByTestId('pay');
    expect(screen.getByText(t('paySecure'))).toBeTruthy();
    expect(screen.queryByLabelText(pt('checkout.promoLabel'))).toBeNull();
    const link = screen.getByTestId('coupon-link');
    expect(link).toHaveTextContent(t('couponLabel'));
    await fireEvent.press(link);
    await fireEvent.changeText(screen.getByLabelText(pt('checkout.promoLabel')), 'SOMMER');
    await fireEvent.press(screen.getByTestId('coupon-link'));
    expect(screen.getByLabelText(pt('checkout.promoLabel'))).toBeTruthy();
    // The yearly order carries the code, as before.
    await fireEvent.press(screen.getByTestId('immediate-start'));
    await fireEvent.press(pay());
    await waitFor(() => expect(checkoutBody).not.toBeNull());
    expect(checkoutBody).toMatchObject({ promoCode: 'SOMMER' });
    // Lifetime never sends it (as before).
    checkoutBody = null;
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    await fireEvent.press(pay());
    await waitFor(() => expect(checkoutBody).not.toBeNull());
    expect(checkoutBody).not.toHaveProperty('promoCode');
    // Emptied, it stays where it is until the link closes it.
    await fireEvent.changeText(screen.getByLabelText(pt('checkout.promoLabel')), '');
    expect(screen.getByLabelText(pt('checkout.promoLabel'))).toBeTruthy();
    expect(screen.getByTestId('coupon-link').props.accessibilityState).toMatchObject({
      expanded: true,
    });
    await fireEvent.press(screen.getByTestId('coupon-link'));
    expect(screen.queryByLabelText(pt('checkout.promoLabel'))).toBeNull();
    expect(screen.getByTestId('coupon-link').props.accessibilityState).toMatchObject({
      expanded: false,
    });
  });

  it('AGB and Datenschutz open the website', async () => {
    await show();
    await fireEvent.press(await screen.findByText(pt('common.footer.terms')));
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(expect.stringMatching(/\/agb$/));
    await fireEvent.press(screen.getByText(pt('common.footer.privacy')));
    expect(WebBrowser.openBrowserAsync).toHaveBeenLastCalledWith(
      expect.stringMatching(/\/datenschutz$/),
    );
    // No store here: no „Käufe wiederherstellen“.
    expect(screen.queryByTestId('restore')).toBeNull();
  });

  it('store: „Gutscheincode“ only while coupons are on; „Käufe wiederherstellen“ as a small link', async () => {
    mockStore = true;
    await show();
    await waitFor(() => expect(api).toHaveBeenCalledWith('/v1/app/config'));
    await screen.findByTestId('restore');
    expect(screen.queryByTestId('coupon-link')).toBeNull();
    const restore = screen.getByTestId('restore');
    expect(restore.props.accessibilityRole).toBe('button');
    expect(restore).toHaveTextContent(t('restorePurchases'));
    expect(restore.props.accessibilityState?.disabled).toBeFalsy();
  });

  it('store year coupon: the price after the first year stays above the button, worded as in the field', async () => {
    mockStore = true;
    couponsEnabled = true;
    const view = await show();
    await fireEvent.press(await screen.findByTestId('coupon-link'));
    await fireEvent.changeText(screen.getByLabelText(t('couponLabel')), 'alex25');
    await fireEvent.press(screen.getByLabelText(t('couponCheck')));
    const expected = t('couponYearPrice', { price: euro(1499, 'de'), renewal: '19,99 €' });
    const line = await screen.findByTestId('pay-facts-coupon');
    expect(line).toHaveTextContent(expected);
    expect(within(screen.getByTestId('pay-facts')).getByText(expected)).toBeTruthy();
    // The same words as the applied coupon in the code field under the links row.
    expect(within(screen.getByTestId('coupon-applied')).getByText(expected)).toBeTruthy();
    const root = view.toJSON() as unknown as Node;
    expect(order(root, 'pay-facts-coupon')).toBeLessThan(order(root, 'pay'));
    // The card carries the first-year price; the VAT line the regular yearly price.
    expect(screen.getByText(t('planCardYearlyTitle', { price: euro(1499, 'de') }))).toBeTruthy();
    expect(screen.getByTestId('pay-facts-vat')).toHaveTextContent(
      pt('landing.priceInclVat', { price: '19,99 €' }),
    );
    // Lifetime chosen: the yearly line goes; back to yearly it is there again.
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    expect(screen.queryByTestId('pay-facts-coupon')).toBeNull();
    await fireEvent.press(screen.getByTestId('plan-year'));
    expect(screen.getByTestId('pay-facts-coupon')).toHaveTextContent(expected);
    // Removing the coupon removes it.
    await fireEvent.press(screen.getByLabelText(t('couponRemove')));
    await waitFor(() => expect(screen.queryByTestId('pay-facts-coupon')).toBeNull());
  });

  it('store with coupons on: the link opens the coupon field in place', async () => {
    mockStore = true;
    couponsEnabled = true;
    await show();
    await fireEvent.press(await screen.findByTestId('coupon-link'));
    expect(screen.getByTestId('coupon-input')).toBeTruthy();
    expect(screen.getByLabelText(t('couponLabel'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('coupon-link'));
    expect(screen.queryByTestId('coupon-input')).toBeNull();
  });
});

describe('Lifetime never says „Abo“ (owner recording 2026-12-20)', () => {
  it('the payment line under the button: „Abo verwalten“ for yearly, „einmalig bezahlt“ for Lifetime', async () => {
    mockStore = true;
    await show();
    await screen.findByTestId('restore');
    // yearly (iOS in tests): today's text
    expect(screen.getByText(t('payStoreSecureIos'))).toBeTruthy();
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    expect(screen.getByText(t('payStoreSecureIosLifetime'))).toBeTruthy();
    expect(screen.queryByText(t('payStoreSecureIos'))).toBeNull();
    await fireEvent.press(screen.getByTestId('plan-year'));
    expect(screen.getByText(t('payStoreSecureIos'))).toBeTruthy();
  });

  it('the Lifetime texts carry no „Abo“ in either language', () => {
    for (const l of ['de', 'en'] as const) {
      setLang(l);
      for (const key of [
        'payStoreSecureIosLifetime',
        'payStoreSecureAndroidLifetime',
        'storeWithdrawTextLifetime',
        'storeReceiptsLifetime',
        'welcomeCtaTextLifetime',
        'planRowLifetime',
      ] as const)
        expect(t(key, { store: 'Apple' })).not.toMatch(/\bAbo|subscription/i);
    }
    setLang('de');
  });
});
