import { expect, test, type Page } from '@playwright/test';

/**
 * The two videos on /app (2026-12-12, docs/superpowers/specs/2026-12-12-app-page-videos-design.md):
 * the product hero starts muted on its own (never with reduced motion) and can be paused and unmuted;
 * „So geht's“ loads nothing until it is tapped. Playwright's Chromium has no H.264/AAC, so the media
 * calls are recorded instead of really playing: `play()` resolves (or rejects, for a refused autoplay)
 * and fires the element's own play/pause events like a browser does.
 */
async function recordMedia(page: Page, refuse = false) {
  await page.addInitScript((refuseAutoplay) => {
    const w = window as unknown as { mediaCalls: string[] };
    w.mediaCalls = [];
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      const kind = this.dataset.video ?? '?';
      w.mediaCalls.push(`play:${kind}:${this.muted ? 'muted' : 'sound'}`);
      if (refuseAutoplay) return Promise.reject(new DOMException('blocked', 'NotAllowedError'));
      this.dispatchEvent(new Event('play'));
      return Promise.resolve();
    };
    HTMLMediaElement.prototype.pause = function (this: HTMLMediaElement) {
      w.mediaCalls.push(`pause:${this.dataset.video ?? '?'}`);
      this.dispatchEvent(new Event('pause'));
    };
  }, refuse);
}
const calls = (page: Page) =>
  page.evaluate(() => (window as unknown as { mediaCalls: string[] }).mediaCalls);

test.describe('videos on /app', () => {
  test.skip(({ isMobile }) => isMobile, 'player logic is the same on both; one project is enough');

  test('the hero video starts muted, can be paused and unmuted', async ({ page }) => {
    await recordMedia(page);
    await page.goto('/app');
    await page.waitForLoadState('networkidle');
    await expect.poll(() => calls(page)).toContain('play:hero:muted');
    await page.getByRole('button', { name: 'Video anhalten' }).click();
    await expect.poll(() => calls(page)).toContain('pause:hero');
    await expect(page.getByRole('button', { name: 'Video abspielen' })).toBeVisible();
    await page.getByRole('button', { name: 'Ton einschalten' }).click();
    await expect(page.locator('video[data-video="hero"]')).toHaveJSProperty('muted', false);
    await expect(page.getByRole('button', { name: 'Ton ausschalten' })).toBeVisible();
  });

  test('with reduced motion the hero video does not start by itself', async ({ browser }) => {
    const ctx = await browser.newContext({ reducedMotion: 'reduce', locale: 'de-DE' });
    const page = await ctx.newPage();
    await recordMedia(page);
    await page.goto('/app');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('button', { name: 'Video abspielen' })).toBeVisible();
    expect(await calls(page)).toEqual([]);
    await ctx.close();
  });

  test('a refused autoplay leaves a working play button', async ({ page }) => {
    await recordMedia(page, true);
    await page.goto('/app');
    await page.waitForLoadState('networkidle');
    await expect.poll(() => calls(page)).toContain('play:hero:muted');
    await expect(page.getByRole('button', { name: 'Video abspielen' })).toBeVisible();
  });

  test("the So geht's video loads nothing before a tap, then plays with controls", async ({
    page,
  }) => {
    await recordMedia(page);
    const fetched: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/videos/so-gehts.mp4')) fetched.push(r.url());
    });
    await page.goto('/app');
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { name: 'So geht’s – in 35 Sekunden' })).toBeVisible();
    expect(fetched).toEqual([]);
    expect(await page.locator('video[data-video="howto"]').count()).toBe(0);
    await page.getByRole('button', { name: 'Video „So geht’s“ abspielen' }).click();
    const howto = page.locator('video[data-video="howto"]');
    await expect(howto).toHaveAttribute('controls', '');
    await expect.poll(() => calls(page)).toContain('play:howto:sound');
  });

  test("the So geht's video has German captions for its voice-over", async ({ page, request }) => {
    await recordMedia(page);
    await page.goto('/app');
    await page.waitForLoadState('networkidle');
    await page.getByRole('button', { name: 'Video „So geht’s“ abspielen' }).click();
    const track = page.locator('video[data-video="howto"] track');
    await expect(track).toHaveAttribute('kind', 'captions');
    await expect(track).toHaveAttribute('srclang', 'de');
    await expect(track).toHaveAttribute('label', 'Deutsch');
    await expect(track).toHaveAttribute('default', '');
    const res = await request.get((await track.getAttribute('src'))!);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toContain('text/vtt');
    const vtt = await res.text();
    expect(vtt.startsWith('WEBVTT')).toBe(true);
    expect(vtt).toContain('Handynummer bestätigen');
    expect(vtt).toContain('Jetzt im App Store und bei Google Play.');
  });

  test("the So geht's button and video show their focus ring uncut", async ({ page }) => {
    await recordMedia(page);
    await page.goto('/app');
    await page.waitForLoadState('networkidle');
    // The focus outline (theme.css: 3 px, offset 2 px) must fit inside every clipping ancestor.
    const ringFits = (sel: string) =>
      page.locator(sel).evaluate((el) => {
        const cs = getComputedStyle(el);
        const grow = parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset);
        const r = el.getBoundingClientRect();
        for (let p = el.parentElement; p; p = p.parentElement) {
          if (getComputedStyle(p).overflow === 'visible') continue;
          const c = p.getBoundingClientRect();
          if (
            r.left - grow < c.left - 0.5 ||
            r.top - grow < c.top - 0.5 ||
            r.right + grow > c.right + 0.5 ||
            r.bottom + grow > c.bottom + 0.5
          )
            return false;
        }
        return true;
      });
    const button = page.getByRole('button', { name: 'Video „So geht’s“ abspielen' });
    await button.focus();
    expect(await ringFits('button[aria-label="Video „So geht’s“ abspielen"]')).toBe(true);
    await button.click();
    await expect(page.locator('video[data-video="howto"]')).toBeFocused();
    expect(await ringFits('video[data-video="howto"]')).toBe(true);
  });

  test('on a short screen the hero keeps its 9:16 shape (subtitles stay visible)', async ({
    browser,
  }) => {
    const ctx = await browser.newContext({
      viewport: { width: 667, height: 375 },
      locale: 'de-DE',
    });
    const page = await ctx.newPage();
    await recordMedia(page);
    await page.goto('/app');
    await page.waitForLoadState('networkidle');
    const box = await page.locator('video[data-video="hero"]').boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width / box!.height).toBeCloseTo(9 / 16, 1);
    await ctx.close();
  });
});
