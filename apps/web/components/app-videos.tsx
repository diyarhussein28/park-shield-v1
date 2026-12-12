'use client';

import { Card, Heading, Stack, Text, useI18n } from '@parkshield/ui';
import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Icon } from './icons';

// Re-encoded once with ffmpeg (720×1280 H.264 + AAC, +faststart) from the marketing originals and
// served by our own web app: no third-party player, CSP unchanged (docs/handover.md, videos on /app).
const HERO = { src: '/videos/parkshield-hero.mp4', poster: '/videos/parkshield-hero.webp' };
// The voice-over of „So geht's“ is German; its captions (WCAG 1.2.2) are a WebVTT file next to it.
const HOWTO = {
  src: '/videos/so-gehts.mp4',
  poster: '/videos/so-gehts.webp',
  captions: '/videos/so-gehts.de.vtt',
};

const roundButton =
  'inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-full border-2 border-border-strong px-4 font-semibold hover:bg-bg';

/**
 * The product video next to the app intro. It starts by itself only muted and never with reduced
 * motion, and it can be paused and unmuted (WCAG 2.2.2, no sound without a tap). A refused autoplay
 * (power saving, browser policy) leaves the poster and a working play button.
 */
export function HeroVideo() {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    v.addEventListener('play', onPlay);
    v.addEventListener('pause', onPause);
    v.muted = true;
    // Deferred so the effect does not set state synchronously (react-hooks/set-state-in-effect).
    const start = setTimeout(() => {
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        v.play().catch(() => setPlaying(false));
      }
    }, 0);
    return () => {
      clearTimeout(start);
      v.removeEventListener('play', onPlay);
      v.removeEventListener('pause', onPause);
    };
  }, []);

  const togglePlay = () => {
    const v = video.current;
    if (!v) return;
    if (playing) v.pause();
    else v.play().catch(() => setPlaying(false));
  };
  const toggleSound = () => {
    const v = video.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="aspect-[9/16] h-[min(60vh,391px)] overflow-hidden rounded-[2rem] border-4 border-border-strong bg-black shadow-xl lg:h-[min(70vh,462px)]">
        <video
          ref={video}
          data-video="hero"
          src={HERO.src}
          poster={HERO.poster}
          muted
          loop
          playsInline
          preload="metadata"
          aria-label={t('appPage.heroVideoLabel')}
          className="size-full object-cover"
        />
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        <button type="button" onClick={togglePlay} className={roundButton}>
          <Icon name={playing ? 'pause' : 'play'} className="size-4" />
          {playing ? t('appPage.videoPause') : t('appPage.videoPlay')}
        </button>
        <button type="button" onClick={toggleSound} className={roundButton}>
          <Icon name={muted ? 'volume' : 'volumeOff'} className="size-4" />
          {muted ? t('appPage.soundOn') : t('appPage.soundOff')}
        </button>
      </div>
    </div>
  );
}

/**
 * „So geht's“: a poster until the visitor taps it, so nothing is downloaded before (mobile data);
 * then the video with the browser's own controls and sound. It never starts by itself.
 */
export function HowToVideo() {
  const { t } = useI18n();
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const v = video.current;
    if (!started || !v) return;
    v.focus();
    v.play().catch(() => undefined); // the controls stay usable if the browser refuses
  }, [started]);

  return (
    <Card>
      <Stack gap={3}>
        <Heading level={2} className="text-lg">
          {t('appPage.howToTitle')}
        </Heading>
        <Text muted>{t('appPage.howToText')}</Text>
        <div className="mx-auto aspect-[9/16] w-full max-w-[300px]">
          {started ? (
            <video
              ref={video}
              data-video="howto"
              src={HOWTO.src}
              poster={HOWTO.poster}
              controls
              playsInline
              preload="none"
              aria-label={t('appPage.howToTitle')}
              className="size-full rounded-2xl bg-black object-cover"
            >
              <track
                kind="captions"
                src={HOWTO.captions}
                srcLang="de"
                label={t('appPage.captionsLabel')}
                default
              />
            </video>
          ) : (
            <button
              type="button"
              onClick={() => setStarted(true)}
              aria-label={t('appPage.howToPlay')}
              className="group relative block size-full cursor-pointer overflow-hidden rounded-2xl bg-black"
            >
              <Image
                src={HOWTO.poster}
                alt=""
                width={720}
                height={1280}
                className="size-full object-cover"
              />
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid size-16 place-items-center rounded-full bg-primary text-primary-fg shadow-lg transition group-hover:scale-105">
                  <Icon name="play" className="size-7" />
                </span>
              </span>
            </button>
          )}
        </div>
      </Stack>
    </Card>
  );
}
