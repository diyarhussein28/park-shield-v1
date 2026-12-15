import { describe, expect, it } from 'vitest';
import { ALERT_SOUND_MIN_VERSION, alertSoundFor, appVersionAtLeast } from './app-version';

describe('appVersionAtLeast', () => {
  it('compares numerically, part by part', () => {
    expect(appVersionAtLeast('1.4.0', '1.4.0')).toBe(true);
    expect(appVersionAtLeast('1.10.0', '1.4.0')).toBe(true);
    expect(appVersionAtLeast('2.0.0', '1.4.0')).toBe(true);
    expect(appVersionAtLeast('1.3.9', '1.4.0')).toBe(false);
    expect(appVersionAtLeast('1.4', '1.4.0')).toBe(true);
  });
  it('anything that is no version counts as too old', () => {
    expect(appVersionAtLeast(null, '1.4.0')).toBe(false);
    expect(appVersionAtLeast('', '1.4.0')).toBe(false);
    expect(appVersionAtLeast('dev', '1.4.0')).toBe(false);
    expect(appVersionAtLeast('1.x', '1.4.0')).toBe(false);
    expect(appVersionAtLeast('1..4', '1.4.0')).toBe(false);
    expect(appVersionAtLeast('.1.4', '1.4.0')).toBe(false);
    expect(appVersionAtLeast('1.4.', '1.4.0')).toBe(false);
    expect(appVersionAtLeast('-1.4.0', '1.4.0')).toBe(false);
  });
  it('a version longer than any real one is no version (the device sends it, CI 2026-12-15)', () => {
    expect(appVersionAtLeast('9'.repeat(33), '1.4.0')).toBe(false);
    expect(appVersionAtLeast(`2.${'0.'.repeat(20)}0`, '1.4.0')).toBe(false);
  });
});

describe('alertSoundFor (design 2026-12-15 §B)', () => {
  it('our sound from app 1.4.0 on', () => {
    expect(ALERT_SOUND_MIN_VERSION).toBe('1.4.0');
    expect(alertSoundFor('1.4.0', 'lights_on')).toBe('alert');
    expect(alertSoundFor('1.3.0', 'lights_on')).toBeUndefined();
    expect(alertSoundFor(null, 'lights_on')).toBeUndefined();
  });
  it('never for „Ich warte“ („Bin gleich zurück“, never escalated)', () => {
    expect(alertSoundFor('1.4.0', 'waiting')).toBeUndefined();
  });
});
