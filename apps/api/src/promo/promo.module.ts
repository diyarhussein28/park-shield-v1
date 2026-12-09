import { AppleCodesService } from './apple-codes.service';
import { PromoCheckService } from './promo-check.service';
import { PromoMatchService } from './promo-match.service';

/**
 * Store coupons. Plain provider list instead of a Nest module: SettingsService is provided per app (not
 * global), so these services must live in the same module as it. Tasks 5 and 7 add their services here.
 */
export const promoProviders = [AppleCodesService, PromoCheckService, PromoMatchService];
