# One code from stock — design (2026-12-21)

Owner decision, approved in the session on 2026-12-21 („تمام بلش“).

## Intent

A customer who signs up, pays and adds a car gets, at once, the code of a real sticker from our in-house NFC
stock. He prints that QR code himself and uses it until the sticker arrives. Ops later writes and locks the NFC
chip of **that same sticker** and ships it. The code in the app is the code on the shipped sticker, only the NFC
chip is added: one code per car from the first day, no change-over, nothing for the customer to switch.

## Goals

- The first code of a car comes from in-house stock when `fulfillment.mode = from_stock`.
- Every later code of a car (free or paid new code, ops override, ops reissue, resubscribe) comes from stock the
  same way.
- Ops packs the car's own sticker: scan it, chip locked, packed. No new code, no 14-day change-over.
- Ops sees which sticker belongs to the car (serial number) on the order and on the customer page.

## Non-goals and anti-goals

- No change for `on_demand` (production today): random code, print of the same code.
- No change for cars that already have a code: they keep it; their order uses today's change-over flow.
- Never hand out the code of a sticker that does not exist on paper: a failure even if the code works.
- No migration and no new public route.

## Rules

1. **Which sticker:** the lowest serial number among in-house codes that are `in_stock`, have no vehicle, and
   lie inside the numbers ops chose as on hand (setting `stock.assign_range` = `{from, to}`, saved on the
   stock page „Nummern für neue Fahrzeuge“, `PUT /ops/v1/stickers/assign-range`, permission `tokens.manage`,
   versioned and audited as `settings.update`). Owner request the same day: „we tell it 1–1000 are here and it
   picks from those“; this replaces the first idea of using the batch status `printed`. Locked with
   `FOR UPDATE OF t SKIP LOCKED`, so two sign-ups never get the same sticker.
2. **Fallback:** no numbers chosen, or none of them free: a new random code, as today. The stock page shows
   how many of the chosen numbers are still free and warns when none is left.
3. **Tag event:** `in_stock → assigned`, reason `stock_registration`, actor as before.
4. **Chip writing:** the ops sticker page writes, checks and locks the chip of an `assigned` in-house sticker
   too (the chip carries the sticker's own URL, independent of the car). „Beschädigt“ stays for `in_stock`
   stickers only: an assigned code must not be revoked from the stock page.
5. **Packing:** scanning the order's own sticker (same code, in-house, assigned to this car, chip locked) sets
   the order `packed`; nothing else changes. Scanning another free, ready sticker keeps today's flow (the car
   gets that code; the old one works until the test, at the latest 14 days after shipping), for a damaged or
   lost own sticker.
6. **App:** the print confirmation says „same code, plus NFC chip“ instead of „new code“ when the order will
   carry the car's own stock sticker (`shipped.sameCode` from `GET /v1/vehicles/:id/print-options`).

## Approaches considered

- **A. Reserve a printed stock sticker at sign-up (chosen).** Exactly the owner's flow; staff find the sticker
  by its serial number. Cost: a customer who never orders keeps a sticker reserved in the box.
- **B. Random code at sign-up, print that code with NFC per order in house.** Same code too, no reserved
  stickers, but every order needs its own print run; not the owner's „from our stock“.
- **C. Today's change-over.** Two codes per car for up to 14 days; the owner does not want it.

## Rollout

Test server first (already `from_stock`). Production only after the owner's OK: switch `fulfillment.mode`, and
choose the numbers on hand on the stock page (until then customers keep random codes). The 1.6.0 app on production still shows the old
„neuer Code“ banner on the print confirmation until 1.7.0.

## Left to the builder

Text wording of the ops hints and the app line (German first, English after), test layout.
