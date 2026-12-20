import { LOCALES, lookupMessage, messages } from '@parkshield/i18n';
import { FUNNEL_STEPS } from '@parkshield/shared';
import { describe, expect, it } from 'vitest';

// The ops dashboard lists every step of FUNNEL_STEPS (ops/overview.service.ts) and shows `ops.funnel_<step>`;
// the translator returns the raw key when a label is missing, so a new step must get a label in every language.
describe('sign-up funnel steps', () => {
  it('every step has an ops dashboard label in every language', () => {
    for (const locale of LOCALES) {
      const missing = FUNNEL_STEPS.filter(
        (step) => lookupMessage(messages[locale], `ops.funnel_${step}`) === undefined,
      );
      expect({ locale, missing }).toEqual({ locale, missing: [] });
    }
  });
});
