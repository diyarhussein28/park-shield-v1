# One code from stock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or
> superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** In stock mode a car's code is the code of a printed in-house sticker from the first day; ops packs that
same sticker.

**Architecture:** One new `TokensService.assign()` picks the sticker (or falls back to a random code) and every
vehicle code path calls it. Packing gets an „own sticker“ branch; the chip workflow accepts assigned stickers.
Ops and app only show what the API now says.

**Tech Stack:** NestJS + Kysely (API, Vitest integration tests), Next.js ops app, Expo app (Jest).

**Spec:** `docs/superpowers/specs/2026-12-21-one-code-from-stock-design.md`

## Global Constraints

- Only when `fulfillment.mode = from_stock`; `on_demand` unchanged.
- Batch status `printed` or `shipped`, batch kind `inhouse_nfc`, token `in_stock`, `vehicle_id IS NULL`,
  lowest `serial_no`, `FOR UPDATE OF t SKIP LOCKED`.
- Tag event reason `stock_registration`.
- All UI text through i18n (ops: `packages/i18n` de + en; app: `apps/mobile/src/lib/i18n.ts` de + en).
- No migration, no new public route, codes never logged.

## Review Focus

1. Two sign-ups at the same moment never get the same sticker (SKIP LOCKED on `t` only, not on the batch row).
2. A batch still `generated` is never used.
3. A second order for a car whose own sticker already shipped falls back to another sticker (today's flow).
4. „Beschädigt“ cannot revoke an assigned code.
5. Existing cars and `on_demand` behave exactly as before.

---

### Task 1: `TokensService.assign()` and every vehicle code path

**Files:** Modify `apps/api/src/vehicles/tokens.service.ts`, `apps/api/src/vehicles/vehicles.service.ts`,
`apps/api/src/orders/orders.service.ts`, `apps/api/src/billing/billing.service.ts`; Test
`apps/api/src/ops/back-office.test.ts`.

**Interfaces:** Produces `assign(trx, vehicleId: string, actor?: TagActor): Promise<{ id: string; code: string;
serial: number | null }>`.

- [ ] Test: from_stock, one `generated` batch and one batch marked printed → a new car's code is the printed
  batch's lowest serial (`vehicle.decal.serial`), scan works, tag event `stock_registration`; a second car gets
  the next serial; `on_demand` → `serial` null; from_stock without a printed batch → `serial` null.
- [ ] Test: ops override new code (`POST /ops/v1/vehicles/:id/new-code`) in from_stock takes the next serial.
- [ ] Implement `assign()` (SettingsService injected) and call it in `create`, `issueKeepingDesign`,
  `revokeAndReissue`, `issuePaidCode`, `replaceStickers`.
- [ ] Run `cd apps/api && npx vitest run src/ops/back-office.test.ts src/vehicles` — PASS. Commit.

### Task 2: chip writing and packing of the own sticker

**Files:** Modify `apps/api/src/ops/stickers.service.ts`, `apps/api/src/ops/fulfilment.service.ts`,
`apps/api/src/orders/orders.service.ts`; Test `apps/api/src/ops/back-office.test.ts`.

- [ ] Test: own sticker → `readySticker` works on the assigned sticker; `damaged` on it answers 409
  `not_in_stock`; `print-options` says `sameCode: true`; order → scan own code → `packed`, car keeps the same
  code, `changeOver` null, no new `code_issuances` row; after shipping `print-options` says `sameCode: false`.
- [ ] Implement: `workable(id, allowAssigned)`; `present().ready` true for a locked assigned sticker too;
  own-sticker branch first in `scanStockSticker`; `orderQuery` adds `serial` and `stickerId`; customer page
  decals add `serial`; `printOptions` adds `shipped.sameCode`.
- [ ] Run the back-office suite — PASS. Commit.

### Task 3: ops pages and app text

**Files:** Modify `apps/ops/app/bestellungen/[id]/order-detail.tsx`, `apps/ops/app/bestellungen/orders.tsx`,
`apps/ops/app/lager/aufkleber/[id]/sticker.tsx`, `apps/ops/app/kunden/[id]/customer-360.tsx`,
`packages/i18n/src/messages/{de,en}.ts`, `apps/mobile/src/app/fahrzeug/drucken/[id].tsx`,
`apps/mobile/src/lib/{i18n,portal}.ts`; Test the app print screen test.

- [ ] Ops: pack box shows the reserved serial with a link to its sticker page; sticker page allows the chip
  steps for an assigned sticker; customer page shows the serial next to the code.
- [ ] App test: `sameCode` → banner `printConfirmSameCode`, not `printConfirmNewCode`.
- [ ] Run ops typecheck/lint, i18n parity test, app tests. Commit, push, handover note.
