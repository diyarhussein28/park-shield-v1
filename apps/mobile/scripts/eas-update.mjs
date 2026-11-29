#!/usr/bin/env node
// Publishes a JavaScript-only update (EAS Update) to the test builds or the store builds:
//   npm run update -- preview --message "Fix: …"
//   npm run update -- production --message "Fix: …"
// The API origin is baked into the update (app.config.ts `extra.apiUrl`), exactly as eas.json bakes
// it into the builds, so it is set here per channel; a plain `eas update` would fall back to the
// production domain and point the test builds at the live server. `--environment` loads the same EAS
// environment variables as the builds (RevenueCat keys). Native changes need a new build and a higher
// `version` in app.config.ts instead (docs/handover.md §37).
import { spawnSync } from 'node:child_process';

const API_URL = {
  preview: 'https://test.park-shield.de',
  production: 'https://park-shield.de',
};

const [channel, ...rest] = process.argv.slice(2);
if (!(channel in API_URL)) {
  console.error('Usage: npm run update -- <preview|production> --message "…"');
  process.exit(1);
}

const result = spawnSync(
  'npx',
  ['eas-cli', 'update', '--channel', channel, '--environment', channel, ...rest],
  {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, EXPO_PUBLIC_API_URL: API_URL[channel] },
  },
);
process.exit(result.status ?? 1);
