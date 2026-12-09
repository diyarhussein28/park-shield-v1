import type { MessageKey } from '@parkshield/i18n';
import { errorCode } from '@/lib/format';

/** An ops API error code (`promo_exists`, `dates_order`, …) as a German sentence. */
export function promoError(t: (k: MessageKey) => string, err: unknown): string {
  const code = errorCode(err);
  return code && /^[a-z_]+$/.test(code) ? t(`opsPromo.err_${code}` as MessageKey) : t('ops.error');
}
