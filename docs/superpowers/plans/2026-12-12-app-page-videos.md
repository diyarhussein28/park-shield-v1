# Two videos on the /app page — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the product hero video (muted autoplay loop) beside the app intro and the „So geht's“ video (tap to play) below it on `/app`.

**Architecture:** Both videos are re-encoded once with ffmpeg and served as static files from `apps/web/public/videos/` by our own web app (no third-party host, CSP unchanged). One small client component `AppVideos` renders a `HeroVideo` (autoplay only without reduced motion, pause/play and sound buttons) and a `HowToVideo` card (poster, native controls, `preload="none"`); `app-account.tsx` switches to a two-column layout.

**Tech Stack:** Next.js 16 (App Router, client component), Tailwind v4, `@parkshield/ui`, `packages/i18n`, Playwright E2E + axe, ffmpeg (from `imageio_ffmpeg` on the dev machine, any ffmpeg ≥ 6 works).

**Spec:** `docs/superpowers/specs/2026-12-12-app-page-videos-design.md`

## Global Constraints

- No third-party host or player; files only under `apps/web/public/videos/`; `apps/web/proxy.ts` CSP unchanged.
- Sound never starts on its own: hero autoplays `muted`; „So geht's“ never autoplays.
- `prefers-reduced-motion: reduce` → hero does not autoplay (poster + play button).
- Hero motion can be paused (WCAG 2.2.2); every button ≥ 24 px target (use `min-h-12` like the site), visible focus.
- All UI text through `packages/i18n`, `de.ts` first, same keys in `en.ts`; texts use „Sie“.
- Encodes: 720×1280 H.264 (`yuv420p`, `+faststart`) + AAC 128 kb/s, each file ≤ 5 MB; posters WebP.
- The „So geht's“ video is used as it is (owner decision 2026-12-12), although it lacks the Lifetime price.
- No horizontal scroll at 320 px; `expectAccessible('/app')` stays green.

## Review Focus

- Reduced-motion visitor: hero must not move until they press play → E2E in Task 2.
- Keyboard/screen-reader user: pause and sound buttons have names that change with state (`aria-pressed` or swapped label) → E2E in Task 2.
- 320 px phone: the 9:16 hero must not push the store badges off-screen or overflow → hero after badges on mobile, `max-h-[60vh]`; covered by the existing a11y 320 px reflow sweep (`/app` already listed).
- Slow mobile data: „So geht's“ must not download before a tap → `preload="none"`, E2E asserts no request to `sogehts` before click in Task 2.
- Autoplay refused by the browser (Low Power Mode, policy): `play()` rejection must leave the poster and a working play button, not a frozen „playing“ state → handled in Task 2 (`.catch` sets paused); E2E stubs `HTMLMediaElement.prototype.play` to reject.

---

### Task 1: Encode the videos and posters

**Files:**
- Create: `apps/web/public/videos/parkshield-hero.mp4`, `apps/web/public/videos/parkshield-hero.webp`
- Create: `apps/web/public/videos/so-gehts.mp4`, `apps/web/public/videos/so-gehts.webp`

**Interfaces:**
- Produces: the four public URLs `/videos/parkshield-hero.{mp4,webp}`, `/videos/so-gehts.{mp4,webp}` used by Task 2.

Sources: `C:\Users\dodo\Downloads\park-ads\videos up to 20s\parkshield-product-hero-9x16.mp4` (29.9 s, 16 MB, mono voice track with burned-in subtitles) and `C:\Users\dodo\Downloads\park-ads\Posts\so gehts\sogehts-video-9x16.mp4` (35 s, 7.7 MB).

- [ ] **Step 1: Encode both videos**

```bash
FF=<path to ffmpeg>
"$FF" -y -i "<hero source>" -vf "scale=720:1280" -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 128k apps/web/public/videos/parkshield-hero.mp4
"$FF" -y -i "<so gehts source>" -vf "scale=720:1280" -c:v libx264 -preset slow -crf 28 -pix_fmt yuv420p -movflags +faststart -c:a aac -b:a 128k apps/web/public/videos/so-gehts.mp4
```

- [ ] **Step 2: Check sizes** — both files ≤ 5 MB (`ls -la apps/web/public/videos`). If not, raise `-crf` by 2 and repeat.

- [ ] **Step 3: Posters** — hero: the frame at 1.0 s (sticker on blue, „Ein Aufkleber.“); „So geht's“: the frame at 0.5 s (cover „In 5 Minuten geschützt.“):

```bash
"$FF" -y -ss 1 -i apps/web/public/videos/parkshield-hero.mp4 -frames:v 1 -c:v libwebp -quality 80 apps/web/public/videos/parkshield-hero.webp
"$FF" -y -ss 0.5 -i apps/web/public/videos/so-gehts.mp4 -frames:v 1 -c:v libwebp -quality 80 apps/web/public/videos/so-gehts.webp
```

Expected: two WebP files, 720×1280, each < 150 KB; look at both to confirm the frame.

(Committed together with Task 2, which first makes them used.)

### Task 2: `AppVideos` component, texts, layout and E2E

**Files:**
- Create: `apps/web/components/app-videos.tsx`
- Modify: `apps/web/app/app/app-account.tsx`, `apps/web/components/icons.tsx`, `packages/i18n/src/messages/de.ts`, `packages/i18n/src/messages/en.ts`
- Test: `e2e/tests/app-videos.spec.ts`

**Interfaces:**
- Consumes: the four URLs from Task 1.
- Produces: `export function HeroVideo(): JSX.Element` and `export function HowToVideo(): JSX.Element` in `apps/web/components/app-videos.tsx`.

i18n keys under `appPage` (DE verbatim; EN in brackets):
- `heroVideoLabel`: „Video: ParkShield in 30 Sekunden“ („Video: ParkShield in 30 seconds“)
- `videoPause`: „Video anhalten“ („Pause video“) · `videoPlay`: „Video abspielen“ („Play video“)
- `soundOn`: „Ton einschalten“ („Turn sound on“) · `soundOff`: „Ton ausschalten“ („Turn sound off“)
- `howToTitle`: „So geht's – in 35 Sekunden“ („How it works – in 35 seconds“)
- `howToText`: „Vom Download bis zum Aufkleber: die sechs Schritte in der App.“ („From download to sticker: the six steps in the app.“)
- `howToPlay`: „Video „So geht's“ abspielen“ („Play the „How it works“ video“)

Icons: add `volume` (speaker with waves) and `volumeOff` (speaker with ×) paths to `icons.tsx`, 24 px stroke style like the others.

- [ ] **Step 1: Write the failing E2E** `e2e/tests/app-videos.spec.ts` (project `desktop-chrome` only, German):

```ts
test('hero video autoplays muted and can be paused', async ({ page }) => {
  await page.goto('/app'); await page.waitForLoadState('networkidle');
  const hero = page.locator('video[data-video="hero"]');
  await expect(hero).toHaveJSProperty('muted', true);
  await expect.poll(() => hero.evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);
  await page.getByRole('button', { name: 'Video anhalten' }).click();
  await expect.poll(() => hero.evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await expect(page.getByRole('button', { name: 'Video abspielen' })).toBeVisible();
  await page.getByRole('button', { name: 'Ton einschalten' }).click();
  await expect(hero).toHaveJSProperty('muted', false);
});

test('reduced motion: hero does not autoplay', async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: 'reduce', locale: 'de-DE' });
  const page = await ctx.newPage(); await page.goto('/app'); await page.waitForLoadState('networkidle');
  await expect.poll(() => page.locator('video[data-video="hero"]').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await expect(page.getByRole('button', { name: 'Video abspielen' })).toBeVisible();
  await ctx.close();
});

test('autoplay refused: hero shows a working play button', async ({ page }) => {
  await page.addInitScript(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new Error('NotAllowedError')); });
  await page.goto('/app'); await page.waitForLoadState('networkidle');
  await expect(page.getByRole('button', { name: 'Video abspielen' })).toBeVisible();
});

test('So geht\'s video loads nothing before a tap and plays with controls', async ({ page }) => {
  const hits: string[] = []; page.on('request', (r) => { if (r.url().includes('/videos/so-gehts.mp4')) hits.push(r.url()); });
  await page.goto('/app'); await page.waitForLoadState('networkidle');
  expect(hits).toHaveLength(0);
  await expect(page.getByRole('heading', { name: 'So geht\'s – in 35 Sekunden' })).toBeVisible();
  await page.getByRole('button', { name: 'Video „So geht\'s“ abspielen' }).click();
  const how = page.locator('video[data-video="howto"]');
  await expect(how).toHaveAttribute('controls', '');
  await expect.poll(() => how.evaluate((v: HTMLVideoElement) => v.paused)).toBe(false);
});
```

- [ ] **Step 2: Run it, expect FAIL** — `cd e2e && npx playwright test tests/app-videos.spec.ts --project=desktop-chrome` (dev stack running). Expected: no `video[data-video="hero"]`.

- [ ] **Step 3: Add the i18n keys** to `de.ts` then `en.ts` (texts above); `npm test -w packages/i18n` passes the parity test.

- [ ] **Step 4: Implement `HeroVideo` and `HowToVideo`** in `apps/web/components/app-videos.tsx` (`'use client'`):
  - `HeroVideo`: `<video data-video="hero" src="/videos/parkshield-hero.mp4" poster="/videos/parkshield-hero.webp" muted loop playsInline preload="metadata" aria-label={t('appPage.heroVideoLabel')}>` inside a rounded phone-like frame (`aspect-[9/16]`, `max-h-[60vh]` on mobile, `rounded-[2rem]`, border, shadow). On mount (deferred `setTimeout(…,0)` like `landing-demo.tsx`): if not `matchMedia('(prefers-reduced-motion: reduce)')`, call `play()`; state `playing` from the element's `play`/`pause` events; `play().catch(() => setPlaying(false))`. Two buttons under the frame (`min-h-12`, `rounded-full`, same style as the landing demo button): pause/play (`Icon pause|play`, label `videoPause|videoPlay`) and sound (`Icon volume|volumeOff`, label `soundOn|soundOff`, toggles `muted`).
  - `HowToVideo`: `Card` with `Heading level={2}` `howToTitle`, `Text muted` `howToText`; until tapped a `<button>` with the poster image (`/videos/so-gehts.webp`, `alt=""`) and a centred round play icon, `aria-label={t('appPage.howToPlay')}`; on tap render `<video data-video="howto" src="/videos/so-gehts.mp4" poster=… controls playsInline preload="none" autoPlay>` in its place (autoPlay after a user gesture keeps sound). Max width ~ 360 px, centred.

- [ ] **Step 5: Layout in `app-account.tsx`** — container `max-w-2xl` → `max-w-5xl`; first card becomes a grid `lg:grid-cols-[1fr_auto] lg:items-center gap-8`: left column the current lead/list/badges, right column `<HeroVideo />` (on mobile it comes after the badges). Then `<HowToVideo />`, then the unchanged „Ohne Anmeldung möglich“ card.

- [ ] **Step 6: Run the E2E, expect PASS** — same command as Step 2; then `npx playwright test tests/a11y.spec.ts -g "/app"` (desktop + 320 px) PASS.

- [ ] **Step 7: Checks** — `npm run lint`, `npm run typecheck`, `npm run format:check` green.

- [ ] **Step 8: Commit and push** (owner rule: commit + push to `main` after each finished part), with `docs/handover.md` updated (new section: videos on `/app`, sources, encode command from Task 1, „So geht's“ lacks Lifetime — replace `so-gehts.mp4`/`.webp` when a new render exists) and the spec + this plan:

```bash
git add -- apps/web/public/videos apps/web/components/app-videos.tsx apps/web/components/icons.tsx apps/web/app/app/app-account.tsx packages/i18n/src/messages/de.ts packages/i18n/src/messages/en.ts e2e/tests/app-videos.spec.ts docs/handover.md docs/superpowers/specs/2026-12-12-app-page-videos-design.md docs/superpowers/plans/2026-12-12-app-page-videos.md
git commit -m "feat(web): product hero and So geht's videos on /app"
git push origin main
```

### Task 3: Verify in the browser (no deploy)

- [ ] **Step 1:** With `npm run dev`, open `http://localhost:3000/app` in the preview at desktop width and at 375 px: hero plays muted next to the text (desktop) / after the badges (mobile); pause, sound and the „So geht's“ tap work; screenshot both widths for the owner.
- [ ] **Step 2:** Report to the owner. Deploying to `park-shield.de` (new tag `v1.0.15`, `infra/single/deploy.sh`) is a separate step after the owner's OK.
