import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { z } from 'zod';
import { ZodPipe } from '../core/zod.pipe';
import { RequirePermission } from '../ops/access';
import { CurrentStaff } from '../ops/staff.guard';
import type { StaffContext } from '../ops/staff.service';
import {
  COMPLIMENTARY_CATEGORIES,
  COMPLIMENTARY_STATUSES,
  ComplimentaryService,
} from './complimentary.service';

/** An end date in the future, or null for unlimited access. */
const EndsAt = z
  .union([z.null(), z.coerce.date()])
  .refine((d) => d === null || d.getTime() > Date.now(), { message: 'ends_at_past' });

const Grant = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  category: z.enum(COMPLIMENTARY_CATEGORIES),
  endsAt: EndsAt,
  note: z.string().trim().max(500).nullish(),
  // § 7 UWG: staff confirm the person agreed to be invited.
  consentConfirmed: z.literal(true),
});
const Revoke = z.object({ reason: z.string().trim().max(200).nullish() });
const Reactivate = z.object({ endsAt: EndsAt });
const ListQuery = z.object({
  status: z.enum(COMPLIMENTARY_STATUSES).optional(),
  category: z.enum(COMPLIMENTARY_CATEGORIES).optional(),
  q: z.string().trim().max(254).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});

/** Complimentary access (Gratiszugang): staff grant, revoke and reactivate it; all calls audited. */
@Controller('ops/v1/complimentary')
export class OpsComplimentaryController {
  constructor(@Inject(ComplimentaryService) private readonly grants: ComplimentaryService) {}

  @Get()
  @RequirePermission('complimentary.read')
  list(
    @CurrentStaff() me: StaffContext,
    @Query(new ZodPipe(ListQuery)) query: z.infer<typeof ListQuery>,
  ) {
    return this.grants.list(me.userId, query);
  }

  @Post()
  @HttpCode(201)
  @RequirePermission('complimentary.manage')
  grant(@CurrentStaff() me: StaffContext, @Body(new ZodPipe(Grant)) body: z.infer<typeof Grant>) {
    return this.grants.grant(me.userId, body);
  }

  @Post(':id/revoke')
  @HttpCode(200)
  @RequirePermission('complimentary.manage')
  revoke(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Revoke)) body: z.infer<typeof Revoke>,
  ) {
    return this.grants.revoke(me.userId, id, body.reason);
  }

  @Post(':id/resend')
  @HttpCode(200)
  @RequirePermission('complimentary.manage')
  resend(@CurrentStaff() me: StaffContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.grants.resendInvite(me.userId, id);
  }

  @Post(':id/reactivate')
  @HttpCode(200)
  @RequirePermission('complimentary.manage')
  reactivate(
    @CurrentStaff() me: StaffContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodPipe(Reactivate)) body: z.infer<typeof Reactivate>,
  ) {
    return this.grants.reactivate(me.userId, id, body.endsAt);
  }
}
