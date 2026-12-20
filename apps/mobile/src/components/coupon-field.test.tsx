import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { useState } from 'react';
import { ApiError } from '@/lib/api';
import * as coupons from '@/lib/coupons';
import { setLang } from '@/lib/i18n';
import { CouponField } from './coupon-field';

jest.mock('@/lib/api', () => {
  const actual = jest.requireActual('@/lib/api');
  return { ...actual, api: jest.fn() };
});
jest.mock('@/lib/coupons', () => ({
  ...jest.requireActual('@/lib/coupons'),
  checkCoupon: jest.fn(),
  releaseCoupon: jest.fn(async () => undefined),
  takePendingCoupon: jest.fn(() => null),
}));

const { api } = jest.requireMock('@/lib/api') as { api: jest.Mock };
const checkCoupon = coupons.checkCoupon as jest.Mock;
const releaseCoupon = coupons.releaseCoupon as jest.Mock;

const CHECK: coupons.CouponCheck = {
  code: 'SOMMER25',
  pct: 25,
  reservedUntil: '2026-12-09T12:30:00Z',
  offers: [
    {
      term: 'year',
      priceCents: 1499,
      renewalCents: 1999,
      platform: 'ios',
      ios: { appleCode: 'PSA25' },
    },
  ],
};
const FULL = { year: '19,99 €', lifetime: '29,99 €' };

function Harness({ initial = null }: { initial?: coupons.CouponCheck | null }) {
  const [applied, setApplied] = useState(initial);
  return <CouponField applied={applied} onChange={setApplied} full={FULL} />;
}

beforeEach(() => {
  jest.clearAllMocks();
  setLang('de');
  api.mockResolvedValue({ couponsEnabled: true });
});

it('hides the coupon link when the API says off', async () => {
  api.mockResolvedValue({ couponsEnabled: false });
  await render(<Harness />);
  await waitFor(() => expect(api).toHaveBeenCalledWith('/v1/app/config'));
  expect(screen.queryByText('Gutscheincode?')).toBeNull();
});

it('shows the error text for promo_used', async () => {
  checkCoupon.mockRejectedValueOnce(new ApiError(409, { error: 'promo_used' }));
  await render(<Harness />);
  await fireEvent.press(await screen.findByText('Gutscheincode?'));
  await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'sommer25');
  await fireEvent.press(screen.getByLabelText('Prüfen'));
  expect(await screen.findByText('Sie haben diesen Gutschein schon eingelöst.')).toBeTruthy();
});

it('shows the applied year offer with its renewal price', async () => {
  await render(<Harness initial={CHECK} />);
  expect(await screen.findByText('SOMMER25 · 25 % Rabatt')).toBeTruthy();
  expect(screen.getByText('14,99 € im ersten Jahr, danach 19,99 € / Jahr')).toBeTruthy();
});

it('"Entfernen" releases the reservation and clears the coupon', async () => {
  await render(<Harness initial={CHECK} />);
  await fireEvent.press(await screen.findByLabelText('Entfernen'));
  expect(releaseCoupon).toHaveBeenCalledWith('SOMMER25');
  await waitFor(() => expect(screen.queryByText('SOMMER25 · 25 % Rabatt')).toBeNull());
});

describe('without a session (pay first, plan task 12)', () => {
  function Sessionless({
    enabled,
    beforeCheck,
  }: {
    enabled: boolean;
    beforeCheck?: () => Promise<boolean | void>;
  }) {
    const [applied, setApplied] = useState<coupons.CouponCheck | null>(null);
    return (
      <CouponField
        applied={applied}
        onChange={setApplied}
        full={FULL}
        enabled={enabled}
        beforeCheck={beforeCheck}
      />
    );
  }

  it('`enabled` decides instead of /v1/app/config (which needs a session)', async () => {
    const view = await render(<Sessionless enabled />);
    expect(await screen.findByText('Gutscheincode?')).toBeTruthy();
    await view.unmount();
    await render(<Sessionless enabled={false} />);
    await waitFor(() => expect(screen.queryByText('Gutscheincode?')).toBeNull());
    expect(api).not.toHaveBeenCalled();
  });

  it('runs beforeCheck first (the account and RevenueCat), and false stops quietly', async () => {
    const order: string[] = [];
    checkCoupon.mockImplementation(async () => {
      order.push('check');
      return CHECK;
    });
    const beforeCheck = jest.fn(async () => {
      order.push('before');
    });
    const view = await render(<Sessionless enabled beforeCheck={beforeCheck} />);
    await fireEvent.press(await screen.findByText('Gutscheincode?'));
    await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'sommer25');
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    expect(await screen.findByText('SOMMER25 · 25 % Rabatt')).toBeTruthy();
    expect(order).toEqual(['before', 'check']);
    await view.unmount();

    // The paywall went to the e-mail sign-up instead: no check, no error.
    checkCoupon.mockClear();
    await render(<Sessionless enabled beforeCheck={async () => false} />);
    await fireEvent.press(await screen.findByText('Gutscheincode?'));
    await fireEvent.changeText(screen.getByLabelText('Gutscheincode'), 'sommer25');
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    await waitFor(() => expect(screen.getByLabelText('Prüfen')).toBeTruthy());
    expect(checkCoupon).not.toHaveBeenCalled();
    expect(screen.queryByText(/schiefgelaufen/)).toBeNull();
  });

  it('a coupon from a link waits for the tap (nothing is created without one)', async () => {
    (coupons.takePendingCoupon as jest.Mock).mockReturnValueOnce('LINK25');
    checkCoupon.mockResolvedValueOnce({ ...CHECK, code: 'LINK25' });
    const beforeCheck = jest.fn(async () => undefined);
    await render(<Sessionless enabled beforeCheck={beforeCheck} />);
    // Filled in and open, not checked.
    await waitFor(() => expect(screen.getByLabelText('Gutscheincode').props.value).toBe('LINK25'));
    expect(beforeCheck).not.toHaveBeenCalled();
    expect(checkCoupon).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Prüfen'));
    expect(await screen.findByText('LINK25 · 25 % Rabatt')).toBeTruthy();
    expect(beforeCheck).toHaveBeenCalledTimes(1);
  });
});

it('checks a coupon from a link once, without typing', async () => {
  (coupons.takePendingCoupon as jest.Mock).mockReturnValueOnce('LINK25');
  checkCoupon.mockResolvedValueOnce({ ...CHECK, code: 'LINK25' });
  await render(<Harness />);
  await waitFor(() => expect(checkCoupon).toHaveBeenCalledWith('LINK25'));
  expect(await screen.findByText('LINK25 · 25 % Rabatt')).toBeTruthy();
});
