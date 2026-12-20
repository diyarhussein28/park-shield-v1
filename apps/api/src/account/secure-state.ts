import { sql } from 'kysely';
import type { Db } from '../core/core.module';

/**
 * What „Konto sichern“ means for an account (pay first, design 2026-12-20, §5.3), as `GET /v1/me/profile` says it:
 * - `required`: a provisional account (no e-mail yet) with **any** contract row — live, past due, paused,
 *   incomplete or ended: a payment happened, so the contract confirmation is owed. The app shows nothing else.
 * - `move_purchase`: a verified account that joined a provisional purchase (E3) whose contract still sits on the
 *   provisional account (`merged_into`), because the store transfer is not done yet; a banner, never a block. Only
 *   while that contract can still be re-owned: the store sync re-owns a row only while the store runs it, so a live
 *   (`active`, `past_due`) or paused (Google Play, `paused_until` ahead, not refunded) row; an ended, refunded or
 *   withdrawn one would keep the banner on every start (final review F6).
 * - `none`: everything else, including every account from before pay first.
 */
export type SecureState = 'none' | 'required' | 'move_purchase';

/** The store sync's live statuses (store-sync.service.ts). */
const LIVE = ['active', 'past_due'] as const;

export async function secureState(db: Db, userId: string): Promise<SecureState> {
  const row = await db
    .selectFrom('users as u')
    .select((eb) => [
      'u.email',
      eb
        .exists(
          eb.selectFrom('subscriptions as s').select('s.id').whereRef('s.user_id', '=', 'u.id'),
        )
        .as('ownsContract'),
      eb
        .exists(
          eb
            .selectFrom('subscriptions as s')
            .innerJoin('users as p', 'p.id', 's.user_id')
            .select('s.id')
            .whereRef('p.merged_into', '=', 'u.id')
            .where((w) =>
              w.or([
                w('s.status', 'in', LIVE),
                w.and([
                  w('s.status', '=', 'expired'),
                  w('s.paused_until', '>', sql<Date>`now()`),
                  w('s.refunded_at', 'is', null),
                ]),
              ]),
            ),
        )
        .as('mergedContract'),
    ])
    .where('u.id', '=', userId)
    .executeTakeFirst();
  if (!row) return 'none';
  if (row.email === null) return row.ownsContract ? 'required' : 'none';
  return row.mergedContract ? 'move_purchase' : 'none';
}
