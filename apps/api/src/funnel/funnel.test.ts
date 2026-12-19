import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, resetState, setSetting, type Harness } from '../test/harness';

let h: Harness;

beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(async () => {
  await resetState(h);
  await sql`TRUNCATE funnel_counts`.execute(h.db);
});

const post = (payload: unknown) =>
  h.app.inject({ method: 'POST', url: '/v1/app/funnel', payload: payload as object });

describe('anonymous sign-up steps (2026-12-18)', () => {
  it('counts a step per day, platform and app version', async () => {
    const step = { step: 'paywall_view', platform: 'ios', appVersion: '1.5.0' };
    expect((await post(step)).statusCode).toBe(204);
    expect((await post(step)).statusCode).toBe(204);
    expect((await post({ ...step, platform: 'android' })).statusCode).toBe(204);
    const rows = await h.db
      .selectFrom('funnel_counts')
      .select(['step', 'platform', 'app_version', 'count'])
      .orderBy('platform')
      .execute();
    expect(rows).toEqual([
      { step: 'paywall_view', platform: 'android', app_version: '1.5.0', count: 1 },
      { step: 'paywall_view', platform: 'ios', app_version: '1.5.0', count: 2 },
    ]);
  });

  it('counts the ad-measurement choice of the iOS app (2026-12-19)', async () => {
    for (const step of ['measure_yes', 'measure_no']) {
      expect((await post({ step, platform: 'ios', appVersion: '1.7.0' })).statusCode).toBe(204);
    }
    const rows = await h.db
      .selectFrom('funnel_counts')
      .select(['step', 'platform', 'app_version', 'count'])
      .orderBy('step')
      .execute();
    expect(rows).toEqual([
      { step: 'measure_no', platform: 'ios', app_version: '1.7.0', count: 1 },
      { step: 'measure_yes', platform: 'ios', app_version: '1.7.0', count: 1 },
    ]);
  });

  it('rejects an unknown step, a bad platform and a bad version and stores nothing', async () => {
    const ok = { step: 'register_open', platform: 'ios', appVersion: '1.5.0' };
    for (const bad of [
      { ...ok, step: 'hello' },
      { ...ok, platform: 'web' },
      { ...ok, appVersion: '1.5.0; DROP TABLE' },
      { ...ok, appVersion: 'x'.repeat(30) },
      { step: 'register_open' },
    ]) {
      expect((await post(bad)).statusCode).toBe(400);
    }
    expect(await h.db.selectFrom('funnel_counts').selectAll().execute()).toEqual([]);
  });

  it('the table has no column that could identify a person', async () => {
    const cols = await sql<{ column_name: string }>`
      SELECT column_name FROM information_schema.columns
       WHERE table_name = 'funnel_counts' ORDER BY column_name`.execute(h.db);
    expect(cols.rows.map((c) => c.column_name)).toEqual([
      'app_version',
      'count',
      'day',
      'platform',
      'step',
    ]);
  });

  it('answers 429 once the per-network limit is reached', async () => {
    await setSetting(h, 'ratelimit.funnel.ip', { max: 2, windowSeconds: 60 });
    const step = { step: 'welcome_1', platform: 'android', appVersion: '1.5.0' };
    expect((await post(step)).statusCode).toBe(204);
    expect((await post(step)).statusCode).toBe(204);
    expect((await post(step)).statusCode).toBe(429);
    const row = await h.db.selectFrom('funnel_counts').select('count').executeTakeFirstOrThrow();
    expect(row.count).toBe(2);
  });
});
