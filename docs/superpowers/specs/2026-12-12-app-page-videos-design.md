# Two videos on the „Get the app“ page (`/app`) — short design

_2026-12-12. Owner request; layout „side by side“ chosen by the owner the same day._

## Why

`/app` is where the website sends everyone who wants ParkShield (header button „Get the app“, old
`/anmelden` and `/konto/*` links). Today it is text plus store badges. Two existing marketing videos
should show what the product is and how quick the start is, so more visitors tap a store badge.

## Goals / non-goals / anti-goals

- Goal: the product hero video and the „So geht's“ video on `/app`, store badges stay the main action.
- Non-goal: video on other pages, a video gallery, analytics on plays.
- Anti-goals: any third-party player or host (YouTube, Vimeo, CDN) — privacy promise, CSP
  `default-src 'self'`; a heavy page on mobile data; sound that starts on its own; motion that cannot
  be stopped (WCAG 2.2.2, release gate).

## Approaches (owner picked 1)

1. **Side by side (picked).** Hero video next to the text and badges, starts muted and loops; below
   it a „So geht's“ card with a poster and a play button, plays only on tap, with sound.
2. Tabs over one player („Was ist ParkShield?“ / „So geht's“): compact, second video less visible.
3. Lightbox: two posters open a full-screen player: lightest page, one more tap, hidden value.
Collapse sections were dropped: a hidden video rarely gets played.

## Design

```
Desktop (container widens from max-w-2xl to max-w-5xl)
┌──────────────────────────────┬───────────────┐
│ lead text                    │  ┌─────────┐  │
│ „In der App“ ✓ list (4)      │  │ hero    │  │  9:16 in a rounded phone-like frame,
│ [App Store] [Google Play]    │  │ video   │  │  muted autoplay loop, ⏸/▶ and 🔇/🔊 buttons
└──────────────────────────────┴──┴─────────┴──┘
┌──────────────────────────────────────────────┐
│ So geht's – in 35 Sekunden    [poster ▶]      │  tap to play inline, native controls, sound on
└──────────────────────────────────────────────┘
[ No sign-in needed: cancel / withdraw / help ]  (unchanged)

Mobile: lead + list + badges → hero video (max ~60vh) → So geht's card → links card
```

Rules:
- Hero: `autoplay muted loop playsinline`, `preload="metadata"`, poster frame; a visible pause/play
  button (24 px+, keyboard, focus ring) and a sound on/off button. `prefers-reduced-motion: reduce`
  → no autoplay, poster with a play button.
- „So geht's“: `preload="none"`, poster, plays on tap with native `controls`; never autoplays.
- Files served by our own web app from `apps/web/public/videos/` (CSP needs no change: media falls
  back to `default-src 'self'`). Re-encoded with ffmpeg to 720×1280 H.264 + AAC, `+faststart`,
  target ≤ ~5 MB each (originals: 16 MB / 7.7 MB); posters as WebP.
- Captions: the hero has burned-in subtitles; the „So geht's“ video is screen recordings with on-screen
  text (sound to be confirmed as music only, else it needs captions).
- All texts (headings, button labels, `aria-label`s, video titles) through `packages/i18n`, DE + EN.
- E2E: `expectAccessible` on `/app` stays green; reflow at 320 px.

## Known gap (owner decision 2026-12-12)

- **The „So geht's“ video is out of date:** step 4 shows „19,99 € im Jahr – alles inklusive“ without
  „oder einmalig 29,99 € (Lifetime)“. The owner decided to use both videos **as they are for now**;
  swapping in an updated render later is just replacing the file in `apps/web/public/videos/`.

## Left to the builder

Exact spacing, the poster frame choice, the encode settings within the size target, component split.
