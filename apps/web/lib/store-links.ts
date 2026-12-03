/** Store pages of the app: runtime settings of the server (APP_STORE_URL, PLAY_STORE_URL), not build-time. */
export type StoreLinks = { appStoreUrl: string | null; playStoreUrl: string | null };

export function storeLinks(): StoreLinks {
  return {
    appStoreUrl: storeUrl(process.env.APP_STORE_URL),
    playStoreUrl: storeUrl(process.env.PLAY_STORE_URL),
  };
}

/** Only https links to the two stores are shown; anything else (or nothing) means "coming soon". */
function storeUrl(value: string | undefined): string | null {
  try {
    const url = new URL(value ?? '');
    return url.protocol === 'https:' &&
      (url.hostname === 'apps.apple.com' || url.hostname === 'play.google.com')
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}
