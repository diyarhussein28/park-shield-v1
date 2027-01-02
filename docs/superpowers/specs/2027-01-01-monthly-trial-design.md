# Monthly plan, 7-day store trial and the trial's QR code

Owner decision 2027-01-01 ("make it all"; the owner reports that the lawyer accepted the proposal
`ParkShield_Subscription_Proposal.md`). Everything is behind two switches, both **off** by default.

## Offer

| Plan | Price | Trial | Sold through |
| --- | --- | --- | --- |
| Monthly (new) | 1,99 € / month | 7 days, then renews | App Store, Google Play |
| Yearly | 19,99 € / year | 7 days, then renews | App Store, Google Play (Stripe: no trial) |
| Lifetime | 29,99 € once | none | as today |

Existing contracts, coupons, complimentary access and issued codes do not change.

## Rules

1. **Payment is a store fact.** RevenueCat's REST subscriber says `period_type`. A trial contract counts as
   paid only when the period is no trial any more, there is no billing issue and no refund, and the reported
   price is not zero. Time passing or an active entitlement is never a payment.
2. **In trial** = `trial_ends_at IS NOT NULL AND first_paid_at IS NULL`. Rows without a trial keep NULLs.
3. **Code in the trial:** a random code, never one from the sticker stock. It is a full code (scan, alert,
   chat, PDF to print at home) and is never given to anybody else.
4. **Stickers in the trial:** no order, free or paid (409 `trial_active`).
5. **First payment** (one transaction with `first_paid_at`): payment@ mail and the push "sticker available".
   The free order opens; the app shows it until it is used.
6. **Stock is taken at packing**, not at payment: an order with no stock waits as `paid`, nothing is reserved
   for people who never order. The packed sticker starts today's change-over.
7. **Overlap:** the trial code works until the new sticker is tested, or 14 days after **shipping**
   (`fulfillment.old_code_grace_days`). A returned parcel pauses the deadline (exists since 2026-11-27).
8. **Free sticker once per account** (`users.free_welcome_print_used`), also after cancelling and coming back.
9. **Reminder** once, 2 days before the trial ends, by e-mail and push, while it will renew.

## States

| From | Event | To | Effect |
| --- | --- | --- | --- |
| – | store trial starts | in trial | contract confirmation with trial terms; random code |
| in trial | customer cancels | in trial, `will_renew = false` | access until the trial ends, no reminder |
| in trial | trial ends, cancelled | expired | code inactive |
| in trial | charge fails | past_due, still in trial | access in the grace period, no sticker |
| in trial / past_due | first payment | paid | `first_paid_at`, payment@, push, free order |
| paid | refund | expired, refunded | unprinted orders cancelled, code inactive |
| expired | buys again | active | same row; paid if the store charged |

## Switches

- `plans.monthly_enabled`: the app shows the monthly plan.
- `trial.enabled`: the app shows and buys the trial offer.

The server handles trial and monthly contracts whatever the switches say: the store decides.

## Store set-up rules

- **Google Play:** the trial offer is for new customers only and carries the tag `rc-ignore-offer`. Otherwise RevenueCat picks the trial for
  every app version by itself, also for old ones whose paywall does not explain it.
- **Apple:** an introductory offer applies to every version. Add it to the **yearly** product only once the
  version with this paywall is the one customers use; the new monthly product can have it from the start.
- New product id `parkshield_monthly` in both stores, in the same subscription group as the yearly one.

## Naming the trial before the paywall (owner-approved mockups, 2027-01-02)

- Welcome (last slide), Start without a plan and the locked tabs name it from the server's switches, always with „für Neukunden“ and the
  price after it. The store is not asked before the sign-in. Former customers see none of it.
- The paywall shows a trial only after the store confirmed it, per plan: badge, timeline (today, our reminder, first payment), how to
  pay nothing. Lifetime has no trial (stores give trials to subscriptions only) and says so.
- „Kostenlos testen“ selects a plan that has the trial; everywhere else yearly stays selected.
