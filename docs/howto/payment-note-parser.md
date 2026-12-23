# Payment notifications: add an app (a parser)

Rules: [rules/payment-notifications.md](../rules/payment-notifications.md). Index: [HOW-TO](../HOW-TO.md). Plugin: `web/src-tauri/plugins/payment-notes/`. Status: **no app is on the list yet** – Google Wallet and PayPal wait for the maintainer's sample texts (draft PR on `feat/finance-payment-parsers`).

## Before anything: the samples

- Three notifications per app from the maintainer: title and text exactly as the app shows them (spaces, symbols, line breaks), with merchant, amount, card digits and names **replaced by invented ones**. The originals never enter a repository; best two payments and one other notification of the app (refund, advert) as the "nothing" case.
- The **posting package** of the notification (Android: App-Info, or `adb shell dumpsys notification --noredact | grep pkg=`). A shared system package (`com.google.android.gms`, see `Parsers.SHARED_SYSTEM`) is never listed: that app stays off the list.
- Without samples an app is not added – never write a pattern from memory or a web page.

## Steps (one small PR, merged by the maintainer: it changes the APK manifest)

1. `parsers/Parsers.kt`: one `PatternParser(app = "<id>", pkg = "<package>", title = Regex(…), text = Regex(…), currency = "EUR")` in `ALL`; named groups `amount` and `merchant`; `matchEntire`, so the whole text must fit. Own `<App>Parser.kt` only when the shape does not fit `PatternParser`.
2. Kotlin test `src/test/.../<App>ParserTest.kt`: the three samples → values; each altered (other word, missing card digits, other currency, refund) → `null`. Run `gradle test` in `android/rules-test`.
3. `android/src/main/AndroidManifest.xml`: `<queries><package android:name="<package>"/></queries>` (also in the comment: no element names).
4. `web/scripts/lib/apkManifest.ts` `PAYMENT_NOTE_PACKAGES`: the same package (`apkManifest.test.ts` pins manifest, list and `Parsers.kt` equal).
5. `web/src/modules/finance/notes/appNames.ts`: the product name for the id.
6. Docs: threat model "Open" in `docs/security/PAYMENT-NOTES-2026-11.md`, the app in the DATA-FLOWS row if named, `.changes/` note ("… now from Google Wallet"), PACKAGES "As built".
7. PR text: first line "Neues Android-Paket in `<queries>` – mergt Sven selbst"; hand tests PN-1…PN-6 in MANUAL-TESTS on a real phone (first time the listener really reads).
