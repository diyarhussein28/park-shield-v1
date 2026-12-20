/* eslint-disable @typescript-eslint/no-require-imports -- the config is loaded fresh per case */
import type { ConfigContext, ExpoConfig } from 'expo/config';

const ANALYTICS = ['@react-native-firebase/analytics', { ios: { withoutAdIdSupport: true } }];

test('the analytics module is built without the advertising id even when the Firebase files are missing', () => {
  // RNFBAnalytics is autolinked on iOS from package.json alone; without the plugin's Podfile flag a build
  // without GoogleService-Info.plist would pull in the IDFA-capable FirebaseAnalytics product (review 2026-12-19).
  const env = { ...process.env };
  process.env.GOOGLE_SERVICE_PLIST = '/nonexistent/GoogleService-Info.plist';
  process.env.GOOGLE_SERVICES_JSON = '/nonexistent/google-services.json';
  try {
    jest.isolateModules(() => {
      const make = (require('../../app.config') as { default: (c: ConfigContext) => ExpoConfig })
        .default;
      const plugins = make({ config: {} } as ConfigContext).plugins ?? [];
      expect(plugins).toContainEqual(ANALYTICS);
      expect(plugins).not.toContain('@react-native-firebase/app');
    });
  } finally {
    process.env = env;
  }
});

it('bundles the redesign images', () => {
  const files = [
    'hero-car.jpg',
    'owner-walking.jpg',
    'nfc-tap.jpg',
    'sticker-apply.jpg',
    'sticker-envelope.jpg',
    'sticker-80x80.png',
  ];
  for (const f of files) {
    expect(() => require(`../../assets/images/${f}`)).not.toThrow();
  }
});

it('starts dark with the navy splash', () => {
  // Redesign 2027 (Task 18): the app is always dark, so the native splash is the intro's first frame:
  // the same navy (tokens introBg) and the same shield, centred. A native change: only a new build has it.
  jest.isolateModules(() => {
    const make = (require('../../app.config') as { default: (c: ConfigContext) => ExpoConfig })
      .default;
    const cfg = make({ config: {} } as ConfigContext);
    expect(cfg.userInterfaceStyle).toBe('dark');
    expect(cfg.version).toBe('1.7.0');
    const splash = (cfg.plugins ?? []).find(
      (p) => Array.isArray(p) && p[0] === 'expo-splash-screen',
    );
    expect(splash).toEqual([
      'expo-splash-screen',
      {
        image: './assets/splash-shield.png',
        imageWidth: 150,
        resizeMode: 'contain',
        backgroundColor: '#070c18',
        dark: { image: './assets/splash-shield.png', backgroundColor: '#070c18' },
      },
    ]);
    // the same navy as the intro's background token
    const { dark } = require('../theme/tokens') as { dark: { introBg: string } };
    expect(dark.introBg).toBe('#070c18');
  });
});
