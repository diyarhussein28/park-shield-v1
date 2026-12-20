import { pt } from './portal-i18n';

it('uses the website texts, with ICU dates and plurals', () => {
  expect(pt('cancel.title')).toBe('Verträge hier kündigen');
  expect(pt('account.endsOn', { date: new Date('2027-11-19T12:00:00Z') })).toMatch(
    /19\. November 2027/,
  );
});

it('says „den inklusiven Aufkleber“ in the Fahrzeuge step (owner recording 2026-12-20)', () => {
  expect(pt('portal.how1Text')).toContain('den inklusiven Aufkleber bestellen');
  // the same adjective ending in the portal's other two sentences
  expect(pt('setup.decalText')).toContain('Ihren inklusiven Aufkleber');
  expect(pt('order.used')).toContain('Ihr inklusiver Aufkleber');
  for (const key of ['portal.how1Text', 'setup.decalText', 'order.used'] as const)
    expect(pt(key)).not.toMatch(/inklusive Aufkleber/);
});
