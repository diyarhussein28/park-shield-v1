// Monthly plan and the stores' free trial on the paywall (2027-01-01): shown only with the switches on and
// only to customers the store calls eligible; with the switches off the paywall is the one of 2026-12-20.
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Platform } from 'react-native';
import { CheckoutForm } from '@/components/subscription';
import { setLang, t } from '@/lib/i18n';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn() }));
jest.mock('expo-linking', () => ({ createURL: (path: string) => `parkshield://${path}` }));
jest.mock('@/lib/api', () => ({ ...jest.requireActual('@/lib/api'), api: jest.fn() }));
jest.mock('@/lib/purchases', () => ({
  ...jest.requireActual('@/lib/purchases'),
  isStoreBillingAvailable: () => true,
  loginPurchases: jest.fn(async () => undefined),
  yearlyPackage: jest.fn(),
  monthlyPackage: jest.fn(),
  lifetimePackage: jest.fn(async () => ({ product: { priceString: '29,99 €', price: 29.99 } })),
  purchaseYearly: jest.fn(async () => 'purchased'),
}));

const { api } = jest.requireMock('@/lib/api') as { api: jest.Mock };
const store = jest.requireMock('@/lib/purchases') as Record<string, jest.Mock>;
const sdk = (jest.requireMock('react-native-purchases') as { default: Record<string, jest.Mock> })
  .default;

const option = (id: string) => ({
  id,
  freePhase: { billingPeriod: { unit: 'DAY', value: 7 } },
});
const pkg = (id: string, price: number, text: string, extra: object = {}) => ({
  product: {
    identifier: id,
    price,
    priceString: text,
    introPrice: { price: 0, cycles: 1, periodUnit: 'DAY', periodNumberOfUnits: 7 },
    subscriptionOptions: [{ id: 'base', freePhase: null }, option(`${id}:trial`)],
    ...extra,
  },
});
const YEAR = pkg('parkshield_yearly', 19.99, '19,99 €');
const MONTH = pkg('parkshield_monthly', 1.99, '1,99 €');

let mode: Record<string, boolean>;
let offline = false;
const os = Platform.OS;
const setOs = (v: 'ios' | 'android') => {
  (Platform as { OS: string }).OS = v;
};

beforeEach(() => {
  jest.clearAllMocks();
  setLang('de');
  setOs('android');
  offline = false;
  mode = { couponsEnabled: false, monthlyEnabled: true, trialEnabled: true };
  store.yearlyPackage!.mockResolvedValue(YEAR);
  store.monthlyPackage!.mockResolvedValue(MONTH);
  sdk.checkTrialOrIntroductoryPriceEligibility!.mockImplementation(async ([id]: string[]) => ({
    [id!]: { status: 2 },
  }));
  api.mockImplementation(async (path: string) => {
    if (path.startsWith('/v1/legal/checkout-texts'))
      return {
        immediateStart: { version: 1, text: 'Ich verlange den sofortigen Beginn.' },
        terms: { version: 1, text: 'AGB.' },
        renewalRule: 'Der Vertrag läuft 12 Monate.',
        renewalRuleMonthly: 'Der Vertrag läuft einen Monat.',
      };
    if (path === '/v1/billing/subscription') return { subscription: null, hadSubscription: false };
    if (path === '/v1/me') return { id: 'u1' };
    if (path === '/v1/app/config') {
      if (offline) throw new Error('offline');
      return mode;
    }
    if (path === '/v1/billing/store/prepare') return { appUserId: 'u1' };
    if (path === '/v1/billing/store/sync') return { status: 'active' };
    return {};
  });
});
afterAll(() => setOs(os as 'ios'));

const plain = (testID: string) =>
  (screen.getByTestId(testID).props.children as string).replace(/\s/g, ' ');
const buy = async () => {
  await fireEvent.press(screen.getByTestId('immediate-start'));
  await fireEvent.press(screen.getByTestId('pay'));
  await waitFor(() => expect(store.purchaseYearly).toHaveBeenCalled());
};

describe.each(['android', 'ios'] as const)('%s', (platform) => {
  beforeEach(() => setOs(platform));

  it('yearly stays chosen and says what is charged when', async () => {
    await render(<CheckoutForm onPaid={jest.fn()} />);
    const facts = await screen.findByTestId('pay-facts-trial');
    expect(facts).toHaveTextContent(/So läuft Ihre Testphase.*Heute: 0 €/);
    expect(facts).toHaveTextContent(/Wir erinnern Sie.*2 Tage vor dem Ende/);
    expect(facts).toHaveTextContent(/\d+\. \p{L}+: Erste Zahlung 19,99/u);
    expect(facts).toHaveTextContent(/automatische Verlängerung.*kostenlosen Aufkleber bestellen/);
    expect(facts).toHaveTextContent(/24 Stunden vor dem Ende, zahlen Sie nichts/);
    expect(screen.getAllByText('7 Tage kostenlos')).toHaveLength(2);
    expect(screen.getByTestId('plan-year').props.accessibilityState.checked).toBe(true);
    expect(screen.getByTestId('pay-facts-vat')).toHaveTextContent(/19,99.*inkl\. 19 % MwSt\./);
    const label = (screen.getByTestId('pay').props.accessibilityLabel as string).replace(
      /\s/g,
      ' ',
    );
    expect(label).toBe('Zahlungspflichtig bestellen – 7 Tage kostenlos, dann 19,99 € / Jahr');
  });

  it('monthly: its price, term and renewal rule, and the trial is what is bought', async () => {
    const onPaid = jest.fn();
    await render(<CheckoutForm onPaid={onPaid} />);
    await fireEvent.press(await screen.findByTestId('plan-month'));
    const checked = ['plan-year', 'plan-month', 'plan-lifetime'].filter(
      (id) => screen.getByTestId(id).props.accessibilityState.checked,
    );
    expect(checked).toEqual(['plan-month']);
    expect(plain('pay-facts-vat')).toBe('1,99 € / Monat inkl. 19 % MwSt.');
    expect(plain('pay-facts-term')).toBe(t('monthlyTerm'));
    await fireEvent.press(screen.getByTestId('pay-details'));
    expect(
      within(screen.getByTestId('pay-details-renewal')).getByText('Der Vertrag läuft einen Monat.'),
    ).toBeTruthy();
    await buy();
    expect(store.purchaseYearly!.mock.calls[0]).toEqual([
      MONTH,
      'u1',
      ...(platform === 'android'
        ? [expect.objectContaining({ id: 'parkshield_monthly:trial' })]
        : []),
    ]);
    await waitFor(() => expect(onPaid).toHaveBeenCalled());
  });

  it('a customer the store calls not eligible sees no trial anywhere', async () => {
    const used = {
      introPrice: YEAR.product.introPrice,
      subscriptionOptions: [{ id: 'base', freePhase: null }],
    };
    store.yearlyPackage!.mockResolvedValue(pkg('parkshield_yearly', 19.99, '19,99 €', used));
    store.monthlyPackage!.mockResolvedValue(pkg('parkshield_monthly', 1.99, '1,99 €', used));
    sdk.checkTrialOrIntroductoryPriceEligibility!.mockImplementation(async ([id]: string[]) => ({
      [id!]: { status: 1 },
    }));
    await render(<CheckoutForm onPaid={jest.fn()} />);
    await screen.findByTestId('plan-month');
    expect(screen.queryByTestId('pay-facts-trial')).toBeNull();
    expect(screen.queryByText(/kostenlos, dann/)).toBeNull();
    await buy();
    expect(store.purchaseYearly).toHaveBeenCalledWith(expect.anything(), 'u1');
  });
});

it('a card Google Play declines: says so, nothing about parental controls', async () => {
  store.purchaseYearly!.mockRejectedValueOnce({ code: '3' });
  await render(<CheckoutForm onPaid={jest.fn()} />);
  await screen.findByTestId('plan-month');
  await buy();
  expect(
    await screen.findByText(/hat den Kauf abgelehnt\. Es wurde nichts berechnet\./),
  ).toBeTruthy();
  expect(screen.queryByText(/Jugendschutz/)).toBeNull();
});

it('both switches off: the paywall as before, bought without an offer', async () => {
  mode = { couponsEnabled: false };
  await render(<CheckoutForm onPaid={jest.fn()} />);
  await screen.findByTestId('plan-lifetime');
  await waitFor(() => expect(api).toHaveBeenCalledWith('/v1/app/config'));
  expect(screen.queryByTestId('plan-month')).toBeNull();
  expect(screen.queryByTestId('pay-facts-trial')).toBeNull();
  expect(store.monthlyPackage).not.toHaveBeenCalled();
  expect(within(screen.getByTestId('plan-year')).getByText(t('planCardYearlySub'))).toBeTruthy();
  await buy();
  expect(store.purchaseYearly).toHaveBeenCalledWith(YEAR, 'u1');
});

it('iOS: an eligible trial is shown even with our switch off, because Apple applies it anyway', async () => {
  setOs('ios');
  mode = { couponsEnabled: false };
  await render(<CheckoutForm onPaid={jest.fn()} />);
  expect(await screen.findByTestId('pay-facts-trial')).toBeTruthy();
});

it('a server that does not answer leaves the normal paywall', async () => {
  offline = true;
  await render(<CheckoutForm onPaid={jest.fn()} />);
  await screen.findByTestId('plan-lifetime');
  expect(screen.queryByTestId('plan-month')).toBeNull();
  expect(screen.queryByTestId('pay-facts-trial')).toBeNull();
});

const answers = (...list: (number | Error)[]) => {
  let n = 0;
  sdk.checkTrialOrIntroductoryPriceEligibility!.mockImplementation(async ([id]: string[]) => {
    const a = list[Math.min(n++, list.length - 1)]!;
    if (a instanceof Error) throw a;
    return { [id!]: { status: a } };
  });
};

describe('iOS: what Apple answers about the trial', () => {
  beforeEach(() => {
    setOs('ios');
    store.yearlyPackage!.mockResolvedValue(
      pkg('parkshield_yearly', 19.99, '19,99 €', { introPrice: null }),
    );
  });

  it.each([
    ['no answer yet', 0],
    ['an error', new Error('store busy')],
  ])('%s is asked again and the trial then shows', async (_, first) => {
    answers(first, 2);
    await render(<CheckoutForm onPaid={jest.fn()} />);
    await fireEvent.press(await screen.findByTestId('plan-month', {}, { timeout: 4000 }));
    expect(screen.getByTestId('pay-facts-trial')).toBeTruthy();
  });

  it('„not eligible“ stays without a trial, and a test build says why', async () => {
    answers(1);
    await render(<CheckoutForm onPaid={jest.fn()} />);
    await fireEvent.press(await screen.findByTestId('plan-month'));
    expect(screen.queryByTestId('pay-facts-trial')).toBeNull();
    expect(screen.getByTestId('trial-test-note')).toHaveTextContent(
      /yearly: no_offer, monthly: ineligible/,
    );
    expect(sdk.checkTrialOrIntroductoryPriceEligibility).toHaveBeenCalledTimes(1);
  });

  it('the note names the store’s country: the trial exists in Germany only', async () => {
    answers(1);
    sdk.getStorefront!.mockResolvedValueOnce({ countryCode: 'USA' });
    await render(<CheckoutForm onPaid={jest.fn()} />);
    await screen.findByTestId('plan-month');
    expect(await screen.findByTestId('trial-test-note')).toHaveTextContent(/store: USA/);
  });

  it('from „Kostenlos testen“ the plan that has the trial is chosen; a tap still decides', async () => {
    await render(<CheckoutForm onPaid={jest.fn()} preferTrial />);
    await screen.findByTestId('plan-month');
    const checked = (id: string) => screen.getByTestId(id).props.accessibilityState.checked;
    expect(checked('plan-month')).toBe(true);
    await fireEvent.press(screen.getByTestId('plan-year'));
    expect(checked('plan-year')).toBe(true);
    expect(screen.queryByTestId('pay-facts-trial')).toBeNull();
  });

  it('Lifetime names only the plan that has a trial', async () => {
    await render(<CheckoutForm onPaid={jest.fn()} />);
    await screen.findByTestId('plan-month');
    await fireEvent.press(screen.getByTestId('plan-lifetime'));
    const note = screen.getByTestId('lifetime-no-trial');
    expect(note).toHaveTextContent(/Ohne Testphase: Zahlung sofort/);
    expect(note).toHaveTextContent(/Wählen Sie „Monatlich“\./);
  });
});

it('Lifetime: pays at once, says so and names both plans with a trial', async () => {
  await render(<CheckoutForm onPaid={jest.fn()} preferTrial />);
  await screen.findByTestId('plan-month');
  expect(screen.getByTestId('plan-year').props.accessibilityState.checked).toBe(true);
  expect(screen.queryByTestId('lifetime-no-trial')).toBeNull();
  await fireEvent.press(screen.getByTestId('plan-lifetime'));
  expect(screen.getByTestId('lifetime-no-trial')).toHaveTextContent(
    /„Jährlich“ oder „Monatlich“.*kündigen Sie das Abo bitte selbst/,
  );
  expect(screen.queryByTestId('pay-facts-trial')).toBeNull();
});

it('Lifetime without any trial on offer: no notice', async () => {
  mode = { couponsEnabled: false };
  await render(<CheckoutForm onPaid={jest.fn()} />);
  await fireEvent.press(await screen.findByTestId('plan-lifetime'));
  expect(screen.queryByTestId('lifetime-no-trial')).toBeNull();
});
