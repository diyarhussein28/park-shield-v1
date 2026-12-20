import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { SessionService } from '../auth/session.service';
import { publicRoutes } from '../security/route-list';
import { createHarness, provisionalSession, resetState, type Harness } from '../test/harness';

/**
 * Pay first (design 2026-12-20, §5.2): a provisional account (no e-mail yet) holds an app session that reaches
 * only the `@AllowProvisional()` routes. Everywhere else it gets 403 `account_not_secured`, never 401: a 401 makes
 * the app delete its session, and with it the only key to the purchase that is waiting to be secured.
 */
let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(() => resetState(h));

describe('provisional sessions fail closed', () => {
  it('resolve() never returns a provisional session; resolveAny() does', async () => {
    const p = await provisionalSession(h);
    const sessions = h.app.get(SessionService);
    expect(await sessions.resolve(p.token)).toBeNull();
    expect(await sessions.resolveAny(p.token)).toMatchObject({
      provisional: true,
      email: null,
      userId: p.userId,
      kind: 'customer',
      preferredLang: 'de',
    });
  });

  it('the allowlisted routes work with a provisional session', async () => {
    const p = await provisionalSession(h, { lang: 'en' });
    const headers = { authorization: p.authorization };
    const me = await h.app.inject({ method: 'GET', url: '/v1/me', headers });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({
      id: p.userId,
      email: null,
      provisional: true,
      preferredLang: 'en',
    });
    for (const url of ['/v1/me/profile', '/v1/billing/subscription', '/v1/app/config']) {
      const res = await h.app.inject({ method: 'GET', url, headers });
      expect(res.statusCode, url).toBe(200);
    }
    const logout = await h.app.inject({ method: 'POST', url: '/v1/auth/logout', headers });
    expect(logout.statusCode).toBe(200);
    expect((await h.app.inject({ method: 'GET', url: '/v1/me', headers })).statusCode).toBe(401);
  });

  it('every other session route answers 403 account_not_secured, never 401', async () => {
    const p = await provisionalSession(h);
    const routes = publicRoutes(h.env).filter((r) => r.session && !r.provisional);
    expect(routes.length).toBeGreaterThan(50);
    for (const r of routes) {
      const url = r.path.replace(/:[A-Za-z_]+/g, () => randomUUID());
      const res = await h.app.inject({
        method: r.method as 'GET',
        url,
        headers: { authorization: p.authorization },
        ...(r.method === 'GET' || r.method === 'HEAD' ? {} : { payload: {} }),
      });
      expect(res.statusCode, r.route).toBe(403);
      expect(res.json().error, r.route).toBe('account_not_secured');
    }
  });

  it('Stripe checkout refuses a provisional session', async () => {
    const p = await provisionalSession(h);
    const res = await h.app.inject({
      method: 'POST',
      url: '/v1/billing/checkout',
      headers: { authorization: p.authorization },
      payload: {
        plan: 'standard',
        immediateStart: true,
        immediateStartVersion: 1,
        termsVersion: 1,
      },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toBe('account_not_secured');
  });

  it('a verified session still reaches every route as before', async () => {
    // Full sessions are unchanged: the guard looks at the marker only for a provisional context.
    const user = await h.db
      .insertInto('users')
      .values({ email: 'full@example.de', email_verified_at: new Date() })
      .returning('id')
      .executeTakeFirstOrThrow();
    const s = await h.app.get(SessionService).create(user.id, 'ParkShield App (iOS)');
    const headers = { authorization: `Bearer ${s.token}` };
    const me = await h.app.inject({ method: 'GET', url: '/v1/me', headers });
    expect(me.statusCode).toBe(200);
    expect(me.json()).toMatchObject({ id: user.id, email: 'full@example.de', provisional: false });
    expect(await h.app.get(SessionService).resolve(s.token)).toMatchObject({ userId: user.id });
    const alerts = await h.app.inject({ method: 'GET', url: '/v1/app/alerts', headers });
    expect(alerts.statusCode).toBe(200);
  });
});
