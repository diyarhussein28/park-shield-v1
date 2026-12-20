import { sql } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHarness, resetState, type Harness } from '../test/harness';

/**
 * Pay first (design 2026-12-20, §4 and §9): run_retention() and provisional accounts (no e-mail yet).
 * A paid account is never deleted; one that never paid goes after 24 h, or 7 days after a purchase consent.
 */
let h: Harness;
beforeAll(async () => {
  h = await createHarness();
});
afterAll(() => h.close());
beforeEach(() => resetState(h));

const run = () => sql`SELECT run_retention()`.execute(h.db);

/** Ages a user: created_at = now() - spec. */
const age = (id: string, spec: string) =>
  sql`UPDATE users SET created_at = now() - ${spec}::interval WHERE id = ${id}`.execute(h.db);

async function provisional(ageSpec: string): Promise<string> {
  const u = await h.db
    .insertInto('users')
    .values({ email: null, provisional_at: new Date() })
    .returning('id')
    .executeTakeFirstOrThrow();
  await age(u.id, ageSpec);
  return u.id;
}

async function emailUser(email: string, ageSpec: string, verified: boolean): Promise<string> {
  const u = await h.db
    .insertInto('users')
    .values({ email, email_verified_at: verified ? new Date() : null })
    .returning('id')
    .executeTakeFirstOrThrow();
  await age(u.id, ageSpec);
  return u.id;
}

async function consent(userId: string): Promise<void> {
  await h.db
    .insertInto('consent_records')
    .values({
      user_id: userId,
      type: 'immediate_start',
      text_key: 'checkout.immediate_start',
      text_version: 1,
      text_hash: Buffer.from('test'),
      locale: 'de',
      accepted: true,
      source: 'checkout',
    })
    .execute();
}

async function exists(id: string): Promise<boolean> {
  return !!(await h.db.selectFrom('users').select('id').where('id', '=', id).executeTakeFirst());
}

describe('run_retention() and provisional accounts (pay first)', () => {
  it('deletes a provisional account without consent after 24 h, not before', async () => {
    const young = await provisional('23 hours');
    const old = await provisional('25 hours');
    await run();
    expect(await exists(young)).toBe(true);
    expect(await exists(old)).toBe(false);
  });

  it('keeps a provisional account that consented to a purchase for 7 days', async () => {
    const twoDays = await provisional('2 days');
    const eightDays = await provisional('8 days');
    await consent(twoDays);
    await consent(eightDays);
    await run();
    expect(await exists(twoDays)).toBe(true);
    expect(await exists(eightDays)).toBe(false);
  });

  it('never deletes a provisional account with any contract row', async () => {
    const active = await provisional('400 days');
    const refunded = await provisional('400 days');
    const lifetime = await provisional('400 days');
    await h.db
      .insertInto('subscriptions')
      .values([
        { user_id: active, plan: 'standard', status: 'active', provider: 'app_store' },
        {
          user_id: refunded,
          plan: 'standard',
          status: 'expired',
          provider: 'play_store',
          refunded_at: new Date(),
        },
        {
          user_id: lifetime,
          plan: 'standard',
          status: 'active',
          interval: 'lifetime',
          provider: 'app_store',
        },
      ])
      .execute();
    await run();
    expect(await exists(active)).toBe(true);
    expect(await exists(refunded)).toBe(true);
    expect(await exists(lifetime)).toBe(true);
  });

  it("keeps a provisional account that holds another account's store contract", async () => {
    const owner = await emailUser('owner@example.de', '400 days', true);
    const holder = await provisional('30 days');
    await h.db
      .insertInto('subscriptions')
      .values({
        user_id: owner,
        plan: 'standard',
        status: 'active',
        provider: 'app_store',
        store_held_by: holder,
      })
      .execute();
    await run();
    expect(await exists(holder)).toBe(true);
    expect(await exists(owner)).toBe(true);
  });

  it('still deletes unverified e-mail sign-ups after 24 h and keeps verified accounts', async () => {
    const oldUnverified = await emailUser('old@example.de', '25 hours', false);
    const newUnverified = await emailUser('new@example.de', '1 hour', false);
    const verified = await emailUser('verified@example.de', '400 days', true);
    await run();
    expect(await exists(oldUnverified)).toBe(false);
    expect(await exists(newUnverified)).toBe(true);
    expect(await exists(verified)).toBe(true);
  });

  it('queues one revenuecat.delete_customer per deleted provisional account', async () => {
    const gone = await provisional('25 hours');
    const kept = await provisional('1 hour');
    await emailUser('signup@example.de', '25 hours', false);
    await run();
    const events = await h.db
      .selectFrom('outbox_events')
      .select(['topic', 'payload'])
      .where('topic', '=', 'revenuecat.delete_customer')
      .execute();
    expect(events).toEqual([{ topic: 'revenuecat.delete_customer', payload: { appUserId: gone } }]);
    expect(await exists(kept)).toBe(true);
  });

  it('a due account deletion also takes a provisional account merged into it, with its contract (final review F8)', async () => {
    const a = await emailUser('weg@example.de', '400 days', true);
    const merged = await provisional('30 days');
    const other = await provisional('30 days');
    for (const userId of [merged, other])
      await h.db
        .insertInto('subscriptions')
        .values({ user_id: userId, plan: 'standard', status: 'active', provider: 'app_store' })
        .execute();
    await h.db.updateTable('users').set({ merged_into: a }).where('id', '=', merged).execute();
    await sql`UPDATE users SET status = 'pending_deletion', deletion_due_at = now() - interval '1 minute'
               WHERE id = ${a}`.execute(h.db);
    await run();
    expect(await exists(a)).toBe(false);
    // The person's paid contract does not stay behind as an orphaned „Konto sichern“ account.
    expect(await exists(merged)).toBe(false);
    expect(
      await h.db.selectFrom('subscriptions').select('id').where('user_id', '=', merged).execute(),
    ).toEqual([]);
    // Another paid provisional account is untouched.
    expect(await exists(other)).toBe(true);
  });

  it('refuses a user without e-mail unless it is a provisional customer', async () => {
    await expect(
      h.db.insertInto('users').values({ email: null, provisional_at: null }).execute(),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      h.db
        .insertInto('users')
        .values({ email: null, kind: 'staff', provisional_at: new Date() })
        .execute(),
    ).rejects.toMatchObject({ code: '23514' });
  });
});
