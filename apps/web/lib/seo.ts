import { HELP_ARTICLES } from './help-articles';

/**
 * robots.txt and sitemap.xml (2026-11-30, after Search Console reported the old test-server `noindex`).
 * Read at request time: the same image runs with `SITE_NOINDEX=1` on the test server.
 */

/** The public origin, from `WEB_BASE_URL` (production: https://park-shield.de). */
export function siteOrigin(): string {
  return (process.env.WEB_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
}

export const noindex = () => process.env.SITE_NOINDEX === '1';

/**
 * Pages that must never be in a search index: personal links and tokens (scanner page, view links,
 * sign-in and app return flows), dev and design pages, and the forms that act on one person's data.
 */
export const DISALLOWED_PATHS = [
  '/s/',
  '/v/',
  '/v1/',
  '/auth/',
  '/app/',
  '/dev/',
  '/design',
  '/datenschutz-anfrage',
  '/konto-loeschen-abbrechen',
];

/** Public pages for the sitemap, most important first. */
export const SITEMAP_PATHS = [
  '/',
  '/app',
  '/hilfe',
  ...HELP_ARTICLES.map((a) => `/hilfe/${a.slug}`),
  '/hilfe/kontakt',
  '/sicherheit',
  '/barrierefreiheit',
  '/kuendigen',
  '/widerrufen',
  '/impressum',
  '/datenschutz',
  '/agb',
  '/widerruf',
];
