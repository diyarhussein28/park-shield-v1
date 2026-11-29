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

// Windows runs npx through the shell, which splits a message with spaces into several arguments.
const quote = (a) =>
  process.platform === 'win32' && /[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a;

// One update per platform: `--platform all` would also export a web bundle, which this app does not
// have (the export fails on react-native-web). An explicit `--platform` is passed through as it is.
const platforms = rest.includes('--platform') ? [null] : ['android', 'ios'];
for (const platform of platforms) {
  const result = spawnSync(
    'npx',
    [
      'eas-cli',
      'update',
      '--channel',
      channel,
      '--environment',
      channel,
      ...(platform ? ['--platform', platform] : []),
      ...rest.map(quote),
    ],
    {
      stdio: 'inherit',
      shell: process.platform === 'win32',
      env: { ...process.env, EXPO_PUBLIC_API_URL: API_URL[channel] },
    },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
