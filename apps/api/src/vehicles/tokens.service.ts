import { Inject, Injectable } from '@nestjs/common';
import { sql, type Transaction } from 'kysely';
import type { FieldCrypto } from '../core/crypto';
import { randomCrockford, sha256 } from '../core/crypto';
import { SettingsService } from '../core/settings.service';
import { CRYPTO } from '../core/tokens';
import type { DB } from '../db/types.generated';
import { TagsService, type TagActor } from './tags.service';

export const CODE_LENGTH = 10; // Crockford Base32, 50 random bits (SC-01)
const CROCKFORD_CODE = /^[0-9A-HJKMNP-TV-Z]{10}$/;

/** Crockford decoding is forgiving about look-alikes: O→0, I/L→1, case and hyphens ignored. */
export function normalizeCode(raw: string): string | null {
  const code = raw.toUpperCase().replace(/-/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return CROCKFORD_CODE.test(code) ? code : null;
}

/**
 * Decal codes. Lookups only ever use `code_hash`; `code_enc` exists solely so decal files can be
 * re-rendered (README hard rule 1), and ops only ever see `code_hint`.
 */
@Injectable()
export class TokensService {
  constructor(
    @Inject(CRYPTO) private readonly crypto: FieldCrypto,
    @Inject(TagsService) private readonly tags: TagsService,
    @Inject(SettingsService) private readonly settings: SettingsService,
  ) {}

  /**
   * The code a vehicle gets (registration, every new code). Owner decision 2026-12-21
   * (docs/superpowers/specs/2026-12-21-one-code-from-stock-design.md): in stock mode it is the code
   * of a real sticker from our in-house stock, so the QR code the owner prints himself is the code of
   * the sticker we ship later, only its NFC chip is added. The lowest free serial number inside
   * `stock.assign_range` (the stickers on hand, chosen in ops); `SKIP LOCKED` on the code row only, so
   * two sign-ups at once never get the same sticker. Without such a sticker: a random code, as before.
   */
  async assign(
    trx: Transaction<DB>,
    vehicleId: string,
    actor: TagActor = 'owner',
  ): Promise<{ id: string; code: string; serial: number | null }> {
    const range = await this.settings.get<{ from: number; to: number } | null>(
      'stock.assign_range',
      null,
    );
    if (
      range &&
      (await this.settings.get('fulfillment.mode', 'on_demand')) === 'from_stock' &&
      !(await this.ownerInTrial(trx, vehicleId))
    ) {
      const sticker = await trx
        .selectFrom('qr_tokens as t')
        .innerJoin('token_batches as b', 'b.id', 't.batch_id')
        .select(['t.id', 't.code_enc', 't.serial_no'])
        .where('t.status', '=', 'in_stock')
        .where('t.vehicle_id', 'is', null)
        .where('t.serial_no', '>=', range.from)
        .where('t.serial_no', '<=', range.to)
        .where('b.kind', '=', 'inhouse_nfc')
        .orderBy('t.serial_no')
        .limit(1)
        .forUpdate('t')
        .skipLocked()
        .executeTakeFirst();
      if (sticker) {
        await this.tags.transition(
          trx,
          sticker.id,
          'assigned',
          actor,
          'stock_registration',
          vehicleId,
        );
        return { id: sticker.id, code: this.decrypt(sticker.code_enc), serial: sticker.serial_no };
      }
    }
    return { ...(await this.issue(trx, vehicleId, null, actor)), serial: null };
  }

  /** A free trial takes no sticker from the stock: its code is random (owner decision 2027-01-01). */
  private async ownerInTrial(trx: Transaction<DB>, vehicleId: string): Promise<boolean> {
    const row = await trx
      .selectFrom('subscriptions as s')
      .innerJoin('vehicles as v', 'v.owner_user_id', 's.user_id')
      .select('s.id')
      .where('v.id', '=', vehicleId)
      .where('s.status', 'in', ['active', 'past_due'])
      .where('s.trial_ends_at', 'is not', null)
      .where('s.first_paid_at', 'is', null)
      .executeTakeFirst();
    return Boolean(row);
  }

  /**
   * A code for a vehicle, assigned at once (it works as soon as the sticker is on the car, no
   * activation step), or (vehicleId null) a pre-printed stock code that waits in stock.
   */
  async issue(
    trx: Transaction<DB>,
    vehicleId: string | null,
    batchId: string | null = null,
    actor: TagActor = vehicleId ? 'owner' : 'admin',
  ): Promise<{ id: string; code: string }> {
    const status = vehicleId ? ('assigned' as const) : ('in_stock' as const);
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = randomCrockford(CODE_LENGTH);
      const row = await trx
        .insertInto('qr_tokens')
        .values({
          vehicle_id: vehicleId,
          batch_id: batchId,
          code_hash: sha256(code),
          code_enc: this.crypto.encrypt(code),
          key_version: this.crypto.keyVersion,
          code_hint: code.slice(-4),
          status,
          // The database clock, like the ledger's issued_at (the 10-day wait compares both).
          ...(vehicleId ? { assigned_at: sql<Date>`now()` } : {}),
        })
        .onConflict((oc) => oc.column('code_hash').doNothing())
        .returning('id')
        .executeTakeFirst();
      if (row) {
        await this.tags.created(trx, row.id, status, actor, vehicleId ? 'registered' : 'stock');
        return { id: row.id, code };
      }
    }
    throw new Error('could not issue a unique decal code');
  }

  /**
   * In-house stock (2026-11-27): `count` codes for a batch in chunks, each with the next serial
   * number (`qr_tokens_serial_seq`, `PS-000001`), all `in_stock`, with their first tag event.
   * A code that collides with an existing one is simply drawn again.
   */
  async issueStock(trx: Transaction<DB>, batchId: string, count: number): Promise<number> {
    let made = 0;
    for (let attempt = 0; made < count && attempt < 5; attempt++) {
      while (made < count) {
        const n = Math.min(500, count - made);
        const rows = Array.from({ length: n }, () => {
          const code = randomCrockford(CODE_LENGTH);
          return {
            batch_id: batchId,
            code_hash: sha256(code),
            code_enc: this.crypto.encrypt(code),
            key_version: this.crypto.keyVersion,
            code_hint: code.slice(-4),
            status: 'in_stock' as const,
            serial_no: sql<number>`nextval('qr_tokens_serial_seq')`,
          };
        });
        const ids = await trx
          .insertInto('qr_tokens')
          .values(rows)
          .onConflict((oc) => oc.column('code_hash').doNothing())
          .returning('id')
          .execute();
        if (ids.length)
          await trx
            .insertInto('tag_events')
            .values(
              ids.map((r) => ({
                qr_token_id: r.id,
                from_status: null,
                to_status: 'in_stock' as const,
                actor: 'admin',
                reason: 'stock',
              })),
            )
            .execute();
        made += ids.length;
        if (ids.length < n) break; // a collision: the next attempt draws the missing ones
      }
    }
    if (made < count) throw new Error('could not issue unique stock codes');
    return made;
  }

  decrypt(codeEnc: Buffer): string {
    return this.crypto.decrypt(codeEnc);
  }
}
