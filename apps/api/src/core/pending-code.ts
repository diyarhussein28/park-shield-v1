import { timingSafeEqual } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import type { Redis } from 'ioredis';

/**
 * A 6-digit code waiting in Valkey (`EmailChangeService`, `SecureAccountService`): the entry holds the pending
 * address and an HMAC of the code (never the code), with a TTL. Tries are counted in a separate counter key that is
 * incremented atomically BEFORE the code is compared, so parallel guesses can never get more than `maxAttempts`
 * comparisons per code (review 2026-12-20: a read-compare-write of an `attempts` field let all parallel guesses
 * read the same count). The entry itself is only ever written by `storePendingCode` (with its TTL) and deleted
 * here, never written back, so it can never be recreated without a TTL.
 */
export interface PendingCode {
  email: string;
  codeHash: string;
}

const triesKey = (key: string) => `${key}:tries`;

// INCR and start the counter's TTL on the first try, in one step.
const COUNT_TRY = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
return n
`;

// Delete the entry only while it still holds the value read before: a newer code (a new request) is never spent
// by a guess at an older one.
const DELETE_IF_SAME = `
if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) end
return 0
`;

/** A new code replaces the pending one; its try counter starts again at 0. */
export async function storePendingCode(
  valkey: Redis,
  key: string,
  pending: PendingCode,
  ttlSeconds: number,
): Promise<void> {
  await valkey
    .multi()
    .set(key, JSON.stringify(pending), 'EX', ttlSeconds)
    .del(triesKey(key))
    .exec();
}

/** Drops a pending code and its try counter (cancel). */
export async function dropPendingCode(valkey: Redis, key: string): Promise<void> {
  await valkey.del(key, triesKey(key));
}

/**
 * Checks a code against the pending entry and spends it. Errors as before: `code_expired` (no entry, spent, or
 * tries used up; `attemptsLeft: 0` once the tries are used up) and `code_wrong` with `attemptsLeft`. The try is
 * counted before the comparison; the `maxAttempts`-th wrong try spends the code. `beforeTry` runs once the entry is
 * known and before the try is counted (a per-address limit). Returns the spent entry.
 */
export async function spendPendingCode(
  valkey: Redis,
  key: string,
  opts: {
    maxAttempts: number;
    ttlSeconds: number;
    /** The HMAC (hex) the entry must hold for the code given, computed by the caller. */
    expected: (pending: PendingCode) => string;
    beforeTry?: (pending: PendingCode) => Promise<void>;
  },
): Promise<PendingCode> {
  const raw = await valkey.get(key);
  if (!raw) throw new BadRequestException({ error: 'code_expired' });
  const pending = JSON.parse(raw) as PendingCode;
  await opts.beforeTry?.(pending);

  const n = Number(await valkey.eval(COUNT_TRY, 1, triesKey(key), opts.ttlSeconds));
  if (n > opts.maxAttempts) {
    await valkey.eval(DELETE_IF_SAME, 1, key, raw);
    throw new BadRequestException({ error: 'code_expired', attemptsLeft: 0 });
  }
  const ok = timingSafeEqual(
    Buffer.from(pending.codeHash, 'hex'),
    Buffer.from(opts.expected(pending), 'hex'),
  );
  if (!ok) {
    const spent = n >= opts.maxAttempts;
    if (spent) await valkey.eval(DELETE_IF_SAME, 1, key, raw);
    throw new BadRequestException({
      error: spent ? 'code_expired' : 'code_wrong',
      attemptsLeft: opts.maxAttempts - n,
    });
  }
  // Spend the code first: a second request with the same code (or one racing this) finds nothing.
  if (Number(await valkey.eval(DELETE_IF_SAME, 1, key, raw)) !== 1)
    throw new BadRequestException({ error: 'code_expired' });
  await valkey.del(triesKey(key));
  return pending;
}
