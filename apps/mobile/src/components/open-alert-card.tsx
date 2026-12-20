import { lang } from '@/lib/i18n';
import type { AlertListItem } from '@/lib/types';

/** German „…“, English “…”. */
export const quoted = (s: string) => (lang() === 'en' ? `“${s}”` : `„${s}“`);

/**
 * Open = the owner has not answered „Ich komme“, did not close it („Erledigt“) and it has not expired
 * (seen alone is still open). The Warnungen tab's „Offen“ filter, its count and the row's chip; the
 * Start card keeps the store's own count (`openAlertCount`).
 */
export const isOpen = (a: AlertListItem) =>
  !a.acknowledged && !a.resolved && a.status !== 'expired';
