import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'kysely';
import type { FunnelPlatform, FunnelStep } from '@parkshield/shared';
import type { Db } from '../core/core.module';
import { DB } from '../core/tokens';

/** Anonymous daily step counts (2026-12-18): nothing that could point to a person is stored. */
@Injectable()
export class FunnelService {
  constructor(@Inject(DB) private readonly db: Db) {}

  async count(step: FunnelStep, platform: FunnelPlatform, appVersion: string): Promise<void> {
    await this.db
      .insertInto('funnel_counts')
      .values({
        day: sql<Date>`(now() AT TIME ZONE 'UTC')::date`,
        step,
        platform,
        app_version: appVersion,
        count: 1,
      })
      .onConflict((oc) =>
        oc
          .columns(['day', 'step', 'platform', 'app_version'])
          .doUpdateSet({ count: sql<number>`funnel_counts.count + 1` }),
      )
      .execute();
  }
}
