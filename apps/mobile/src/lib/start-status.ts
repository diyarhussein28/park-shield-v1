import type { Href } from 'expo-router';
import type { SetupStep } from './setup';

/** Today's `summary.next` of the set-up guide (no car / sticker steps / not tested). */
export type SetupNext = SetupStep;

export interface StartStatus {
  kind: 'alert' | 'brb' | 'setup' | 'quiet';
  target?: Href;
}

/**
 * Which one card Start shows (redesign 2027, frame 4.1), most important first: an open alert (opens
 * it), then a running „Bin gleich zurück“, then the next set-up step, otherwise „Alles ruhig“.
 */
export function startStatus(s: {
  openAlertId: string | null;
  beRightBackUntil: string | null;
  next: SetupNext | null;
}): StartStatus {
  if (s.openAlertId) {
    return { kind: 'alert', target: { pathname: '/alerts/[id]', params: { id: s.openAlertId } } };
  }
  if (s.beRightBackUntil) return { kind: 'brb' };
  if (s.next) return { kind: 'setup', target: s.next.href };
  return { kind: 'quiet' };
}
