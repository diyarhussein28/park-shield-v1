/**
 * The read-only demo (owner decision 2026-12-18): one demo car and one sticker for every visitor. The
 * code `DEMO` can never be a real decal code (real codes are 10 Crockford characters), so the scanner
 * routes recognise it before any lookup.
 */
export const DEMO_CODE = 'DEMO';
/** A demo session, its push token and its demo alerts live this long (Valkey TTL). */
export const DEMO_TTL_SECONDS = 3600;
/** Fixed id of the demo car in the app's demo data. */
export const DEMO_VEHICLE_ID = '00000000-0000-4000-8000-00000000d3e0';
export const DEMO_NICKNAME = { de: 'Mein Auto', en: 'My car' } as const;

export const isDemoCode = (raw: string): boolean => raw.trim().toUpperCase() === DEMO_CODE;

/** The real scanner page of the demo car; the session travels in the fragment (never sent to a server). */
export const demoScanUrl = (scannerBaseUrl: string, sessionId?: string): string =>
  `${scannerBaseUrl.replace(/\/$/, '')}/s/${DEMO_CODE}${sessionId ? `#d=${sessionId}` : ''}`;
