import { Inject, Injectable } from '@nestjs/common';
import type { Logger } from 'pino';
import type { Db } from '../core/core.module';
import { RetryLaterError } from '../core/retry-later';
import { DB, LOGGER } from '../core/tokens';
import { STORE_BILLING, StoreApiError, type StoreBilling } from '../providers/ports';

/**
 * Outbox topic, payload `{ appUserId }`: queued by `run_retention()` for every provisional account it deletes, i.e.
 * one without a contract row left. That does not prove it never bought: a provisional account whose purchase moved
 * to an existing account (E3) has no row either, and its purchase may still sit under this id at RevenueCat. The
 * entitlement re-check below is what makes the delete safe. Not queued by the normal account deletion (that would
 * change existing behaviour; open item in handover §87).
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
 * The v1 read in step 2 is get-or-create: for an id RevenueCat never saw (no pay, coupon or restore tap) it creates
 * an empty customer, which step 3 of the same run deletes again. Accepted (controller ruling 2026-12-20): a
 * server-side REST read cannot trigger the device-level store transfer that rule A1 (`purchases.ts`) guards
 * against, the id is a server-generated pseudonymous UUID with no attributes, the account is already deleted on
 * our side, and the transient customer does not outlive the run unless the delete fails (then the event retries).
 * Every failed answer of either call (anything but 2xx or 404, a timeout, a network error) is logged with the id
 * and status and retried with backoff (`RetryLaterError`); after 10 attempts the outbox parks the event
 * (`processed_at` NULL) so ops can re-drive it, e.g. after a rotated secret key. Logs carry ids only (hard rule 4).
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
      // Get-or-create at RevenueCat (v1): an unknown id comes back as an empty customer (null here), which the
      // delete below removes in the same run. Why that is acceptable: the class comment.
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

  /**
   * Every failure retries: a refusal (401/403 after a key rotation) is as temporary as a 5xx, and a parked event can
   * be re-driven, a processed one is gone after 7 days. A 400 cannot happen (the id is validated as a UUID).
   */
  private failed(appUserId: string, step: 'read' | 'delete', err: unknown): never {
    const status = err instanceof StoreApiError ? err.status : null;
    this.logger.error({ appUserId, status }, `revenuecat clean-up: ${step} failed, will retry`);
    throw new RetryLaterError(`revenuecat clean-up: ${step} failed (${status ?? 'no answer'})`);
  }
}
