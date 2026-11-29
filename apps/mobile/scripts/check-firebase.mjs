// EAS build hook (package.json „eas-build-pre-install“): stops a test or store build that has no
// Firebase file for its platform. Without it the app runs, but never gets an FCM token, so the phone
// never receives an alert (iOS build 7, 2026-11-29: built with `eas build --local`, which cannot read
// the secret file variable GOOGLE_SERVICE_PLIST). The simulator profile needs no push.
import { existsSync } from 'node:fs';

const profile = process.env.EAS_BUILD_PROFILE ?? '';
const platform = process.env.EAS_BUILD_PLATFORM ?? '';
const file =
  platform === 'ios'
    ? (process.env.GOOGLE_SERVICE_PLIST ?? './firebase/GoogleService-Info.plist')
    : (process.env.GOOGLE_SERVICES_JSON ?? './firebase/google-services.json');

if (!profile || profile === 'simulator' || !platform) process.exit(0);
if (!existsSync(file)) {
  console.error(
    `Firebase file for ${platform} missing (${file}): this ${profile} build could not receive push. ` +
      'On EAS it is the secret file variable; for a local build put the file into apps/mobile/firebase/ ' +
      '(see firebase/README.md).',
  );
  process.exit(1);
}
process.stdout.write(`Firebase file for ${platform} found.\n`);
