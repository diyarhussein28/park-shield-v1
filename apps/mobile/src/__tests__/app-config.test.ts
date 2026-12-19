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
