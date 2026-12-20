import { createHmac, randomInt } from 'node:crypto';
import { BadRequestException, ConflictException, Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { sql } from 'kysely';
import type { Logger } from 'pino';
import { AuthService } from '../auth/auth.service';
import { reviewLogin } from '../auth/review-login';
import type { ProvisionalAuthContext } from '../auth/session.service';
import type { Env } from '../config/env';
import type { Db } from '../core/core.module';
import { normalizeEmail, sha256 } from '../core/crypto';
import { spendPendingCode, storePendingCode } from '../core/pending-code';
import { RateLimitService } from '../core/rate-limit.service';
import { DB, ENV, LOGGER, VALKEY } from '../core/tokens';
import type { DsrStatus } from '../db/types.generated';
import { MailService } from '../mail/mail.service';
import { EMAIL_CHANGE_TTL } from '../profile/email-change.service';
import { ACCOUNT_SECURED_TOPIC, type AccountSecuredPayload } from './account-secured.service';

export type SecureOutcome =
  | { outcome: 'attached' | 'replaced_empty' }
  | { outcome: 'joined_existing'; token: string; expiresAt: Date };

/** Wrong codes allowed before the code is spent (as „E-Mail ändern“ and the sign-in code). */
const MAX_ATTEMPTS = 5;
const KEY = 'account:secure';
/** A data request still being handled: the account is not „empty“ (§8 E2). */
const OPEN_REQUEST: DsrStatus[] = ['received', 'awaiting_identity', 'in_progress'];

/** `accountId`: the account the person continues as (the provisional one for E1/E2, the existing one for E3). */
interface Decided {
  outcome: 'attached' | 'replaced_empty' | 'joined_existing';
  accountId: string;
}

/** The E1 update met the unique address: a sign-in request (or another securing) created it meanwhile. */
class AddressTakenMeanwhile extends Error {
  override readonly name = 'AddressTakenMeanwhile';
}

/**
 * Pay first (design 2026-12-20, §5.1, §8): „Konto sichern“. A provisional account (paid in the store, no e-mail)
 * proves an address with a 6-digit code. Nothing is said about the address before the code: `request` answers
 * the same for every address and only stores the pending address with an HMAC of the code in Valkey (15 min,
 * 5 tries counted atomically, core/pending-code.ts), like „E-Mail ändern“. `verify` spends the code first, then decides in one transaction that locks the
 * provisional account and any account with the address:
 * - E1, no account: the provisional account gets the address (same UUID: RevenueCat, contract, consents stay);
 * - E2, an empty account (customer, active, no contract of any kind, no vehicle, no open data request): it is
 *   deleted (its sessions with it) and the provisional account takes the address;
 * - E3, an account with history: the person continues as that account (`merged_into`, consents and coupon
 *   reservations move, the provisional sessions end, a new session for the account is returned);
 * - staff, suspended or pending deletion: `email_unavailable`, only now.
 * Every outcome writes the audit entry `user.account_secured` (ids only) and queues `account.secured`, whose
 * worker handler sends the contract confirmation exactly once (account-secured.service.ts).
 */
@Injectable()
export class SecureAccountService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(VALKEY) private readonly valkey: Redis,
    @Inject(ENV) private readonly env: Env,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(RateLimitService) private readonly limits: RateLimitService,
    @Inject(MailService) private readonly mail: MailService,
    @Inject(AuthService) private readonly auth: AuthService,
  ) {}

  private codeHash(userId: string, email: string, code: string): string {
    return sha256(`${this.env.SESSION_SECRET}:secure:${userId}:${email}:${code}`).toString('hex');
  }

  /** The per-address verify limit's subject: an HMAC of the address, never the address. */
  private addressKey(email: string): string {
    return createHmac('sha256', this.env.SESSION_SECRET)
      .update(`account_secure:${email}`)
      .digest('hex');
  }

  /**
   * A code to `raw`, whatever the address is (no enumeration); a new request replaces the pending one.
   * `ipPrefix`: the truncated network (core/ip.ts), for the per-network code-mail limit shared with the sign-in.
   */
  async request(user: ProvisionalAuthContext, raw: string, ipPrefix: string): Promise<void> {
    const email = normalizeEmail(raw);
    await this.limits.enforce('account_secure.user', user.userId);
    // Code mails per network, one budget with the sign-in (same limit and subject as AuthService): many provisional
    // accounts on one network add no second budget (final review F11). A 429 says nothing about the address.
    await this.limits.enforce('magic_link.ip', ipPrefix);
    await this.limits.enforce('account_secure.email', sha256(email).toString('hex'));
    // One code-mail budget per address with the sign-in (same limit and subject as AuthService): together at most
    // 5 codes, so 25 guesses, per address and hour — „Konto sichern“ adds no second budget for an existing account.
    await this.limits.enforce('magic_link.email', sha256(email).toString('hex'));
    // App Review login: the fixed code, and no e-mail (the reviewer has no access to the mailbox).
    const review = reviewLogin(this.env);
    const isReview = review !== null && email === review.email;
    const code = isReview ? review.code : String(randomInt(0, 1_000_000)).padStart(6, '0');
    await storePendingCode(
      this.valkey,
      `${KEY}:${user.userId}`,
      { email, codeHash: this.codeHash(user.userId, email, code) },
      EMAIL_CHANGE_TTL,
    );
    if (isReview) {
      this.logger.info({ userId: user.userId }, 'review login: secure code issued, no e-mail sent');
      return;
    }
    await this.mail.send({
      to: email,
      template: 'secure_account_code',
      locale: user.preferredLang,
      values: { code },
    });
  }

  async verify(user: ProvisionalAuthContext, code: string, device: string): Promise<SecureOutcome> {
    await this.limits.enforce('account_secure.verify', user.userId);
    // Tries are counted atomically before the comparison (core/pending-code.ts); the code is spent before any
    // database work, so a second request with it finds nothing.
    const pending = await spendPendingCode(this.valkey, `${KEY}:${user.userId}`, {
      maxAttempts: MAX_ATTEMPTS,
      ttlSeconds: EMAIL_CHANGE_TTL,
      expected: (p) => this.codeHash(user.userId, p.email, code.trim()),
      // E3 signs in an existing account: guesses per address are capped across provisional accounts too.
      beforeTry: (p) =>
        this.limits.enforce('account_secure.verify_email', this.addressKey(p.email)),
    });

    const decided = await this.decide(user.userId, pending.email);
    // Ids only (hard rule 4): never the address.
    this.logger.info(
      { userId: user.userId, outcome: decided.outcome, accountId: decided.accountId },
      'provisional account secured',
    );
    if (decided.outcome !== 'joined_existing') return { outcome: decided.outcome };
    // After the commit: the existing account's session (also its complimentary claim and new-device notice).
    const session = await this.auth.signIn(decided.accountId, device);
    return { outcome: 'joined_existing', token: session.token, expiresAt: session.expiresAt };
  }

  /** The rules of §8, once more when the address appeared between the lookup and the E1 update. */
  private async decide(userId: string, email: string): Promise<Decided> {
    try {
      return await this.apply(userId, email);
    } catch (err) {
      if (!(err instanceof AddressTakenMeanwhile)) throw err;
      return this.apply(userId, email);
    }
  }

  private apply(userId: string, email: string): Promise<Decided> {
    return this.db.transaction().execute(async (trx) => {
      const p = await trx
        .selectFrom('users')
        .select(['email', 'merged_into', 'provisional_at'])
        .where('id', '=', userId)
        .forUpdate()
        .executeTakeFirst();
      if (!p || p.email !== null || p.merged_into !== null || p.provisional_at === null)
        throw new ConflictException({ error: 'already_secured' });
      const a = await trx
        .selectFrom('users')
        .select(['id', 'kind', 'status'])
        .where('email', '=', email)
        .forUpdate()
        .executeTakeFirst();

      let decided: Decided;
      if (!a) {
        await this.attach(trx, userId, email);
        decided = { outcome: 'attached', accountId: userId };
      } else if (a.kind !== 'customer' || a.status !== 'active') {
        throw new BadRequestException({ error: 'email_unavailable' });
      } else if (await this.empty(trx, a.id)) {
        // FK cascades take its sessions, sign-in requests and other leftovers with it.
        await trx.deleteFrom('users').where('id', '=', a.id).execute();
        await this.attach(trx, userId, email);
        await this.audit(trx, userId, 'account.replaced_empty', { replacedUserId: a.id });
        decided = { outcome: 'replaced_empty', accountId: userId };
      } else {
        await this.join(trx, userId, a.id);
        decided = { outcome: 'joined_existing', accountId: a.id };
      }

      await this.audit(
        trx,
        userId,
        'user.account_secured',
        decided.outcome === 'joined_existing'
          ? { outcome: decided.outcome, mergedInto: decided.accountId }
          : { outcome: decided.outcome },
      );
      const payload: AccountSecuredPayload = {
        contractUserId: userId,
        accountId: decided.accountId,
      };
      await trx
        .insertInto('outbox_events')
        .values({ topic: ACCOUNT_SECURED_TOPIC, payload: JSON.stringify(payload) })
        .execute();
      return decided;
    });
  }

  /** E1 (and E2 after the delete): the provisional account takes the proved address. */
  private async attach(trx: Db, userId: string, email: string): Promise<void> {
    try {
      await trx
        .updateTable('users')
        .set({
          email,
          email_verified_at: sql`now()`,
          last_login_at: sql`now()`,
          updated_at: sql`now()`,
        })
        .where('id', '=', userId)
        .execute();
    } catch (err) {
      if ((err as { code?: string }).code === '23505') throw new AddressTakenMeanwhile();
      throw err;
    }
  }

  /**
   * §8 E2: nothing to lose. Besides the spec's list (any contract row, vehicle, open data request), a
   * provisional account merged into it (its contract waits there), a store contract it holds for another
   * account (`store_held_by`, plan decision 2) and an immediate-start consent of the last 7 days (a purchase
   * whose contract row is not there yet) count as history: deleting would orphan them.
   */
  private async empty(trx: Db, accountId: string): Promise<boolean> {
    const row = await trx
      .selectFrom('users as u')
      .select((eb) => [
        eb
          .exists(
            eb.selectFrom('subscriptions as s').select('s.id').whereRef('s.user_id', '=', 'u.id'),
          )
          .as('contract'),
        eb
          .exists(
            eb
              .selectFrom('subscriptions as s')
              .select('s.id')
              .whereRef('s.store_held_by', '=', 'u.id'),
          )
          .as('holds'),
        eb
          .exists(
            eb.selectFrom('vehicles as v').select('v.id').whereRef('v.owner_user_id', '=', 'u.id'),
          )
          .as('vehicle'),
        eb
          .exists(
            eb
              .selectFrom('data_subject_requests as d')
              .select('d.id')
              .whereRef('d.user_id', '=', 'u.id')
              .where('d.status', 'in', OPEN_REQUEST),
          )
          .as('request'),
        eb
          .exists(eb.selectFrom('users as m').select('m.id').whereRef('m.merged_into', '=', 'u.id'))
          .as('merged'),
        // A store purchase on its way (e-mail first: consented on the paywall, no contract row yet): deleting
        // the account would drop its webhook. 7 days, as the retention keeps a consenting account (review F10).
        eb
          .exists(
            eb
              .selectFrom('consent_records as c')
              .select('c.id')
              .whereRef('c.user_id', '=', 'u.id')
              .where('c.type', '=', 'immediate_start')
              .where('c.accepted_at', '>', sql<Date>`now() - interval '7 days'`),
          )
          .as('buying'),
      ])
      .where('u.id', '=', accountId)
      .executeTakeFirstOrThrow();
    return (
      !row.contract && !row.holds && !row.vehicle && !row.request && !row.merged && !row.buying
    );
  }

  /** §8 E3: the person continues as the existing account; the contract follows with the store transfer. */
  private async join(trx: Db, provisionalId: string, accountId: string): Promise<void> {
    await trx
      .updateTable('users')
      .set({ merged_into: accountId, updated_at: sql`now()` })
      .where('id', '=', provisionalId)
      .execute();
    // The code just proved this mailbox (the confirmation's recipient must be verified).
    await trx
      .updateTable('users')
      .set({ email_verified_at: sql`coalesce(email_verified_at, now())` })
      .where('id', '=', accountId)
      .execute();
    await trx
      .updateTable('consent_records')
      .set({ user_id: accountId })
      .where('user_id', '=', provisionalId)
      .execute();
    // One live reservation per code, term and account (index promo_reservations_live): the account's own wins.
    await trx
      .updateTable('promo_reservations as r')
      .set({ status: 'released' })
      .where('r.user_id', '=', provisionalId)
      .where('r.status', '=', 'reserved')
      .where((eb) =>
        eb.exists(
          eb
            .selectFrom('promo_reservations as o')
            .select('o.id')
            .where('o.user_id', '=', accountId)
            .where('o.status', '=', 'reserved')
            .whereRef('o.promo_code_id', '=', 'r.promo_code_id')
            .whereRef('o.term', '=', 'r.term'),
        ),
      )
      .execute();
    await trx
      .updateTable('promo_reservations')
      .set({ user_id: accountId })
      .where('user_id', '=', provisionalId)
      .execute();
    await trx
      .updateTable('sessions')
      .set({ revoked_at: sql`now()` })
      .where('user_id', '=', provisionalId)
      .where('revoked_at', 'is', null)
      .execute();
  }

  private async audit(
    trx: Db,
    userId: string,
    action: string,
    meta: Record<string, string>,
  ): Promise<void> {
    await trx
      .insertInto('audit_logs')
      .values({
        actor_id: userId,
        actor_kind: 'customer',
        action,
        entity: 'users',
        entity_id: userId,
        meta: JSON.stringify(meta),
      })
      .execute();
  }
}
