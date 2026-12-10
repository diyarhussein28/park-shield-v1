import { LOCALES, lookupMessage, messages } from '@parkshield/i18n';
import { describe, expect, it } from 'vitest';
import { SETTING_KEYS } from './settings-registry';

// The ops settings page shows `opsSettings.k_<key>`; a missing label showed the raw key, one long word
// that made the page 375 px wide on a 320 px screen (E2E a11y sweep, 2026-12-10).
describe('settings registry', () => {
  it('every setting has an ops label in every language', () => {
    for (const locale of LOCALES) {
      const missing = SETTING_KEYS.filter(
        (key) =>
          lookupMessage(messages[locale], `opsSettings.k_${key.replace(/\./g, '_')}`) === undefined,
      );
      expect({ locale, missing }).toEqual({ locale, missing: [] });
    }
  });
});
