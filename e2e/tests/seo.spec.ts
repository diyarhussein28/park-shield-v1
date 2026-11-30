import { expect, test } from '@playwright/test';

// robots.txt and sitemap.xml (2026-11-30). The dev and CI stacks run without SITE_NOINDEX.
test.describe('search engines', () => {
  test('robots.txt allows the public pages, keeps personal links out and names the sitemap', async ({
    request,
  }) => {
    const res = await request.get('/robots.txt');
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain('Allow: /');
    for (const path of ['/s/', '/v/', '/auth/', '/app/', '/dev/']) {
      expect(body).toContain(`Disallow: ${path}`);
    }
    expect(body).not.toMatch(/^Disallow: \/$/m);
    expect(body).toMatch(/Sitemap: https?:\/\/\S+\/sitemap\.xml/);
  });

  test('sitemap.xml lists the home page, the help articles and the legal pages, never a scanner link', async ({
    request,
  }) => {
    const res = await request.get('/sitemap.xml');
    expect(res.status()).toBe(200);
    const body = await res.text();
    const urls = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]!).pathname);
    expect(urls[0]).toBe('/');
    for (const path of [
      '/app',
      '/hilfe',
      '/hilfe/aufkleber-testen',
      '/impressum',
      '/datenschutz',
      '/agb',
    ]) {
      expect(urls).toContain(path);
    }
    expect(urls.some((u) => /^\/(s|v|auth|dev)\//.test(u))).toBe(false);
    // Every listed page answers 200 (no redirect, no 404).
    for (const path of urls) {
      const page = await request.get(path, { maxRedirects: 0 });
      expect(page.status(), path).toBe(200);
    }
  });
});
