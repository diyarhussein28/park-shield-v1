import { Inject, Injectable } from '@nestjs/common';
import type { Logger } from 'pino';
import { BillingService } from '../billing/billing.service';
import { ComplimentaryService } from '../complimentary/complimentary.service';
import type { Db } from '../core/core.module';
import { RetryLaterError } from '../core/retry-later';
import { DB, LOGGER } from '../core/tokens';
import { queueWelcomeLetterCheck } from '../letters/trigger';

/** Outbox topic: a provisional account was secured („Konto sichern“, pay first). */
export const ACCOUNT_SECURED_TOPIC = 'account.secured';

/**
 * `contractUserId`: the account that holds the contract rows (the provisional account P, also after E3).
 * `accountId`: the account the person continues as (P for E1/E2, the existing account A for E3).
 */
export interface AccountSecuredPayload {
  contractUserId: string;
  accountId: string;
}

/**
 * Pay first (design 2026-12-20, §8 „Exactly once“): what follows a committed „Konto sichern“. Runs in the worker
 * (outbox, at least once) and is idempotent:
 * 1. the contract confirmation for every contract of `contractUserId` that has none yet — the row lock in
 *    `BillingService.sendContractConfirmation` makes a racing store sync and this handler send one mail;
 * 2. the complimentary claim for the address just proved (a paid contract keeps a grant pending);
 * 3. the welcome-letter check.
 */
@Injectable()
export class AccountSecuredService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(BillingService) private readonly billing: BillingService,
    @Inject(ComplimentaryService) private readonly complimentary: ComplimentaryService,
    @Inject(LOGGER) private readonly logger: Logger,
  ) {}

  async handle(p: AccountSecuredPayload): Promise<void> {
    const contracts = await this.db
      .selectFrom('subscriptions as s')
      .select('s.id')
      .where('s.user_id', '=', p.contractUserId)
      .where('s.contract_no', 'is not', null)
      .where('s.status', '<>', 'incomplete')
      .where((eb) =>
        eb.not(
          eb.exists(
            eb
              .selectFrom('contract_confirmations as c')
              .select('c.id')
              .whereRef('c.subscription_id', '=', 's.id'),
          ),
        ),
      )
      .orderBy('s.created_at')
      .execute();
    for (const c of contracts) {
      const outcome = await this.billing.sendContractConfirmation(c.id);
      // Secured and committed before this event was queued, so a recipient exists; a deferral means the account
      // changed meanwhile (Task 4's re-render gave up): the outbox tries again with backoff.
      if (outcome === 'deferred') {
        this.logger.warn(
          { subscriptionId: c.id, userId: p.contractUserId },
          'account secured: contract confirmation deferred, retrying',
        );
        throw new RetryLaterError('contract confirmation deferred');
      }
    }
    await this.complimentary.claim(p.accountId);
    await queueWelcomeLetterCheck(this.db, p.accountId);
  }
}
