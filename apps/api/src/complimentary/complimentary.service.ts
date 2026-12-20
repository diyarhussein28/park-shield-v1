import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { sql, type Kysely, type NotNull, type Transaction } from 'kysely';
import type { Logger } from 'pino';
import type { Env } from '../config/env';
import type { Db } from '../core/core.module';
import { normalizeEmail } from '../core/crypto';
import { SettingsService } from '../core/settings.service';
import { DB, ENV, LOGGER } from '../core/tokens';
import { queueWelcomeLetterCheck } from '../letters/trigger';
import { MailService } from '../mail/mail.service';
import type { MailLocale, MailTemplate } from '../mail/templates';
import type {
  ComplimentaryCategory,
  ComplimentaryStatus,
  DB as Database,
} from '../db/types.generated';

type Executor = Kysely<Database> | Transaction<Database>;

export const COMPLIMENTARY_CATEGORIES = [
  'influencer',
  'friends_family',
  'partner',
  'team',
  'promotion',
] as const satisfies readonly ComplimentaryCategory[];
export const COMPLIMENTARY_STATUSES = [
  'pending',
  'active',
  'expired',
  'revoked',
] as const satisfies readonly ComplimentaryStatus[];

const LIVE = ['active', 'past_due'] as const;
const OPEN = ['pending', 'active'] as const;
/** Unclaimed and ended grants are kept this long for the staff list, then deleted (GDPR). */
const RETENTION = sql`interval '12 months'`;

export interface GrantInput {
  email: string;
  category: ComplimentaryCategory;
  /** null = unlimited. */
  endsAt: Date | null;
  note?: string | null;
  consentConfirmed: boolean;
}

export interface ListFilter {
  status?: ComplimentaryStatus;
  category?: ComplimentaryCategory;
  q?: string;
  limit?: number;
  offset?: number;
}

/** Days before a limited access ends that the reminder goes out. */
const REMINDER_DAYS = 7;

/** One e-mail to send once the transaction committed (a mail never rolls back a grant). */
interface Outgoing {
  to: string;
  locale: MailLocale;
  template: MailTemplate;
  endsAt: Date | null;
  grantId: string;
  invite?: boolean;
}

/** A live paid contract: complimentary access is refused while it runs (owner decision 1, 2026-11-29). */
interface PaidLive {
  provider: string;
  until: Date | null;
}

/**
 * Complimentary access (Gratiszugang, docs/complimentary-access.md). Staff grant it by e-mail; the person
 * gets it by signing up or in with that address (the e-mail code or link proves the mailbox). A claimed
 * grant is one `subscriptions` row with provider `complimentary`, so every existing access check, the
 * scanner and the free first decal treat it like a paid plan, while billing paths leave it out.
 */
@Injectable()
export class ComplimentaryService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(LOGGER) private readonly logger: Logger,
    @Inject(ENV) private readonly env: Env,
    @Inject(MailService) private readonly mail: MailService,
  ) {}

  private locale(lang: string | null | undefined): MailLocale {
    return lang === 'en' ? 'en' : 'de';
  }

  /**
   * Sends after the commit. An invitation that went out is counted on the grant; a failed mail is
   * logged (staff can resend the invitation) and never undoes the grant.
   */
  private async deliver(out: Outgoing | null): Promise<void> {
    if (!out) return;
    try {
      await this.mail.send({
        to: out.to,
        template: out.template,
        locale: out.locale,
        values: {
          email: out.to,
          limited: out.endsAt ? 'yes' : 'no',
          endsAt: out.endsAt ?? new Date(),
          when: new Date(),
        },
        actionUrl: `${this.env.WEB_BASE_URL}/app`,
      });
      if (out.invite)
        await this.db
          .updateTable('complimentary_grants')
          .set({ invite_sent_at: sql`now()`, invite_count: sql`invite_count + 1` })
          .where('id', '=', out.grantId)
          .execute();
    } catch (err) {
      this.logger.error(
        { err: String(err), grantId: out.grantId, template: out.template },
        'complimentary mail failed',
      );
    }
  }

  enabled(): Promise<boolean> {
    return this.settings.get('complimentary.enabled', false);
  }

  private async requireEnabled(): Promise<void> {
    if (!(await this.enabled())) throw new ConflictException({ error: 'complimentary_disabled' });
  }

  private async lockUser(trx: Executor, userId: string): Promise<void> {
    await sql`SELECT pg_advisory_xact_lock(hashtext(${`complimentary:${userId}`}))`.execute(trx);
  }

  private async audit(
    trx: Executor,
    actor: { id: string | null; kind: 'staff' | 'customer' | null },
    action: string,
    grantId: string | null,
    meta: Record<string, unknown> = {},
    isRead = false,
  ): Promise<void> {
    await trx
      .insertInto('audit_logs')
      .values({
        actor_id: actor.id,
        actor_kind: actor.kind,
        action,
        entity: 'complimentary_grants',
        entity_id: grantId,
        meta: JSON.stringify(meta),
        ...(isRead ? { is_read: true } : {}),
      })
      .execute();
  }

  /**
   * Turns a grant into the account's live contract. Idempotent: a live complimentary row is kept.
   * Never touches a paid contract: while one is live the grant is refused (`paid`).
   */
  private async activate(
    trx: Executor,
    grant: { id: string; ends_at: Date | null },
    userId: string,
  ): Promise<{ subscriptionId: string } | { paid: PaidLive }> {
    const live = await trx
      .selectFrom('subscriptions')
      .select(['id', 'provider', 'current_period_end'])
      .where('user_id', '=', userId)
      .where('status', 'in', LIVE)
      .executeTakeFirst();
    if (live && live.provider !== 'complimentary') {
      return { paid: { provider: live.provider, until: live.current_period_end } };
    }
    // Pay first (§8 E3): the paid contract of a provisional account merged into this one waits there for the
    // store transfer; it is this person's paid contract all the same.
    const merged = await trx
      .selectFrom('subscriptions as s')
      .innerJoin('users as m', 'm.id', 's.user_id')
      .select(['s.provider', 's.current_period_end'])
      .where('m.merged_into', '=', userId)
      .where('s.status', 'in', LIVE)
      .where('s.provider', '<>', 'complimentary')
      .executeTakeFirst();
    if (merged) return { paid: { provider: merged.provider, until: merged.current_period_end } };
    const subscriptionId =
      live?.id ??
      (
        await trx
          .insertInto('subscriptions')
          .values({
            user_id: userId,
            plan: 'standard',
            provider: 'complimentary',
            status: 'active',
            // Unlimited: like the paid lifetime plan (no end, nothing renews). Limited: ends at ends_at.
            interval: grant.ends_at ? 'year' : 'lifetime',
            current_period_start: sql<Date>`now()`,
            current_period_end: grant.ends_at,
            cancel_at_period_end: Boolean(grant.ends_at),
            will_renew: false,
            original_purchase_at: sql<Date>`now()`,
            sticker_value_cents: 0,
          })
          .returning('id')
          .executeTakeFirstOrThrow()
      ).id;
    await trx
      .updateTable('complimentary_grants')
      .set({
        status: 'active',
        user_id: userId,
        subscription_id: subscriptionId,
        claimed_at: sql`coalesce(claimed_at, now())`,
        expiry_reminded_at: null,
        updated_at: sql`now()`,
      })
      .where('id', '=', grant.id)
      .execute();
    // The welcome letter (with the line „Gratiszugang · 0,00 €“) once a vehicle exists too.
    if (!live) await queueWelcomeLetterCheck(trx, userId);
    return { subscriptionId };
  }

  private paidConflict(paid: PaidLive): ConflictException {
    return new ConflictException({
      error: 'paid_subscription_active',
      provider: paid.provider,
      until: paid.until,
    });
  }

  /** Staff grant access to an address; an existing, verified account gets it at once. */
  async grant(staffId: string, input: GrantInput) {
    await this.requireEnabled();
    if (!input.consentConfirmed) throw new BadRequestException({ error: 'consent_required' });
    if (input.endsAt && input.endsAt.getTime() <= Date.now())
      throw new BadRequestException({ error: 'ends_at_past' });
    const email = normalizeEmail(input.email);
    const note = input.note?.trim() || null;

    const result = await this.db.transaction().execute(async (trx) => {
      const user = await trx
        .selectFrom('users')
        .select(['id', 'kind', 'email_verified_at', 'preferred_lang'])
        .where('email', '=', email)
        .executeTakeFirst();
      if (user?.kind === 'staff') throw new BadRequestException({ error: 'staff_account' });
      if (user) {
        await this.lockUser(trx, user.id);
        const open = await trx
          .selectFrom('complimentary_grants')
          .select('id')
          .where('user_id', '=', user.id)
          .where('status', 'in', OPEN)
          .executeTakeFirst();
        if (open) throw new ConflictException({ error: 'grant_exists', grantId: open.id });
      }
      const row = await trx
        .insertInto('complimentary_grants')
        .values({
          email,
          category: input.category,
          ends_at: input.endsAt,
          note,
          consent_confirmed: true,
          granted_by: staffId,
        })
        // Literal predicate: PostgreSQL matches it to the partial unique index when planning.
        .onConflict((oc) =>
          oc
            .column('email')
            .where(sql<boolean>`status IN ('pending', 'active')`)
            .doNothing(),
        )
        .returning(['id', 'ends_at'])
        .executeTakeFirst();
      if (!row) {
        const open = await trx
          .selectFrom('complimentary_grants')
          .select('id')
          .where('email', '=', email)
          .where('status', 'in', OPEN)
          .executeTakeFirst();
        throw new ConflictException({ error: 'grant_exists', grantId: open?.id ?? null });
      }

      // Only an address the person already proved (sign-in code or link) is activated directly.
      let status: ComplimentaryStatus = 'pending';
      if (user?.email_verified_at) {
        const r = await this.activate(trx, row, user.id);
        if ('paid' in r) throw this.paidConflict(r.paid);
        status = 'active';
      }
      await this.audit(trx, { id: staffId, kind: 'staff' }, 'complimentary.granted', row.id, {
        category: input.category,
        endsAt: input.endsAt,
        status,
        existingAccount: Boolean(user),
      });
      const out: Outgoing = {
        to: email,
        locale: this.locale(user?.preferred_lang),
        template: status === 'active' ? 'complimentary_active' : 'complimentary_invite',
        endsAt: input.endsAt,
        grantId: row.id,
        invite: status === 'pending',
      };
      return { id: row.id, status, out };
    });
    await this.deliver(result.out);
    return { id: result.id, status: result.status };
  }

  /** Sends the invitation again (only while nobody claimed the grant). */
  async resendInvite(staffId: string, grantId: string) {
    const g = await this.db
      .selectFrom('complimentary_grants as g')
      .leftJoin('users as u', 'u.email', 'g.email')
      .select(['g.id', 'g.email', 'g.status', 'g.ends_at', 'u.preferred_lang'])
      .where('g.id', '=', grantId)
      .executeTakeFirst();
    if (!g) throw new NotFoundException({ error: 'not_found' });
    if (g.status !== 'pending') throw new ConflictException({ error: 'grant_not_pending' });
    await this.audit(this.db, { id: staffId, kind: 'staff' }, 'complimentary.invite_resent', g.id);
    await this.deliver({
      to: g.email,
      locale: this.locale(g.preferred_lang),
      template: 'complimentary_invite',
      endsAt: g.ends_at,
      grantId: g.id,
      invite: true,
    });
    return { id: g.id, status: g.status };
  }

  /**
   * After a verified sign-in (e-mail code, sign-in link or passkey of an account whose address was
   * verified): an open grant for the account's address becomes its contract. Idempotent. Changing the
   * account's address never calls this (owner decision 3), so a grant cannot move to another person.
   */
  async claim(userId: string): Promise<boolean> {
    if (!(await this.enabled())) return false;
    const out = await this.db.transaction().execute(async (trx): Promise<Outgoing | null> => {
      await this.lockUser(trx, userId);
      const user = await trx
        .selectFrom('users')
        .select(['email', 'kind', 'email_verified_at', 'preferred_lang'])
        .where('id', '=', userId)
        .executeTakeFirst();
      // A verified customer always has an address (a provisional one, pay first, is never verified).
      if (!user || user.kind !== 'customer' || !user.email_verified_at || !user.email) return null;
      const grant = await trx
        .selectFrom('complimentary_grants')
        .select(['id', 'ends_at'])
        .where('email', '=', user.email)
        .where('status', '=', 'pending')
        .executeTakeFirst();
      if (!grant) return null;
      if (grant.ends_at && grant.ends_at.getTime() <= Date.now()) {
        await trx
          .updateTable('complimentary_grants')
          .set({ status: 'expired', updated_at: sql`now()` })
          .where('id', '=', grant.id)
          .execute();
        return null;
      }
      const r = await this.activate(trx, grant, userId);
      if ('paid' in r) {
        // Stays pending; staff see why in the list (a paid contract is never changed).
        this.logger.info({ grantId: grant.id }, 'complimentary claim waits for a paid contract');
        return null;
      }
      await this.audit(trx, { id: userId, kind: 'customer' }, 'complimentary.claimed', grant.id, {
        subscriptionId: r.subscriptionId,
      });
      return {
        to: user.email,
        locale: this.locale(user.preferred_lang),
        template: 'complimentary_active',
        endsAt: grant.ends_at,
        grantId: grant.id,
      };
    });
    await this.deliver(out);
    return out !== null;
  }

  /** Ends the access at once (scanner: unprotected, like any ended contract). Idempotent. */
  async revoke(staffId: string, grantId: string, reason?: string | null) {
    const result = await this.db.transaction().execute(async (trx) => {
      const g = await trx
        .selectFrom('complimentary_grants')
        .select(['id', 'status', 'subscription_id', 'user_id'])
        .where('id', '=', grantId)
        .forUpdate()
        .executeTakeFirst();
      if (!g) throw new NotFoundException({ error: 'not_found' });
      if (g.status === 'revoked') return { id: g.id, status: g.status, out: null };
      if (g.user_id) await this.lockUser(trx, g.user_id);
      if (g.subscription_id) await this.endContract(trx, g.subscription_id, 'canceled');
      await trx
        .updateTable('complimentary_grants')
        .set({
          status: 'revoked',
          revoked_at: sql`now()`,
          revoked_by: staffId,
          updated_at: sql`now()`,
        })
        .where('id', '=', g.id)
        .execute();
      await this.audit(trx, { id: staffId, kind: 'staff' }, 'complimentary.revoked', g.id, {
        previous: g.status,
        ...(reason?.trim() ? { reason: reason.trim().slice(0, 200) } : {}),
      });
      // Only someone who had the access is told it ended (a pending invitation just lapses).
      const user =
        g.status === 'active' && g.user_id
          ? await trx
              .selectFrom('users')
              .select(['email', 'preferred_lang'])
              .where('id', '=', g.user_id)
              .where('email', 'is not', null)
              .$narrowType<{ email: NotNull }>()
              .executeTakeFirst()
          : undefined;
      const out: Outgoing | null = user
        ? {
            to: user.email,
            locale: this.locale(user.preferred_lang),
            template: 'complimentary_revoked',
            endsAt: null,
            grantId: g.id,
          }
        : null;
      return { id: g.id, status: 'revoked' as const, out };
    });
    await this.deliver(result.out);
    return { id: result.id, status: result.status };
  }

  /** Gives an expired or revoked grant a new term (null = unlimited). */
  async reactivate(staffId: string, grantId: string, endsAt: Date | null) {
    await this.requireEnabled();
    if (endsAt && endsAt.getTime() <= Date.now())
      throw new BadRequestException({ error: 'ends_at_past' });
    const result = await this.db.transaction().execute(async (trx) => {
      const g = await trx
        .selectFrom('complimentary_grants')
        .select(['id', 'status', 'email', 'user_id'])
        .where('id', '=', grantId)
        .forUpdate()
        .executeTakeFirst();
      if (!g) throw new NotFoundException({ error: 'not_found' });
      if (g.status === 'pending' || g.status === 'active')
        throw new ConflictException({ error: 'grant_open' });
      if (g.user_id) await this.lockUser(trx, g.user_id);
      const other = await trx
        .selectFrom('complimentary_grants')
        .select('id')
        .where('id', '<>', g.id)
        .where('status', 'in', OPEN)
        .where((eb) =>
          g.user_id
            ? eb.or([eb('email', '=', g.email), eb('user_id', '=', g.user_id)])
            : eb('email', '=', g.email),
        )
        .executeTakeFirst();
      if (other) throw new ConflictException({ error: 'grant_exists', grantId: other.id });
      await trx
        .updateTable('complimentary_grants')
        .set({
          status: 'pending',
          ends_at: endsAt,
          subscription_id: null,
          revoked_at: null,
          revoked_by: null,
          expiry_reminded_at: null,
          updated_at: sql`now()`,
        })
        .where('id', '=', g.id)
        .execute();
      let status: ComplimentaryStatus = 'pending';
      if (g.user_id) {
        const r = await this.activate(trx, { id: g.id, ends_at: endsAt }, g.user_id);
        if ('paid' in r) throw this.paidConflict(r.paid);
        status = 'active';
      }
      await this.audit(trx, { id: staffId, kind: 'staff' }, 'complimentary.reactivated', g.id, {
        previous: g.status,
        endsAt,
        status,
      });
      const user = g.user_id
        ? await trx
            .selectFrom('users')
            .select('preferred_lang')
            .where('id', '=', g.user_id)
            .executeTakeFirst()
        : undefined;
      const out: Outgoing = {
        to: g.email,
        locale: this.locale(user?.preferred_lang),
        template: status === 'active' ? 'complimentary_active' : 'complimentary_invite',
        endsAt,
        grantId: g.id,
        invite: status === 'pending',
      };
      return { id: g.id, status, out };
    });
    await this.deliver(result.out);
    return { id: result.id, status: result.status };
  }

  private async endContract(
    trx: Executor,
    subscriptionId: string,
    status: 'canceled' | 'expired',
  ): Promise<void> {
    await trx
      .updateTable('subscriptions')
      .set({
        status,
        will_renew: false,
        canceled_at: sql`coalesce(canceled_at, now())`,
        current_period_end: sql`least(coalesce(current_period_end, now()), now())`,
        updated_at: sql`now()`,
      })
      .where('id', '=', subscriptionId)
      .where('provider', '=', 'complimentary')
      .where('status', 'in', LIVE)
      .execute();
  }

  /**
   * Worker (hourly, with the subscription expiry): limited access ends at its date, grants follow their
   * contract, and grants whose account is gone or that stayed unclaimed for 12 months are deleted.
   */
  async sweep(): Promise<{ expired: number; deleted: number; reminded: number }> {
    // The reminder once per term, 7 days before the end (claimed: `UPDATE … RETURNING` marks it first).
    const remind = await this.db
      .updateTable('complimentary_grants as g')
      .from('users as u')
      .set({ expiry_reminded_at: sql`now()` })
      .whereRef('u.id', '=', 'g.user_id')
      .where('g.status', '=', 'active')
      .where('g.expiry_reminded_at', 'is', null)
      .where('g.ends_at', 'is not', null)
      .where('g.ends_at', '>', sql<Date>`now()`)
      .where('g.ends_at', '<=', sql<Date>`now() + make_interval(days => ${REMINDER_DAYS})`)
      .where('u.email', 'is not', null)
      .returning(['g.id', 'g.ends_at', 'u.email', 'u.preferred_lang'])
      .$narrowType<{ email: NotNull }>()
      .execute();
    for (const r of remind)
      await this.deliver({
        to: r.email,
        locale: this.locale(r.preferred_lang),
        template: 'complimentary_expiring',
        endsAt: r.ends_at,
        grantId: r.id,
      });

    const ended = await this.db
      .updateTable('subscriptions')
      .set({ status: 'expired', will_renew: false, updated_at: sql`now()` })
      .where('provider', '=', 'complimentary')
      .where('status', 'in', LIVE)
      .where('current_period_end', 'is not', null)
      .where('current_period_end', '<=', sql<Date>`now()`)
      .executeTakeFirst();
    const followed = await this.db
      .updateTable('complimentary_grants as g')
      .set({ status: 'expired', updated_at: sql`now()` })
      .where((eb) =>
        eb.or([
          eb.and([
            eb('g.status', '=', 'active'),
            eb.not(
              eb.exists(
                eb
                  .selectFrom('subscriptions as s')
                  .select('s.id')
                  .whereRef('s.id', '=', 'g.subscription_id')
                  .where('s.status', 'in', LIVE),
              ),
            ),
          ]),
          eb.and([
            eb('g.status', '=', 'pending'),
            eb('g.ends_at', 'is not', null),
            eb('g.ends_at', '<=', sql<Date>`now()`),
          ]),
        ]),
      )
      .returning(['g.id', 'g.user_id', 'g.ends_at', 'g.claimed_at'])
      .execute();
    // Told once: the status moves from active to expired a single time.
    for (const g of followed.filter((x) => x.user_id && x.claimed_at)) {
      const u = await this.db
        .selectFrom('users')
        .select(['email', 'preferred_lang'])
        .where('id', '=', g.user_id!)
        .where('email', 'is not', null)
        .$narrowType<{ email: NotNull }>()
        .executeTakeFirst();
      if (u)
        await this.deliver({
          to: u.email,
          locale: this.locale(u.preferred_lang),
          template: 'complimentary_expired',
          endsAt: g.ends_at ?? new Date(),
          grantId: g.id,
        });
    }
    const deleted = await this.db
      .deleteFrom('complimentary_grants')
      .where((eb) =>
        eb.or([
          // The account was deleted (users.id → SET NULL): the address goes too.
          eb.and([eb('claimed_at', 'is not', null), eb('user_id', 'is', null)]),
          eb.and([
            eb('user_id', 'is', null),
            eb('status', '<>', 'active'),
            eb('created_at', '<', sql<Date>`now() - ${RETENTION}`),
          ]),
        ]),
      )
      .executeTakeFirst();
    const expired = Number(ended.numUpdatedRows) + followed.length;
    return { expired, deleted: Number(deleted.numDeletedRows), reminded: remind.length };
  }

  /** Staff list with filters and search (audited read). */
  async list(staffId: string, filter: ListFilter) {
    const limit = Math.min(Math.max(filter.limit ?? 50, 1), 200);
    const offset = Math.max(filter.offset ?? 0, 0);
    let q = this.db
      .selectFrom('complimentary_grants as g')
      .leftJoin('users as u', 'u.id', 'g.user_id')
      .leftJoin('users as gb', 'gb.id', 'g.granted_by')
      .leftJoin('subscriptions as s', 's.id', 'g.subscription_id');
    if (filter.status) q = q.where('g.status', '=', filter.status);
    if (filter.category) q = q.where('g.category', '=', filter.category);
    const search = filter.q?.trim();
    if (search) q = q.where(sql<boolean>`g.email::text ILIKE ${`%${escapeLike(search)}%`}`);

    const rows = await q
      .select((eb) => [
        'g.id',
        'g.email',
        'g.category',
        'g.status',
        'g.ends_at as endsAt',
        'g.note',
        'g.created_at as createdAt',
        'g.claimed_at as claimedAt',
        'g.revoked_at as revokedAt',
        'g.invite_sent_at as inviteSentAt',
        'g.invite_count as inviteCount',
        'g.user_id as userId',
        'gb.display_name as grantedBy',
        'u.free_welcome_print_used as freeDecalUsed',
        's.status as subscriptionStatus',
        eb
          .exists(eb.selectFrom('users as a').select('a.id').whereRef('a.email', '=', 'g.email'))
          .as('hasAccount'),
        // Why a pending grant of an existing account waits: its live paid contract.
        eb
          .selectFrom('subscriptions as p')
          .innerJoin('users as pu', 'pu.id', 'p.user_id')
          .select('p.provider')
          .whereRef('pu.email', '=', 'g.email')
          .where('p.status', 'in', LIVE)
          .where('p.provider', '<>', 'complimentary')
          .limit(1)
          .as('paidProvider'),
      ])
      .orderBy('g.created_at', 'desc')
      .limit(limit)
      .offset(offset)
      .execute();

    const counts = await this.db
      .selectFrom('complimentary_grants')
      .select(['status', (eb) => eb.fn.countAll<string>().as('n')])
      .groupBy('status')
      .execute();
    await this.audit(
      this.db,
      { id: staffId, kind: 'staff' },
      'complimentary.list',
      null,
      { ...filter, q: search ? '[search]' : undefined, n: rows.length },
      true,
    );
    return {
      grants: rows.map((r) => ({
        ...r,
        freeDecalUsed: r.userId ? Boolean(r.freeDecalUsed) : null,
        hasAccount: Boolean(r.hasAccount),
      })),
      counts: Object.fromEntries(
        COMPLIMENTARY_STATUSES.map((s) => [s, Number(counts.find((c) => c.status === s)?.n ?? 0)]),
      ) as Record<ComplimentaryStatus, number>,
      enabled: await this.enabled(),
    };
  }
}

function escapeLike(s: string): string {
  return s.replace(/[\\%_]/g, (c) => `\\${c}`);
}
