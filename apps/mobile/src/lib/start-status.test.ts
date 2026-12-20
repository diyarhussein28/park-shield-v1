import type { SetupNext } from './start-status';
import { startStatus } from './start-status';

const next: SetupNext = {
  key: 'decal',
  done: false,
  title: 'Aufkleber bestellen',
  go: 'Bestellen',
  href: { pathname: '/fahrzeug/drucken/[id]', params: { id: 'v1', bestellen: '1' } },
};
const none = { openAlertId: null, beRightBackUntil: null, next: null };

describe('startStatus: the one card on Start', () => {
  it('an open alert beats everything and opens that alert', () => {
    expect(
      startStatus({ openAlertId: 'a1', beRightBackUntil: '2027-01-01T10:00:00Z', next }),
    ).toEqual({ kind: 'alert', target: { pathname: '/alerts/[id]', params: { id: 'a1' } } });
  });

  it('„Bin gleich zurück“ beats the set-up step', () => {
    expect(startStatus({ ...none, beRightBackUntil: '2027-01-01T10:00:00Z', next })).toEqual({
      kind: 'brb',
    });
  });

  it('the next set-up step comes third and keeps its target', () => {
    expect(startStatus({ ...none, next })).toEqual({ kind: 'setup', target: next.href });
  });

  it('otherwise all quiet', () => {
    expect(startStatus(none)).toEqual({ kind: 'quiet' });
  });
});
