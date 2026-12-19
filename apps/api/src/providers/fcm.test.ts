import { describe, expect, it } from 'vitest';
import type { AppPushMessage } from './ports';
import { fcmBody } from './fcm';

const base: AppPushMessage = {
  token: 'device-token',
  title: 'ParkShield',
  body: 'Neue Warnung zu Ihrem Fahrzeug. Tippen Sie für Details.',
  data: { alertId: '00000000-0000-4000-8000-000000000000', kind: 'alert' },
  urgent: true,
  ttlSeconds: 7200,
};

describe('fcmBody and our own alert sound (design 2026-12-15 §B)', () => {
  it('sound alert: Android channel alerts_v2 with ps_alert, iOS ps_alert.wav', () => {
    const b = fcmBody({ ...base, sound: 'alert' });
    expect(b.message.android.notification).toMatchObject({
      channel_id: 'alerts_v2',
      sound: 'ps_alert',
    });
    expect(b.message.apns.payload.aps.sound).toBe('ps_alert.wav');
  });

  it('sound alarm: Android channel alerts_v3 with ps_alarm, iOS ps_alarm.wav (2026-12-19)', () => {
    const b = fcmBody({ ...base, sound: 'alarm' });
    expect(b.message.android.notification).toMatchObject({
      channel_id: 'alerts_v3',
      sound: 'ps_alarm',
    });
    expect(b.message.apns.payload.aps.sound).toBe('ps_alarm.wav');
  });

  it('without a sound: the channel alerts and the default sound, as before', () => {
    const b = fcmBody(base);
    expect(b.message.android.notification.channel_id).toBe('alerts');
    expect(b.message.android.notification).not.toHaveProperty('sound');
    expect(b.message.apns.payload.aps.sound).toBe('default');
  });
});
