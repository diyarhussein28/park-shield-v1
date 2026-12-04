# Making our own QR + NFC stickers (print → cut → chip → pack → ship)

The whole chain for stickers from our own stock, from an empty batch to the parcel. Background:
[`nfc-sticker-plan.md`](../nfc-sticker-plan.md), `docs/handover.md` §27, §33, §62 and §71. Every page named here
is in the ops app (back office); every file download and every chip step writes an audit entry.

You need: A4 label paper (full sheet), a printer, a paper trimmer (or a steel ruler and a knife), round
NTAG215 NFC tags, the clear windscreen holders, an Android phone with Chrome **or** a PC plus a phone with
NFC Tools, envelopes.

## 1. Batch

1. „Aufkleber-Lager“ → „Neue Charge“ with the number of stickers you will make today (each gets a serial
   number `PS-000…`, nothing is linked to a customer yet).
2. Check the „Bestand“ card: the new stickers count as „Im Lager“.

## 2. Print

1. In the batch: **„A4-Bogen 80 × 80 mm, 4 pro Blatt (PDF)“** (or „A4-Bogen 80 × 50 mm“ for the landscape
   sticker). Ten stickers = three sheets (4 + 4 + 2).
2. Print **at 100 % / „Tatsächliche Größe“**, never „An Seite anpassen“. Print the first sheet on plain paper
   and measure the 50 mm line in the header: it must be exactly 50 mm. Only then print on the label paper.
3. Keep the „Blatt n von m“ and serial range in the header with the sheets until they are cut.

Print-partner route instead: „Druckdatei 80 × 80 mm (PDF)“ / „80 × 50 mm“ (one sticker per page, CMYK, 3 mm
bleed) and, for admins, „Produktionsliste (CSV)“ with the NDEF data (§62).

## 3. Cut

Each sticker sits in a cell with 3 mm of blue bleed around it; the cells touch, so every straight cut runs
through the whole sheet. The small black cut marks in the white margin show each trim line.

1. **Into four pieces:** cut through the middle of the blue strip between the stickers, once lengthwise and
   once across. No precision needed here, the blue is extra.
2. **Each piece, inner edges first:** the two edges that faced the blue strip. Their marks are still in the
   white margin; lay the mark exactly under the cutting edge of the trimmer.
3. **Then one outer edge** on its mark.
4. **The last edge by measuring:** its marks were cut off with the margin. Put the cut opposite edge on 80 mm
   (or 50 mm for the 80 × 50 sticker) on the trimmer's scale and cut.
5. **Check with a ruler:** 80 × 80 mm (or 80 × 50 mm) and the blue frame equally wide on every side.

Do not peel the backing: the sticker sits in the clear holder, so the glue stays covered. Before cutting the
whole stack, put the first sticker into a holder and check that it fits. A slightly crooked cut is fine, the
bleed keeps white edges away.

## 4. NFC tag

Stick one round NTAG215 tag on the **back** of each sticker, best behind the text half rather than the QR code, so the
tag does not show through the code (80 × 50: behind the right column, as the layout plans). Then it goes into its holder.

## 5. Write, check and lock the chip

„Aufkleber finden“ → scan the sticker's QR code (or type its serial) → its page.

- **Android + Chrome (Web NFC; needs a staff passkey on that phone):** „Chip beschreiben“ → hold the
  sticker → take it away → „Chip prüfen“ → hold again → tick the confirmation → „Chip endgültig sperren“.
- **PC + NFC Tools on a phone:** „Adresse und QR-Code anzeigen“ → write that URL with NFC Tools (Schreiben → Datensatz hinzufügen → URL) → „Mit NFC Tools
  beschrieben“ → read the chip with NFC Tools („Lesen“), paste „Vom Chip gelesene Adresse“ and „Seriennummer des Chips (UID)“ → „Chip prüfen“ → lock with
  NFC Tools („Tag sperren“) → „Mit NFC Tools gesperrt“.

Afterwards the sticker shows **„Bereit zum Verpacken“**. Only lock a chip after „Chip prüfen“ passed: a
locked chip can never be rewritten. A damaged sticker or a failed chip: „Aufkleber aussondern“ with a reason
(the code never works).

The sticker still scans as „nicht aktiv“: it becomes active only when it is packed into an order.

## 6. Switch orders to stock

Only while stickers are „Bereit zum Verpacken“: „Einstellungen“ → `fulfillment.mode` = `from_stock`, and set
„Warnung, wenn weniger Aufkleber bereit zum Verpacken sind als“ (e.g. 5) so the start page warns before the
stock runs out. When no ready sticker is left, set `fulfillment.mode` back to `on_demand`.

## 7. Pack and ship

1. „Bestellungen“ → the paid order → **„Aufkleber verpacken“**: scan the QR code of the sticker you put in
   the envelope (the serial alone is not accepted). Only a locked sticker is accepted; the order becomes
   „Verpackt“ and the sticker belongs to that vehicle.
2. Address from the order, envelope, post.
3. **„Als versendet markieren“** (with a tracking number if there is one). The customer gets the e-mail
   (stick it inside the windscreen, „Aufkleber testen“, the old code works at most 14 days more).

A returned parcel: „Als zurückgekommen markieren“ (the old code keeps working).

## 8. After the day

- „Bestand“: counts match what is on the table (ready + packed + discarded = printed).
- Lost or stolen sheets or stickers: „Charge verloren?“ (admin) makes the batch's stickers in stock inactive.
- Shred misprints and offcuts that carry a QR code.
