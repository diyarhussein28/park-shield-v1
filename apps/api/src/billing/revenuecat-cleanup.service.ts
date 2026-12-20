import { Inject, Injectable } from '@nestjs/common';
import type { Logger } from 'pino';
import type { Db } from '../core/core.module';
import { RetryLaterError } from '../core/retry-later';
import { DB, LOGGER } from '../core/tokens';
import { STORE_BILLING, StoreApiError, type StoreBilling } from '../providers/ports';

/**
 * Outbox topic, payload `{ appUserId }`: queued by `run_retention()` for every provisional account it deletes (no
 * contract row, so it never bought). Not queued by the normal account deletion (that would change existing
 * behaviour; open item in handover §87).
 */
export const REVENUECAT_DELETE_TOPIC = 'revenuecat.delete_customer';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Pay first (design 2026-12-20 §9, plan Decision 8): deletes the RevenueCat customer of a deleted provisional
 * account. RevenueCat may know the id after a pay, coupon or restore tap; a customer with a purchase stays there as
 * the store record. Runs in the worker (outbox, at least once), so every step is safe to repeat:
 * 1. never an id that is an account of ours (a `users` row exists);
 * 2. the entitlement is read again right before the delete: a subscriber that has (or ever had) it is kept;
 * 3. the delete; RevenueCat's 404 counts as done.
 * 5xx, 408, 429, timeouts and network errors retry with backoff (`RetryLaterError`); any other 4xx stops with an
 * error log. Logs carry the id only (hard rule 4).
 */
@Injectable()
export class RevenueCatCleanupService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(STORE_BILLING) private readonly store: StoreBilling,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  /** The outbox handler: a payload without a valid id can never succeed, so it is logged and dropped. */
  async handle(payload: Record<string, unknown>): Promise<void> {
    const appUserId = payload.appUserId;
    if (typeof appUserId !== 'string' || !UUID.test(appUserId)) {
      this.logger.error(
        { topic: REVENUECAT_DELETE_TOPIC },
        'revenuecat clean-up: payload without a valid app user id, skipped',
      );
      return;
    }
    await this.deleteCustomer(appUserId);
  }

  async deleteCustomer(appUserId: string): Promise<'deleted' | 'kept'> {
    const account = await this.db
      .selectFrom('users')
      .select('id')
      .where('id', '=', appUserId)
      .executeTakeFirst();
    if (account) {
      this.logger.error({ appUserId }, 'revenuecat clean-up: the id is an account, kept');
      return 'kept';
    }
    let subscriber;
    try {
      subscriber = await this.store.getSubscriber(appUserId);
    } catch (err) {
      return this.failed(appUserId, 'read', err);
    }
    if (subscriber) {
      this.logger.error(
        { appUserId },
        'revenuecat clean-up: the customer has the entitlement, kept',
      );
      return 'kept';
    }
    try {
      await this.store.deleteSubscriber(appUserId);
    } catch (err) {
      return this.failed(appUserId, 'delete', err);
    }
    this.logger.info({ appUserId }, 'revenuecat clean-up: customer deleted');
    return 'deleted';
  }

  /** A refusal (4xx but 408/429) stops for good; anything else is worth another try later. */
  private failed(appUserId: string, step: 'read' | 'delete', err: unknown): 'kept' {
    const status = err instanceof StoreApiError ? err.status : null;
    if (status !== null && status >= 400 && status < 500 && status !== 408 && status !== 429) {
      this.logger.error(
        { appUserId, status },
        `revenuecat clean-up: ${step} refused, not retried; the customer stays`,
      );
      return 'kept';
    }
    throw new RetryLaterError(`revenuecat clean-up: ${step} failed (${status ?? 'no answer'})`);
  }
}
