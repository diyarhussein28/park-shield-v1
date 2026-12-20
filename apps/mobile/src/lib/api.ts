import { DEMO_VEHICLE_ID } from '@parkshield/shared/demo';
import { API_URL } from './config';
import { demoFixture } from './demo-fixtures';
import { coachDone, demoState, DemoError, ensureDemoSession } from './demo-mode';
import { getSession } from './session';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: { error?: string; [k: string]: unknown } | null,
  ) {
    super(body?.error ?? `HTTP ${status}`);
  }
}

/** Called when the API says the session is gone (expired, revoked): back to sign-in. */
let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => {
  onUnauthorized = fn;
};

/**
 * Called when the API refuses a provisional session (pay first, 403 `account_not_secured`): the purchase
 * still needs a verified e-mail, so „Konto sichern“ follows. The session stays.
 */
let onNotSecured: (() => void) | null = null;
/** null removes it (the app shell that registered it is gone). */
export const setNotSecuredHandler = (fn: (() => void) | null) => {
  onNotSecured = fn;
};

/**
 * JSON requests to the ParkShield API with the session as bearer token (no cookies, so no CSRF token
 * is needed). Every response that is not 2xx throws ApiError.
 */
export async function api<T = unknown>(
  path: string,
  init: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    /**
     * Ask the real API even while the read-only demo runs (pay first: the gate must know whether the
     * real provisional session still owes „Konto sichern“; nothing of it is shown in the demo).
     */
    outsideDemo?: boolean;
  } = {},
): Promise<T> {
  if (demoState().active && !init.outsideDemo) return demoApi<T>(path, init);
  const token = init.auth === false ? null : await getSession();
  const res = await fetch(`${API_URL}${path}`, {
    method: init.method ?? (init.body === undefined ? 'GET' : 'POST'),
    headers: {
      accept: 'application/json',
      ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const data = (await res.json().catch(() => null)) as T | null;
  // Only an answer for the session saved now counts (plan decision 9): „Konto sichern“ for an existing
  // account swaps the token while other requests are in flight, and the old one is revoked.
  if ((res.status === 401 || res.status === 403) && token && token === (await getSession())) {
    if (res.status === 401) onUnauthorized?.();
    else if ((data as ApiError['body'])?.error === 'account_not_secured') onNotSecured?.();
  }
  if (!res.ok) throw new ApiError(res.status, data as ApiError['body']);
  return data as T;
}

/** Headers for media requests (expo-image streams the photo with them; nothing is written to disk). */
export async function authHeaders(): Promise<Record<string, string>> {
  const token = await getSession();
  return token ? { authorization: `Bearer ${token}` } : {};
}

export const mediaUrl = (alertId: string, mediaId: string) =>
  `${API_URL}/v1/app/alerts/${alertId}/media/${mediaId}`;

const ALERT_PATH = /^\/v1\/app\/alerts\/([0-9a-f-]{36})(\/seen|\/ack)?$/i;

/** One call to the demo API with the demo session (the visitor's own demo alerts). */
async function demoCall<T>(path: string, method: string, body?: unknown): Promise<T> {
  const { sessionId } = demoState();
  if (!sessionId) throw new ApiError(404, { error: 'not_found' });
  const res = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      accept: 'application/json',
      'x-demo-session': sessionId,
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => null)) as T | null;
  if (!res.ok) throw new ApiError(res.status, data as ApiError['body']);
  return data as T;
}

/**
 * The read-only demo (design 2026-12-18): the real screens get the demo data, every change is refused
 * with `demo_read_only`, and only „Aufkleber testen“ and the demo alert reach the API (the demo routes,
 * never the owner API and never the real session).
 */
async function demoApi<T>(path: string, init: { method?: string; body?: unknown }): Promise<T> {
  const method = init.method ?? (init.body === undefined ? 'GET' : 'POST');
  // nosemgrep: ajinabraham.njsscan.dos.regex_dos.regex_dos -- anchored, fixed 36-char class, no nested quantifier; the path is our own
  const bare = path.split('?')[0]!;
  const alert = ALERT_PATH.exec(bare);
  if (method === 'GET') {
    if (bare === '/v1/app/alerts' || bare === '/v1/app/alerts/unseen-count') {
      const list = demoState().sessionId
        ? await demoCall<{ alerts: unknown[]; unseenCount: number }>('/v1/app/demo/alerts', 'GET')
        : { alerts: [], next: null, pushReady: true, unseenCount: 0 };
      return (bare === '/v1/app/alerts' ? list : { unseenCount: list.unseenCount }) as T;
    }
    if (alert && !alert[2]) return demoCall<T>(`/v1/app/demo/alerts/${alert[1]}`, 'GET');
    const fixture = demoFixture(bare);
    // A screen without demo data gets an empty answer, never an error (design 2026-12-18).
    return (fixture ?? {}) as T;
  }
  if (method === 'POST' && bare === `/v1/vehicles/${DEMO_VEHICLE_ID}/test-window`) {
    try {
      const s = await ensureDemoSession();
      return { until: s.expiresAt, scanUrl: s.scanUrl } as T;
    } catch (err) {
      throw new ApiError(409, { error: err instanceof DemoError ? err.code : 'demo_failed' });
    }
  }
  if (method === 'POST' && alert?.[2] === '/seen')
    return demoCall<T>(`/v1/app/demo/alerts/${alert[1]}/seen`, 'POST');
  if (method === 'POST' && alert?.[2] === '/ack') {
    const r = await demoCall<T>(`/v1/app/demo/alerts/${alert[1]}/ack`, 'POST', init.body ?? {});
    coachDone();
    return r;
  }
  throw new ApiError(403, { error: 'demo_read_only' });
}
