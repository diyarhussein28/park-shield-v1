# App redesign 2027 — copy changes for the owner and the lawyer

Generated on 2026-12-20 from `apps/mobile/src/lib/i18n.ts` at `3ccc4c1` (before the redesign) and `8eee88d` (after it).
`packages/i18n` (website texts shared with the app) did not change. None of these keys is a legal text the lawyer
approved, except where marked in the lawyer list below. The owner confirms the German wording before the production build.

## For the lawyer

- **Paywall (§ 312j page):** the order buttons, price lines, immediate-start consent, sticker notice, B2 line and renewal
  sentence are unchanged. New above them: headline „Schützen Sie Ihr Auto.“ and four benefits (`paywallBenefit1`–`4`);
  the 7-row feature list is no longer shown on the paywall (it stays on the plan screen).
- **Cancel screen (§ 312k):** unchanged (texts, buttons, order). Proposal from the design, *not built*: a card „Ihr Schutz
  läuft bis {Datum}. Danach wird nichts mehr abgebucht.“ (only for an ordinary cancellation at the next possible date)
  and an „Abo behalten“ button above „Jetzt kündigen“. Built only with the lawyer's written OK.
- **„Code sperren“ sheet:** the four approved facts are unchanged; new fifth line `revokeFactFree` „Sperren ist kostenlos und
  gilt sofort.“ (true in every case). Older gap: during an NFC change-over, locking also blocks the code of the new
  sticker still in the post; no fact says so yet.
- **Chat:** `chatPrivacy` „ParkShield zeigt dem Finder weder Ihre Nummer noch Ihren Namen oder Ihr Kennzeichen.“
- **Welcome slide 3:** „… kein Tracking ohne Ihre Einwilligung“ (kept as approved with the ad-measurement change).

## For the owner (wording)

- „Mitteilungen an, mit eigenem ParkShield-Ton.“ (notifications screen); „Server in Deutschland. Keine Werbung in der App.“
  above „Werbemessung (Google)“ (privacy screen); the NFC hint „bis sich die Seite öffnet“ (on iPhone a banner has to be
  tapped first); the welcome screen title without „!“.

## Changed keys (31)

| Key | Before (DE) | After (DE) | After (EN) |
| --- | --- | --- | --- |
| `measureChange` | Ändern | Wahl ändern | Change choice |
| `alertsSetupTitle` | So erreichen wir Sie | Ohne Mitteilungen verpassen Sie Warnungen. | Without notifications you will miss alerts. |
| `alertsSetupPushText` | Warnungen kommen als Mitteilung auf Ihr Handy – sofort und mit Ton. Erlauben Sie Mitteilungen, damit Sie keine Warnung verpassen. | Wir melden uns nur, wenn es um Ihr Auto geht – nie mit Werbung. Mit eigenem, gut hörbarem Ton. | We only get in touch when it is about your car – never with advertising. With our own, clearly audible sound. |
| `alertsSetupSmsTitle` | SMS als Absicherung (freiwillig) | Zusätzlich per SMS? | Also by SMS? |
| `brbButtonHint` | Zeigt allen, die Ihren QR-Code scannen, eine kurze Nachricht. | Zeigt allen, die Ihren Aufkleber scannen, eine kurze Nachricht. | Shows a short message to anyone who scans your decal. |
| `brbSheetIntro` | Wer Ihren QR-Code scannt, sieht diese Nachricht zuerst. | Wer Ihren Aufkleber scannt, sieht zuerst diese Nachricht – und kann „Ich warte“ tippen. | Anyone who scans your decal sees this message first – and can tap “I’m waiting”. |
| `brbMessage` | Nachricht | Ihre Nachricht | Your message |
| `brbHint` | Diese Nachricht sieht jeder, der den QR-Code scannt. Keine persönlichen Daten angeben. | Diese Nachricht sieht jeder, der Ihren Aufkleber scannt. Keine persönlichen Daten angeben. | Anyone who scans your decal sees this message. Don’t include personal data. |
| `brbDuration` | Dauer | Wie lange? | How long? |
| `brbActivate` | Aktivieren | Status setzen | Set status |
| `chatClose` | Erledigt / Chat schließen | Chat beenden | End chat |
| `notificationsOn` | Mitteilungen sind eingeschaltet. | Mitteilungen an, mit eigenem ParkShield-Ton. | Notifications on, with our own ParkShield sound. |
| `helpContact` | Kontakt aufnehmen | Schreiben Sie uns | Write to us |
| `ob1Title` | Ihr Auto ist erreichbar – ohne Ihre Nummer | Ihr Auto ist erreichbar. Ihre Nummer bleibt privat. | Your car is reachable. Your number stays private. |
| `ob1Text` | ParkShield ist ein QR-Aufkleber für Ihr Auto. Sieht jemand ein Problem, scannt er ihn und sagt Ihnen Bescheid – ohne App und ohne Konto. | Jemand sieht ein Problem, scannt den Aufkleber – und Sie wissen es sofort. | Someone sees a problem, scans the decal – and you know at once. |
| `ob2Title` | So funktionieren Warnungen | Jemand scannt. Sie wissen es sofort. | Someone scans. You know at once. |
| `ob2Text` | Sie bekommen sofort eine Mitteilung in der App und antworten mit einem Tipp. Reagieren Sie nicht, erinnern wir Sie nach 10 Minuten – und wenn Sie möchten, kommt nach 30 Minuten eine SMS. | Kamera drauf oder Handy anhalten – ganz ohne App. Sie antworten mit einem Tipp. | Point the camera or hold the phone near – no app needed. You reply with one tap. |
| `ob3Title` | Ihre Daten bleiben privat | Niemand sieht Ihre Nummer. | Nobody sees your number. |
| `ob3Text` | Niemand sieht Ihre Telefonnummer, Ihren Namen oder Ihr Kennzeichen. Server in Deutschland, keine Werbung, kein Tracking ohne Ihre Einwilligung. | Server in Deutschland, keine Werbung, kein Tracking ohne Ihre Einwilligung. | Servers in Germany, no ads, no tracking without your consent. |
| `obStart` | Registrieren | Mein Auto schützen | Protect my car |
| `homeNoPlanTitle` | Schützen Sie Ihr Auto | Ihr Auto ist noch nicht erreichbar. | Your car is not reachable yet. |
| `homeNoPlanText` | Ein Aufkleber, ein Jahr, ein Preis. In wenigen Minuten ist Ihr Auto erreichbar. | Ohne Tarif bleibt Ihr Aufkleber stumm – niemand kann Sie über ihn erreichen. | Without a plan your decal stays silent – nobody can reach you through it. |
| `alertsHistory` | Verlauf (90 Tage) | Zustellungen und Meldungen (90 Tage) | Deliveries and reports (90 days) |
| `groupPlan` | Abo | Tarif | Plan |
| `groupHelp` | Hilfe und Daten | Hilfe | Help |
| `planRow` | Abo und Rechnungen | Abo & Rechnungen | Plan & invoices |
| `paywallTitle` | Ihr Schutz für ein Jahr | Schützen Sie Ihr Auto. | Protect your car. |
| `paySuccessTitle` | Willkommen bei ParkShield! | Willkommen bei ParkShield | Welcome to ParkShield |
| `paySuccessText` | Ihr Abo läuft. Schön, dass Sie dabei sind. | Ihr Schutz ist aktiv. Noch drei kurze Schritte, bis der Aufkleber am Auto klebt. | Your protection is active. Three short steps until the sticker is on your car. |
| `paySuccessLifetimeText` | Ihr Schutz gilt dauerhaft – einmal bezahlt, kein Abo. Schön, dass Sie dabei sind. | Ihr Schutz gilt dauerhaft – einmal bezahlt, kein Abo. Noch drei kurze Schritte, bis der Aufkleber am Auto klebt. | You are protected for good – paid once, no subscription. Three short steps until the sticker is on your car. |
| `newCodeFreeInfo` | Nach „Sperren“ ist ein neuer Code einmal pro Vertragsjahr kostenlos. | Nach „Code sperren“ ist ein neuer Code einmal pro Vertragsjahr kostenlos. | After “Block the code” a new code is free once per contract year. |

## New keys (133)

| Key | DE | EN |
| --- | --- | --- |
| `signInHeadline` | Willkommen zurück | Welcome back |
| `signInHeadlineHl` | zurück | back |
| `measureTitleHl` | Werbung | advertising |
| `alertsSetupTitleHl` | verpassen | miss |
| `alertsSetupAllow` | Mitteilungen erlauben | Allow notifications |
| `notifPreview1Title` | Neue Warnung zu Ihrem Fahrzeug | New alert for your vehicle |
| `notifPreview1Body` | Tippen Sie, um zu antworten. | Tap to reply. |
| `notifPreview1Time` | jetzt | now |
| `notifPreview2Title` | Erinnerung: Warnung noch offen | Reminder: alert still open |
| `notifPreview2Time` | vor 10 Min | 10 min ago |
| `alertsSetupSmsTitleHl` | SMS | SMS |
| `alertsSetupOptional` | Freiwillig | Optional |
| `alertsSetupSmsLead` | Reagieren Sie 30 Minuten nicht, schicken wir eine einzige SMS. Nie in Ihren Ruhezeiten. | If you do not respond for 30 minutes, we send a single SMS. Never during your quiet hours. |
| `photoOpen` | Foto {n} vergrößern | Enlarge photo {n} |
| `chatSub` | Anonymer Chat mit dem Finder | Anonymous chat with the finder |
| `chatLive` | Live | Live |
| `chatSysReply` | Sie haben geantwortet: {reply} | You replied: {reply} |
| `chatPrivacy` | ParkShield zeigt dem Finder weder Ihre Nummer noch Ihren Namen oder Ihr Kennzeichen. | ParkShield never shows the finder your number, your name or your licence plate. |
| `helpFaqTitle` | Häufige Fragen | Frequently asked questions |
| `helpFaqNfc` | Wie funktioniert NFC? | How does NFC work? |
| `helpFaqPlace` | Wohin klebe ich den Aufkleber? | Where do I put the sticker? |
| `helpFaqFinder` | Was sieht der Finder von mir? | What does the finder see of me? |
| `helpFaqDelivery` | Wo bleibt mein Aufkleber? | Where is my sticker? |
| `helpMoreTitle` | Noch Fragen? | Any more questions? |
| `helpMoreText` | Wir antworten persönlich. | We answer in person. |
| `codeTitleHl` | Code | code |
| `ob1Eyebrow` | Der QR-Aufkleber fürs Auto | The QR decal for your car |
| `ob1Hl` | erreichbar. | reachable. |
| `ob2Eyebrow` | QR-Code oder NFC | QR code or NFC |
| `ob2Hl` | Sie wissen es sofort. | You know at once. |
| `ob3Eyebrow` | Privat von Anfang an | Private from the start |
| `ob3Hl` | Ihre Nummer. | your number. |
| `obHaveAccountWelcome` | Ich habe schon ein Konto | I already have an account |
| `introTagline` | Ihr Auto ist erreichbar. | Your car is reachable. |
| `introTaglineHl` | erreichbar. | reachable. |
| `stepCount` | {step} von {total} | {step} of {total} |
| `signUpEmailTitleHl` | E-Mail-Adresse | e-mail address |
| `lockOfferHeadline` | App mit {method} schützen? | Protect the app with {method}? |
| `lockOfferBody` | Ihre Warnungen und Ihr Aufkleber bleiben privat – auch wenn jemand anderes Ihr Handy in der Hand hat. | Your alerts and your sticker stay private – even when someone else is holding your phone. |
| `lockOfferFine` | Warnungen aus einer Mitteilung öffnen sich trotzdem sofort. | Alerts opened from a notification still open at once. |
| `startQuietTitle` | Alles ruhig | All quiet |
| `startQuietSub` | Keine offenen Warnungen | No open alerts |
| `startStickerActive` | QR + NFC-Aufkleber aktiv | QR + NFC sticker active |
| `startQrActive` | QR-Aufkleber aktiv | QR sticker active |
| `startTileTest` | Aufkleber testen | Test decal |
| `homeNoPlanHighlight` | nicht erreichbar. | not reachable yet. |
| `homeNoPlanChip` | Nicht geschützt | Not protected |
| `homeNoPlanPriceSub` | inkl. Aufkleber mit Versand | decal with shipping included |
| `alertsFilterOpen` | Offen · {count} | Open · {count} |
| `alertsFilterAll` | Alle | All |
| `alertsLoadOlder` | Ältere laden | Load older |
| `alertsToday` | Heute | Today |
| `alertsEarlier` | Früher | Earlier |
| `alertsNoneOpen` | Keine offenen Warnungen. | No open alerts. |
| `groupData` | Ihre Daten | Your data |
| `accountRenewsOn` | Aktiv · verlängert sich am {date} | Active · renews on {date} |
| `accountActiveUntil` | Aktiv bis {date} | Active until {date} |
| `profileRowText` | Name, Lieferadresse, E-Mail | Name, delivery address, e-mail |
| `dataRowText` | Werbemessung, Export, Konto löschen | Ad measurement, export, delete account |
| `dataRowTextNoMeasure` | Export, Konto löschen | Export, delete account |
| `helpRow` | Hilfe & Kontakt | Help & contact |
| `helpRowText` | Antwort meist innerhalb von 48 Stunden | Reply usually within 48 hours |
| `planTermYear` | Jährlich | Yearly |
| `planTermMonth` | Monatlich | Monthly |
| `planTermLifetime` | Lifetime | Lifetime |
| `paywallTitleHighlight` | Ihr Auto. | your car. |
| `paywallBenefit1` | Sofort Bescheid per Push – Erinnerung nach 10 Minuten | Instant push alert – a reminder after 10 minutes |
| `paywallBenefit2` | Antworten mit einem Tipp, live mit dem Finder | Reply with one tap, live with the finder |
| `paywallBenefit3` | Scannen oder Handy anhalten (NFC) – Aufkleber gratis per Post | Scan or hold your phone to it (NFC) – decal free by post |
| `paywallBenefit4` | Server in Deutschland, keine Werbung | Servers in Germany, no ads |
| `paySuccessTitleHl` | ParkShield | ParkShield |
| `successStep1` | Auto anlegen | Add your car |
| `successStep1Text` | Name und Foto – 30 Sekunden | Name and photo – 30 seconds |
| `successStep2` | Aufkleber bestellen | Order the sticker |
| `successStep2Text` | Der erste ist kostenlos | The first one is free |
| `successStep3` | Aufkleber testen | Test the sticker |
| `successStep3Text` | Kleben, scannen, fertig | Stick it, scan it, done |
| `notifReachableTitle` | Sie sind erreichbar | You can be reached |
| `notifHowTitle` | So erreichen wir Sie | How we reach you |
| `notifPushRowText` | Sofort bei jeder Warnung | At once for every alert |
| `notifReminderRow` | Erinnerung | Reminder |
| `notifReminderText` | Nach 10 Minuten ohne Antwort | After 10 minutes without a reply |
| `notifAlwaysOn` | Immer an | Always on |
| `notifSmsRow` | SMS nach 30 Minuten | SMS after 30 minutes |
| `dataIntro` | Server in Deutschland. Keine Werbung in der App. | Servers in Germany. No advertising in the app. |
| `dataIntroMeasure` | Gemessen wird nur mit Ihrem Ja. | We only measure with your yes. |
| `dataExportText` | Alles, was wir über Sie speichern | Everything we store about you |
| `carPhotoLocal` | Bleibt nur auf Ihrem Handy | Stays on your phone only |
| `close` | Schließen | Close |
| `carSetupStep` | Auto einrichten, Schritt {step} von {total} | Car set-up, step {step} of {total} |
| `newCarTitle` | Ihr Auto | Your car |
| `newCarTitleHl` | Auto | car |
| `newCarText` | Ein Foto macht die App persönlich. Es bleibt nur auf Ihrem Handy. | A photo makes the app yours. It stays on your phone only. |
| `newCarPhoto` | Foto ändern | Change photo |
| `setupStickerTitle` | Ihr Aufkleber – kostenlos | Your sticker – free |
| `setupStickerTitleHl` | kostenlos | free |
| `setupChipQrNfc` | QR + NFC | QR + NFC |
| `setupChipInside` | Innen an die Scheibe | Inside the windscreen |
| `setupSkipOrder` | Ohne Bestellung weiter | Continue without ordering |
| `orderDoneTitleHl` | eingegangen | received |
| `orderTo` | An: {address} | To: {address} |
| `orderSelfPrintHint` | Bis dahin geschützt: Drucken Sie den QR-Code einfach selbst aus. | Protected until then: simply print the QR code yourself. |
| `orderPrintPdf` | PDF jetzt drucken | Print the PDF now |
| `stickerTestTitle` | Kleben und testen | Stick it on and test it |
| `stickerTestTitleHl` | testen | test it |
| `stickerTestStep1` | Innen an die Windschutzscheibe, unten auf der Beifahrerseite. | Inside the windscreen, low on the passenger side. |
| `stickerTestStep2` | Testen Sie beide Wege: QR-Code scannen und Handy an „NFC“ halten. | Test both ways: scan the QR code and hold your phone to “NFC”. |
| `stickerTestStep2Qr` | Scannen Sie den QR-Code mit der Kamera Ihres Handys und senden Sie die Testwarnung. | Scan the QR code with your phone’s camera and send the test alert. |
| `stickerTestQr` | QR testen | Test QR |
| `stickerTestNfc` | NFC testen | Test NFC |
| `stickerTestWaiting` | Wir warten auf Ihren Test | Waiting for your test |
| `stickerTestQrHint` | Öffnen Sie die Kamera und scannen Sie den QR-Code auf dem Aufkleber. Senden Sie auf der Seite, die sich öffnet, die Testwarnung. | Open the camera and scan the QR code on the sticker. On the page that opens, send the test alert. |
| `stickerTestNfcHint` | Halten Sie Ihr Handy an den Aufkleber, bis sich die Seite öffnet. Senden Sie dort die Testwarnung. | Hold your phone to the sticker until the page opens. Send the test alert there. |
| `stickerTestUntil` | Das Testfenster ist offen bis {time} Uhr. | The test window is open until {time}. |
| `stickerTestExpired` | Das Testfenster ist abgelaufen. Starten Sie den Test bitte noch einmal. | The test window has closed. Please start the test again. |
| `stickerTestDoneTitle` | Test erfolgreich | Test passed |
| `stickerTestDoneText` | Ihr Aufkleber funktioniert. Ihr Auto ist erreichbar. | Your sticker works. Your car can be reached. |
| `stickerTestLater` | Später testen | Test later |
| `vehicleQrActive` | QR aktiv | QR active |
| `vehicleNfcActive` | NFC aktiv | NFC active |
| `vehicleQrUntested` | QR noch nicht getestet | QR not tested yet |
| `vehicleNfcUntested` | NFC noch nicht getestet | NFC not tested yet |
| `vehicleCardUntested` | Aufkleber noch nicht getestet | Sticker not tested yet |
| `vehicleTestRowDemo` | Seite des Finders öffnen | Open the finder’s page |
| `revokeRow` | Code sperren | Block the code |
| `revokeSheetTitle` | Code sperren? | Block the code? |
| `revokeFactFree` | Sperren ist kostenlos und gilt sofort. | Blocking is free and takes effect at once. |
| `revokeNow` | Jetzt sperren | Block now |
| `printOrderTitle` | Drucken & bestellen | Print & order |
| `printRecommended` | Empfohlen | Recommended |
| `printPdf` | PDF teilen oder sichern | Share or save the PDF |
| `demoNotHere` | In der Demo nicht möglich | Not possible in the demo |
| `demoVehicleTip` | Tippen Sie auf {button} – dann sehen Sie, was der Finder sieht. | Tap {button} – then you see what the finder sees. |

## Removed keys (35)

`alertsSetupStep`, `ob4Title`, `ob4Text`, `obStepsTitle`, `obStep1`, `obStep2`, `obStep3`, `obStep4`, `obStepsText`, `qrSuccessNext`, `lockOfferTitle`, `lockOfferText`, `homeProtectedTitle`, `homeAlmostTitle`, `homeAllQuiet`, `homeNoCarTitle`, `homeNoCarText`, `alertsNow`, `groupSecurity`, `paywallIntro`, `qrSuccessTitle`, `qrSuccessText`, `qrSuccessCta`, `qrSuccessCtaFree`, `decalShare`, `notifIntro`, `revokeTitle`, `revokeIntro`, `revokeButton`, `revokeConfirmTitle`, `orderAddress`, `homeDecalTitle`, `homeViewTest`, `stickerCardTitle`, `stickerNfc`
