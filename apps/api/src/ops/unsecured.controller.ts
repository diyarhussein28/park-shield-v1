import { Controller, Get, Inject, Injectable } from '@nestjs/common';
import type { Db } from '../core/core.module';
import { DB } from '../core/tokens';
import { RequirePermission } from './access';
import { CurrentStaff } from './staff.guard';
import { StaffService, type StaffContext } from './staff.service';

const LIMIT = 200;

export interface UnsecuredRow {
  contractNo: string;
  provider: string;
  status: string;
  purchasedAt: string | null;
}

/**
 * Pay first (2026-12-20): contracts that belong to an account without an e-mail („Konto sichern“ not done
 * yet). Support sees the contract number, store, status and purchase date and nothing else: no user id, no
 * address, no name. The row is how staff find a purchase that a customer asks about, by the contract number
 * in the store receipt or the mail they will get after securing.
 */
@Injectable()
export class UnsecuredService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(StaffService) private readonly staff: StaffService,
  ) {}

  async list(by: StaffContext): Promise<{ rows: UnsecuredRow[] }> {
    const rows = await this.db
      .selectFrom('subscriptions as s')
      .innerJoin('users as u', 'u.id', 's.user_id')
      .select(['s.contract_no', 's.provider', 's.status', 's.original_purchase_at', 's.created_at'])
      .where('u.email', 'is', null)
      // A provisional account merged into an existing one (E3) is secured: its contract follows the store transfer.
      .where('u.merged_into', 'is', null)
      .orderBy('s.created_at', 'desc')
      .limit(LIMIT)
      .execute();
    await this.staff.auditRead(by.userId, 'ops.unsecured_view', 'subscriptions', null);
    return {
      rows: rows.map((r) => ({
        contractNo: r.contract_no ?? '–',
        provider: r.provider,
        status: r.status,
        purchasedAt: new Date(r.original_purchase_at ?? r.created_at).toISOString(),
      })),
    };
  }
}

@Controller('ops/v1/customers')
export class OpsUnsecuredController {
  constructor(@Inject(UnsecuredService) private readonly unsecured: UnsecuredService) {}

  @Get('unsecured')
  @RequirePermission('customer.read_masked')
  list(@CurrentStaff() me: StaffContext) {
    return this.unsecured.list(me);
  }
}
