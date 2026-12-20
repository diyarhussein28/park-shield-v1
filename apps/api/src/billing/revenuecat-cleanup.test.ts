import { randomUUID } from 'node:crypto';
import { sql } from 'kysely';
import type { Logger } from 'pino';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { loadEnv } from '../config/env';
import { createLogger } from '../core/logger';
import { RetryLaterError } from '../core/retry-later';
import {
  STORE_BILLING,
  StoreApiError,
  type StoreBilling,
  type StoreSubscriber,
} from '../providers/ports';
import { type FakeStore, RevenueCatStore } from '../providers/revenuecat';
import { createHarness, resetState, type Harness } from '../test/harness';
import { OutboxService } from '../worker/outbox.service';
import { REVENUECAT_DELETE_TOPIC, RevenueCatCleanupService } from './revenuecat-cleanup.service';

/**
 * Pay first (design 2026-12-20 §9, plan Decision 8): run_retention() queues `revenuecat.delete_customer` for every
 * provisional account it deletes (no contract row left); the worker deletes that id at RevenueCat, never one that has
 * the entitlement and never one that is an account of ours. Fake store only: no call reaches RevenueCat.
 */
let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(() => resetState(h));
afterEach(() => {
  vi.restoreAllMocks();
});

const store = () => h.app.get<FakeStore>(STORE_BILLING);

function spyLogger() {
  return { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
}

const cleanup = (s: StoreBilling = store(), logger: ReturnType<typeof spyLogger> = spyLogger()) =>
  new RevenueCatCleanupService(h.db, s, logger as unknown as Logger);

const entitled = (appUserId: string): StoreSubscriber => {
  const now = new Date();
  return {
    appUserId,
    store: 'app_store',
    productId: 'parkshield_yearly',
    transactionId: '2000000123456789',
    originalPurchaseAt: now,
    periodStart: now,
    periodEnd: new Date(now.getTime() + 365 * 86_400_000),
    willRenew: true,
    billingIssueAt: null,
    refundedAt: null,
    managementUrl: null,
    sandbox: true,
    priceCents: 1999,
  };
};

/** A store whose calls fail as configured (for the retry rules); records what was called. */
function failingStore(get: unknown, del: unknown) {
  const calls: string[] = [];
  const s: StoreBilling = {
    getSubscriber: async (id) => {
      calls.push(`get:${id}`);
      if (get) throw get;
      return null;
    },
    deleteSubscriber: async (id) => {
      calls.push(`delete:${id}`);
      if (del) throw del;
    },
  };
  return { s, calls };
}

describe('RevenueCat clean-up of deleted provisional accounts (pay first)', () => {
  it('deletes a RevenueCat customer without the entitlement', async () => {
    const id = randomUUID();
    const logger = spyLogger();
    expect(await cleanup(store(), logger).deleteCustomer(id)).toBe('deleted');
    expect(await store().deleted()).toEqual([id]);
    expect(await store().getSubscriber(id)).toBeNull();
    // Ids only (hard rule 4).
    expect(logger.info).toHaveBeenCalledWith({ appUserId: id }, expect.any(String));
  });

  it('never deletes a customer that has the entitlement', async () => {
    const id = randomUUID();
    await store().set(id, entitled(id));
    const del = vi.spyOn(store(), 'deleteSubscriber');
    const logger = spyLogger();
    expect(await cleanup(store(), logger).deleteCustomer(id)).toBe('kept');
    expect(del).not.toHaveBeenCalled();
    expect(await store().deleted()).toEqual([]);
    expect(await store().getSubscriber(id)).not.toBeNull();
    // An error log with the id only.
    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error.mock.calls[0]![0]).toEqual({ appUserId: id });
  });

  it('never acts on an id that belongs to an existing account', async () => {
    const provisional = await h.db
      .insertInto('users')
      .values({ email: null, provisional_at: new Date() })
      .returning('id')
      .executeTakeFirstOrThrow();
    const verified = await h.db
      .insertInto('users')
      .values({ email: 'kunde@example.de', email_verified_at: new Date() })
      .returning('id')
      .executeTakeFirstOrThrow();
    for (const id of [provisional.id, verified.id]) {
      const { s, calls } = failingStore(null, null);
      const logger = spyLogger();
      expect(await cleanup(s, logger).deleteCustomer(id)).toBe('kept');
      expect(calls).toEqual([]);
      expect(logger.error.mock.calls[0]![0]).toEqual({ appUserId: id });
    }
  });

  it('the real adapter sends DELETE and treats 404 as done', async () => {
    const id = '7b6f0d5e-0000-4000-8000-000000000001';
    const fetchMock = vi.fn(
      async (_url: string, _init: RequestInit) =>
        new Response(JSON.stringify({ app_user_id: id }), { status: 200 }),
    );
    vi.stubGlobal('fetch', fetchMock);
    try {
      const rc = new RevenueCatStore('sk_test', 'parkshield');
      await expect(rc.deleteSubscriber(id)).resolves.toBeUndefined();
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toBe(`https://api.revenuecat.com/v1/subscribers/${id}`);
      expect(init.method).toBe('DELETE');
      expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk_test');
      expect(init.body).toBeUndefined();
      expect(init.signal).toBeInstanceOf(AbortSignal);
      // The id is path-encoded.
      await rc.deleteSubscriber('a/b');
      expect(fetchMock.mock.calls[1]![0]).toBe('https://api.revenuecat.com/v1/subscribers/a%2Fb');

      const notFound = new Response('{"code":7259}', { status: 404 });
      fetchMock.mockResolvedValueOnce(notFound);
      await expect(rc.deleteSubscriber(id)).resolves.toBeUndefined();

      const failed = new Response('oops', { status: 500 });
      fetchMock.mockResolvedValueOnce(failed);
      await expect(rc.deleteSubscriber(id)).rejects.toMatchObject({ status: 500 });
      fetchMock.mockResolvedValueOnce(new Response('no', { status: 401 }));
      await expect(rc.deleteSubscriber(id)).rejects.toBeInstanceOf(StoreApiError);
      // Every body is released, read or not (the connection goes back to the pool).
      expect(notFound.bodyUsed).toBe(true);
      expect(failed.bodyUsed).toBe(true);
      const readFailed = new Response('oops', { status: 503 });
      fetchMock.mockResolvedValueOnce(readFailed);
      await expect(rc.getSubscriber(id)).rejects.toMatchObject({ status: 503 });
      expect(readFailed.bodyUsed).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('retries every failed answer and timeout, read or delete, and never deletes after a failed read', async () => {
    const id = randomUUID();
    const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    const failures: [unknown, number | null][] = [
      ...[400, 401, 403, 408, 429, 500, 503].map((s): [unknown, number] => [
        new StoreApiError(s),
        s,
      ]),
      [timeout, null],
      [new TypeError('fetch failed'), null],
    ];
    for (const [err, status] of failures) {
      // The delete fails: retry (a parked event can be re-driven after a key rotation; a processed one is gone).
      const del = failingStore(null, err);
      const logger = spyLogger();
      await expect(cleanup(del.s, logger).deleteCustomer(id)).rejects.toBeInstanceOf(
        RetryLaterError,
      );
      expect(del.calls).toEqual([`get:${id}`, `delete:${id}`]);
      // An error log with the id and the status only.
      expect(logger.error.mock.calls[0]![0]).toEqual({ appUserId: id, status });
      // The entitlement read fails: retry, and nothing is deleted on an unknown answer.
      const get = failingStore(err, null);
      await expect(cleanup(get.s).deleteCustomer(id)).rejects.toBeInstanceOf(RetryLaterError);
      expect(get.calls).toEqual([`get:${id}`]);
    }
  });

  it('is idempotent: a second run after the delete is done again', async () => {
    const id = randomUUID();
    expect(await cleanup().deleteCustomer(id)).toBe('deleted');
    expect(await cleanup().deleteCustomer(id)).toBe('deleted');
  });

  it('skips a payload without a valid app user id', async () => {
    const { s, calls } = failingStore(null, null);
    const logger = spyLogger();
    for (const payload of [{}, { appUserId: 42 }, { appUserId: 'not-a-uuid' }]) {
      await expect(cleanup(s, logger).handle(payload)).resolves.toBeUndefined();
    }
    expect(calls).toEqual([]);
    expect(logger.error).toHaveBeenCalledTimes(3);
  });

  it('a provisional account deleted by retention is cleaned up by the worker', async () => {
    const gone = await h.db
      .insertInto('users')
      .values({ email: null, provisional_at: new Date() })
      .returning('id')
      .executeTakeFirstOrThrow();
    await sql`UPDATE users SET created_at = now() - interval '25 hours' WHERE id = ${gone.id}`.execute(
      h.db,
    );
    await sql`SELECT run_retention()`.execute(h.db);

    // The worker's outbox with the handler wired as in worker.bootstrap.ts.
    const env = loadEnv();
    const w = new OutboxService(h.db, createLogger(env), env);
    const svc = cleanup();
    w.register(REVENUECAT_DELETE_TOPIC, (p) => svc.handle(p));
    expect(await w.drain()).toBe(1);
    expect(await store().deleted()).toEqual([gone.id]);
    const left = await h.db
      .selectFrom('outbox_events')
      .select('id')
      .where('topic', '=', REVENUECAT_DELETE_TOPIC)
      .where('processed_at', 'is', null)
      .execute();
    expect(left).toEqual([]);
  });
});
