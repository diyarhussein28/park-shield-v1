import { existsSync } from 'node:fs';
import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * ParkShield app (iOS + Android), Expo SDK 58, Continuous Native Generation (no ios/ or android/ in
 * git). Push goes through Firebase Cloud Messaging (iOS through APNs via FCM), so a development or
 * store build is needed for push; Expo Go shows the UI only.
 *
 * Environment (EAS secrets or a local .env):
 *   EXPO_PUBLIC_API_URL   API origin, default https://park-shield.de (local: http://<LAN-IP>:3000)
 *   GOOGLE_SERVICES_JSON  path to google-services.json (Android FCM), default ./firebase/google-services.json
 *   GOOGLE_SERVICE_PLIST  path to GoogleService-Info.plist (iOS), default ./firebase/GoogleService-Info.plist
 *   EXPO_PUBLIC_REVENUECAT_IOS_KEY / EXPO_PUBLIC_REVENUECAT_ANDROID_KEY
 *                         RevenueCat public SDK keys (appl_… / goog_…) for the App Store / Google Play
 *                         subscription (docs/billing-unified.md). Empty, or in Expo Go: the Stripe
 *                         checkout stays as a test-only fallback. Real purchases need a dev/store build.
 *
 * No advertising SDKs. Analytics: Google Analytics for Firebase on iOS only, collection off and every
 * consent denied until the user agrees on /messung (design 2026-12-19); no IDFA (withoutAdIdSupport),
 * linked on iOS only (react-native.config.js). TODO [LEGAL REVIEW] privacy labels, LEGAL_REVIEW.md §23.
 */
const androidFirebase = process.env.GOOGLE_SERVICES_JSON ?? './firebase/google-services.json';
const iosFirebase = process.env.GOOGLE_SERVICE_PLIST ?? './firebase/GoogleService-Info.plist';
const hasFirebase = existsSync(androidFirebase) || existsSync(iosFirebase);
const DOMAIN = 'park-shield.de';
/** iOS asks with this text before Face ID is used for the app lock (German, the source language). */
const FACE_ID_TEXT =
  'ParkShield nutzt Face ID nur, um die App auf diesem Gerät zu entsperren. Ihr Gesicht verlässt das Gerät nie.';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'ParkShield',
  slug: 'parkshield',
  // EAS (builds, secrets, registered devices) belongs to the team account, not a personal one.
  owner: 'and2rows-team',
  version: '1.7.0',
  // EAS Update (2026-11-29, docs/handover.md §37): JavaScript-only changes reach installed apps
  // without a store build. A build only takes updates of its own channel (eas.json: `preview` for
  // test builds, `production` for the stores) and its own runtime version. The runtime version is
  // the app version: raise `version` above whenever a native module, a config plugin or anything in
  // this file changes, or an update would run JavaScript against native code it does not match.
  // (Not the `fingerprint` policy: the Firebase files exist only on EAS, so a fingerprint computed
  // locally by `eas update` would never match the build's.)
  runtimeVersion: { policy: 'appVersion' },
  updates: {
    url: 'https://u.expo.dev/08d05adb-c016-49c3-b5d0-2cac2ca431f9',
    // Never block the start on the network: a downloaded update is used on the next cold start.
    fallbackToCacheTimeout: 0,
    checkAutomatically: 'ON_LOAD',
  },
  orientation: 'portrait',
  icon: './assets/icon.png',
  scheme: 'parkshield',
  // Always dark (redesign 2027, Task 18): the app has one look, so the system's light mode must not turn
  // keyboards, pickers, alerts or the status bar light. Native config: reaches only a new build.
  userInterfaceStyle: 'dark',
  ios: {
    bundleIdentifier: 'de.parkshield.app',
    supportsTablet: false,
    // Universal Links: alert links and the app's sign-in link open the app (AASA on the website).
    associatedDomains: [`applinks:${DOMAIN}`],
    ...(existsSync(iosFirebase) ? { googleServicesFile: iosFirebase } : {}),
    infoPlist: {
      // Photos are saved to the gallery only on the owner's explicit "Speichern".
      NSPhotoLibraryAddUsageDescription:
        'ParkShield speichert ein Foto zu einer Warnung nur, wenn Sie auf „Speichern“ tippen.',
      // App lock (docs/app-redesign.md §6). TODO [LEGAL REVIEW] wording with the privacy labels.
      NSFaceIDUsageDescription: FACE_ID_TEXT,
      ITSAppUsesNonExemptEncryption: false,
      // German is the source language (2026-12-01): without it the App Store listed the app as
      // „Englisch“ only. `locales` below adds de.lproj / en.lproj with the permission texts.
      CFBundleDevelopmentRegion: 'de',
      // Google's ad network id: Apple's SKAdNetwork reports app-campaign installs to Google without any
      // device id (design 2026-12-19); Firebase registers only after consent.
      SKAdNetworkItems: [{ SKAdNetworkIdentifier: 'cstr6suwn9.skadnetwork' }],
    },
    entitlements: {
      // Time-sensitive notifications break through Focus modes (no Critical Alerts: those need a
      // special Apple entitlement and are not used).
      'com.apple.developer.usernotifications.time-sensitive': true,
    },
  },
  android: {
    package: 'de.parkshield.app',
    adaptiveIcon: {
      backgroundColor: '#FFFFFF',
      foregroundImage: './assets/android-icon-foreground.png',
      backgroundImage: './assets/android-icon-background.png',
      monochromeImage: './assets/android-icon-monochrome.png',
    },
    ...(existsSync(androidFirebase) ? { googleServicesFile: androidFirebase } : {}),
    // App Links (verified via assetlinks.json on the website).
    intentFilters: [
      {
        action: 'VIEW',
        autoVerify: true,
        data: [{ scheme: 'https', host: DOMAIN, pathPrefix: '/app' }],
        category: ['BROWSABLE', 'DEFAULT'],
      },
    ],
    permissions: ['POST_NOTIFICATIONS'],
    blockedPermissions: [
      'android.permission.READ_PHONE_STATE',
      'com.google.android.gms.permission.AD_ID',
      // Google Play's photo and video permissions policy (2026-11-30): the car photo comes from the
      // system photo picker and a saved alert photo is written only, so no read access to the gallery.
      // expo-media-library adds these; blocking them changes only the manifest (no runtime bump).
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_AUDIO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.READ_EXTERNAL_STORAGE',
    ],
    predictiveBackGestureEnabled: false,
  },
  plugins: [
    'expo-router',
    'expo-status-bar',
    'expo-secure-store',
    'expo-image',
    // The native splash is the intro's first frame (Task 18): the intro's navy and the real shield, 150 pt,
    // centred (`scripts/splash-assets.ts` renders the whole 32-unit grid, so image width = the intro's
    // MARK). One look for light and dark; the system splash of Android 12+ shows the same image.
    [
      'expo-splash-screen',
      {
        image: './assets/splash-shield.png',
        imageWidth: 150,
        resizeMode: 'contain',
        backgroundColor: '#070c18',
        dark: { image: './assets/splash-shield.png', backgroundColor: '#070c18' },
      },
    ],
    // The heading typeface, embedded in the native build (Expo Go loads it at start instead).
    [
      'expo-font',
      {
        fonts: [
          './assets/fonts/PlusJakartaSans_800ExtraBold.ttf',
          './assets/fonts/PlusJakartaSans_700Bold.ttf',
        ],
      },
    ],
    ['expo-local-authentication', { faceIDPermission: FACE_ID_TEXT }],
    [
      'expo-notifications',
      {
        // Android's small status-bar icon: only the alpha counts, so a white shield on transparent
        // (96 × 96, cut from android-icon-monochrome.png). Without it Android drew the full-bleed app
        // icon as a plain blue ring (2026-12-03). Becomes FCM's default_notification_icon.
        icon: './assets/notification-icon.png',
        color: '#1D4ED8',
        defaultChannel: 'alerts',
        // Our own alert sound (design 2026-12-15 §B): bundled into the native app (iOS bundle, Android
        // res/raw); the API names it per push, Android plays it through the channel alerts_v2.
        sounds: ['./assets/sounds/ps_alert.wav', './assets/sounds/ps_alarm.wav'],
        enableBackgroundRemoteNotifications: false,
      },
    ],
    [
      'expo-media-library',
      {
        savePhotosPermission:
          'ParkShield speichert ein Foto zu einer Warnung nur, wenn Sie auf „Speichern“ tippen.',
        isAccessMediaLocationEnabled: false,
      },
    ],
    // The car photo on Start (Stage 4.2): picked from the library, kept on the device only, never
    // uploaded. No camera, no microphone.
    [
      'expo-image-picker',
      {
        photosPermission:
          'ParkShield zeigt ein Foto Ihres Autos auf der Startseite. Das Foto bleibt nur auf diesem Gerät und wird nie hochgeladen.',
        cameraPermission: false,
        microphonePermission: false,
      },
    ],
    // React Native Firebase 27 resolves the Firebase iOS SDK through Swift Package Manager, which
    // only links with dynamic frameworks (static: duplicate symbols; `pod install` refuses it,
    // https://rnfirebase.io/ios-spm). Expo keeps its own modules static by itself.
    ['expo-build-properties', { ios: { useFrameworks: 'dynamic' } }],
    ...(hasFirebase ? ['@react-native-firebase/app', '@react-native-firebase/messaging'] : []),
    // Always, also without the Firebase files: the module is autolinked on iOS from package.json alone, and
    // only this Podfile flag keeps it on FirebaseAnalyticsCore (no advertising id, no AdSupport, no ATT).
    ['@react-native-firebase/analytics', { ios: { withoutAdIdSupport: true } }],
  ],
  // iOS languages of the bundle (App Store „Sprachen“) and the permission texts per language. The keys
  // sit under `ios` in the JSON files: at the top level Expo also wrote them into Android strings.xml,
  // and lintVitalRelease failed on them (ExtraTranslation; Android build 1.2.0, 2026-12-04).
  locales: { de: './locales/de.json', en: './locales/en.json' },
  experiments: { typedRoutes: true },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? `https://${DOMAIN}`,
    firebase: hasFirebase,
    // https://expo.dev/accounts/and2rows-team/projects/parkshield
    eas: { projectId: '08d05adb-c016-49c3-b5d0-2cac2ca431f9' },
  },
});
