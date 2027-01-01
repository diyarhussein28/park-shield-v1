// Google Play reports a declined card with the same code as blocked purchases (device test 2027-01-01).
import { Platform } from 'react-native';
import { storePurchaseErrorText } from '@/components/subscription';
import { setLang } from '@/lib/i18n';

jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));

const os = Platform.OS;
beforeEach(() => setLang('de'));
afterEach(() => {
  Platform.OS = os;
});

it('Android: a declined card says so, nothing about parental controls', () => {
  Platform.OS = 'android';
  const text = storePurchaseErrorText({ code: '3' });
  expect(text).toMatch(/^Google Play hat den Kauf abgelehnt\. Es wurde nichts berechnet\./);
  expect(text).not.toMatch(/Jugendschutz/);
});

it('iOS: code 3 still means that purchases are blocked on the device', () => {
  Platform.OS = 'ios';
  expect(storePurchaseErrorText({ code: '3' })).toMatch(/Jugendschutz/);
});
