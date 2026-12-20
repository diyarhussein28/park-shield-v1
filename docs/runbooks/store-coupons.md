# Runbook: store coupons in production

Partner coupons for purchases in the app (App Store and Google Play). Design:
`docs/superpowers/specs/2026-12-09-store-coupons-design.md`; build, tests and device results: `docs/handover.md`
§76–§76b. Store texts and App Review notes: `docs/store-listing.md`.

## 0. How it works, in one paragraph

A coupon (e.g. `SOMMER25`) belongs to one **tier** (25, 50 or 75 %) and one or both **terms** (yearly, Lifetime).
The customer types it in the app („Gutscheincode“ under the order button on the plan screen; app ≤ 1.6:
„Gutscheincode?“). Our server checks it and **reserves** one
use for 30 minutes (`promo.reservation_minutes`). The discount itself is the store's own offer of that tier:
Google Play opens its purchase sheet with the offer (`coupon-25` …, Lifetime products `parkshield_lifetime_c25` …);
on iOS the app copies the tier's **Apple offer code** and opens Apple's offer-code sheet. After the purchase the
RevenueCat webhook reaches our server, and the purchase is matched to the coupon by the reservation
(`promo_redemptions`, match `reservation`). The yearly plan renews at the full 19,99 €.

| Tier | Yearly, first year | Lifetime (iOS / Android) |
| --- | --- | --- |
| 25 % | 14,99 € | 22,49 € / 21,99 € |
| 50 % | 9,99 € | 14,99 € / 14,99 € |
| 75 % | 4,99 € | 7,49 € / 6,99 € |

Tiers 25 and 50 are on, 75 is off (ops → Gutscheine → „Rabattstufen und Apple-Codes“).

## 1. Open ops on production

Ops is never on the internet (AD-01). On your computer, keep this open while you work:

```bash
ssh -N -L 3001:127.0.0.1:3001 root@<production-ip>
```

Then open http://localhost:3001 and sign in with your staff passkey (registered for `localhost`). The session ends
after 30 minutes without activity.

## 2. Switch the feature on (once, after the 1.3.0 store release)

Ops → Einstellungen → Kill switches → **„Store-Gutscheine: Codes prüfen und reservieren“** → on, with a reason (the
change is audited). Nothing else to do by hand: the worker job `promo.apple_codes` runs every 10 minutes and creates
one Apple custom code per enabled tier, good for 1,000 redemptions (topped up at 80 % use, replaced every 14 days,
quota 1,000,000 per quarter). Check after at most 10 minutes: ops → Gutscheine → „Rabattstufen und Apple-Codes“ →
every tier marked „an“ shows „Apple-Code: 1000 Codes in der Charge · 0 benutzt · läuft ab …“. Still „Noch kein
Apple-Code vorhanden“? Press „Code ersetzen“ on that tier: it creates the code at once; if that fails too, the
worker log shows „promo apple sweep failed“ (App Store Connect key, `infra/single/set-asc-key.sh`).

Off again = the same switch: new checks and reservations stop at once; purchases already made stay valid.

## 3. Create a coupon for a partner or campaign

Ops → Gutscheine → **„Neuer Store-Gutschein“**:

1. Code: your own („Eigener Gutscheincode“, 3–40 letters and digits, e.g. `KFZMUELLER25`) or „Zufälligen
   Gutscheincode erzeugen“.
2. „Rabattstufe“: 25, 50 or 75 % (75 only once the tier is on).
3. „Gilt für“: Jahresabo, Lifetime or both.
4. „Höchstens so oft einlösbar“: the limit (required).
5. Optional: „Gültig ab“ / „Gültig bis“, „Partner“ (for the commission), „Kampagne“ (a free name to filter by).
6. „Nur einmal pro Kunde“ (default on), „Nur für Neukunden“ if wanted.
7. „Store-Gutschein anlegen“.

## 4. Hand it out

Open the coupon („Öffnen“) → „Kampagnen-Link“: `https://park-shield.de/g/<CODE>` with „Link kopieren“ and a QR code.
The page shows the code with a copy button, the discount, the store badges and „In der App öffnen“; with the app
installed, `https://park-shield.de/app/gutschein/<CODE>` opens the plan screen with the coupon filled in. The
partner can also just say the code.

## 5. What the customer does

1. App → plan screen → „Gutscheincode“ under the order button (app ≤ 1.6: „Gutscheincode?“) → code → „Prüfen“:
   the discounted prices appear on the plan cards and the button; for the yearly plan „… im ersten Jahr, danach
   19,99 € / Jahr“ shows above the button.
2. Choose „Jährlich“ or „Lifetime“, tick the consent, tap „Zahlungspflichtig bestellen“ (iOS yearly coupon: „Mit
   Apple-Code kaufen“).
3. **Android:** Google's sheet with the discounted price → buy.
   **iOS:** the app shows and copies the Apple code → „Weiter zu Apple“ → paste in Apple's sheet → confirm → back
   in the app it checks by itself (at once, after 3 s and 6 s); „Kauf prüfen“ is the fallback.
4. „Willkommen bei ParkShield!“; the contract confirmation e-mail follows.

## 6. Follow up

- The coupon's page („Öffnen“): uses, refunded uses, revenue, proceeds (after 19 % VAT and the store fee,
  `promo.store_fee_pct`), partner commission, iOS / Android, link clicks; „Einlösungen als CSV“ for the partner.
- Change the limit or dates under „Bearbeiten“; „Beenden“ stops the coupon (uses already made stay).
- A refund in the store marks the use as refunded and leaves it out of the money sums.
- Logs: „double subscription: a second store contract is still running next to the live one“ means a customer
  pays a second store contract next to a live one (e.g. a yearly subscription after a Lifetime): tell them to
  cancel it in their Apple / Google account, or refund it in the store.

## 7. When something is wrong

| Problem | What to do |
| --- | --- |
| A coupon leaked (used far beyond the partner) | „Beenden“ on the coupon; for iOS also „Code ersetzen“ on the tier (the old Apple code stops working for new customers) |
| Apple sheet says the code was used / is invalid | „Code ersetzen“ on the tier, then the customer checks the coupon again |
| Purchase not shown in the app | Ask the customer to open the app again (it syncs at start) or tap „Kauf prüfen“; ops Customer 360 shows the subscription |
| Something goes badly wrong | Kill switch off (§2); nothing already bought is touched |

## 8. Example: three influencers, 25 % each

Three influencers (Peter, Maged, Mona) advertise the app; everyone who signs up with their code gets 25 % off, and
each influencer earns a commission on their own sales. All in production ops (§1); the feature is on (§2) and both
25 % tiers show an Apple code.

**1. One partner per influencer.** Ops → Partner → „Neuer Partner“, three times:

| Field | Peter | Maged | Mona |
| --- | --- | --- | --- |
| Name | Peter | Maged | Mona |
| Art | Sonstige | Sonstige | Sonstige |
| Kontakt-E-Mail | their address | their address | their address |
| Provision in % | as agreed, e.g. 20 | 20 | 20 |

„Partner anlegen“. The partner is what lets the system compute each influencer's commission.

**2. One coupon per influencer.** Ops → Gutscheine → „Neuer Store-Gutschein“, three times:

| Field | Value |
| --- | --- |
| Eigener Gutscheincode | `PETER25` / `MAGED25` / `MONA25` |
| Rabattstufe | 25 % |
| Gilt für | Jahresabo and Lifetime |
| Höchstens so oft einlösbar | e.g. 1000, as agreed |
| Gültig bis | end of the campaign (optional) |
| Partner | Peter / Maged / Mona |
| Kampagne | one shared name, e.g. `Influencer Dez 2026` |
| Nur einmal pro Kunde | on |
| Nur für Neukunden | on, if the discount is for new customers only |

„Store-Gutschein anlegen“.

**3. Hand out the links.** Each coupon → „Öffnen“ → „Kampagnen-Link“ → „Link kopieren“ (a QR code is there too):
`https://park-shield.de/g/PETER25`, `…/g/MAGED25`, `…/g/MONA25`. Each influencer puts the link in their bio or post
and says the code in the video. The customer opens the link or types the code under „Gutscheincode“ and pays
14,99 € for the first year (then 19,99 €), or 22,49 € (iOS) / 21,99 € (Android) for Lifetime.

**4. Follow up and pay.** In the coupon list filter „Kampagne“ = `Influencer Dez 2026` to see the three together.
Each coupon's page shows uses, refunds, revenue, proceeds, the influencer's **commission**, iOS / Android and link
visits. One yearly sale: the customer pays 14,99 € → 12,60 € without VAT → about 10,71 € after the 15 % store fee →
20 % commission ≈ 2,14 €. For the monthly payout download „Einlösungen als CSV“ per coupon and send it with the
payment.

**5. End the campaign.** The coupon ends by itself at „Gültig bis“, or press „Beenden“; customers who already used it
keep their plan.

Notes:

- On iOS the three coupons share the one Apple code of the 25 % tier. That is fine: each purchase is credited to the
  right influencer through the reservation the app makes when the coupon is checked.
- If someone posts the **Apple code** itself instead of their coupon, purchases arrive without a coupon and the system
  warns (`promo.leak_alert_count`): press „Code ersetzen“ on the tier.
- Free access for the influencers themselves is separate: ops → Gratiszugang (category Influencer,
  `docs/complimentary-access.md`).
