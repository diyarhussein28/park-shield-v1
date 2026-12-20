import type { AlertListItem } from './types';

/**
 * Open = the owner has not answered „Ich komme“, did not close it („Erledigt“) and it has not expired
 * (seen alone is still open). One meaning everywhere: the Warnungen tab's „Offen“ filter, its count and
 * the row's chip, the store's count (`openAlertCount`) and Start's status card.
 */
export const isOpen = (a: AlertListItem): boolean =>
  !a.acknowledged && !a.resolved && a.status !== 'expired';
