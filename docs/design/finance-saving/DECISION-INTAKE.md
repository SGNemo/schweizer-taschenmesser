# Finance – bookings without typing: decision paper

For the maintainer's decision at the stop of phase 2 ([README](README.md)). Five ways, each with what you get, effort, risk, running cost, what leaves the device and what you would have to do yourself. Sources were read on **2026-11-28**; "(unverified)" means the primary page could not be opened from the build sandbox or only a third party says it – re-check before a package relies on it. Legal points are listed as **to be clarified**; nothing here is legal advice.

**Recommendation:** build way 1 (file import that needs no typing) first and way 2 (payment notifications on Android, as suggestions) after it, behind a switch and merged by the maintainer. Do not build ways 3–5 now. Reasons in §6.

## 1. File import, made effortless

**What you get.** Export at the bank or at PayPal as today, then *drop, share or save* the file and Nemo does the rest: recognises the bank, skips what is already booked, guesses categories from your rules, shows one line "14 neue Buchungen · 3 kannte ich schon" with "Ansehen" and "Rückgängig". No account choice, no column dialog for a known bank.

| | |
| --- | --- |
| Today | 6–7 steps through Einstellungen → Finanzen → Importieren; CSV, CAMT XML, OFX, QIF; presets Volksbank/GLS, DKB (2), ING, comdirect, N26 (2), Sparkasse CSV-CAMT and CSV-MT940; no PayPal preset; duplicates by date, amount, payee and purpose ([ANALYSIS §4](ANALYSIS.md)) |
| To build | PayPal CSV preset · drop a file on the finance page · Android: "Teilen" / "Öffnen mit" for files · installed PWA: share target for files · desktop: one watched folder, opt-in · the account remembered per bank layout · a stable bank reference where the file has one (OFX `FITID`, CAMT reference) so an overlapping export never books twice |
| Effort | S–M, four small parts; no new permission on desktop or PWA, one new intent filter on Android |
| Running cost | none |
| Leaves the device | nothing |
| Risks | banks change a layout without notice (a preset is data, so a fix is small); a pending row that later posts with another text can pass the duplicate check – the import therefore stays a preview with undo, never silent |
| You do | export by hand; PayPal prepares long reports for up to 5 working days |

Facts behind it:
- **PayPal** private accounts: Aktivitäten → Download; CSV, TAB, PDF, QIF, IIF; up to 12 months per request, 7 years back; a report can take up to 5 working days ([PayPal help145](https://www.paypal.com/de/cshelp/article/help145)). The exact column list for private accounts: unverified – the preset is built from a real export of the maintainer with the values replaced.
- **Sparkasse** private online banking offers "CSV-CAMT V2" and "CSV-MT940", history about 90 days (third party, unverified: [imagetotable.ai](https://imagetotable.ai/de/blog/extract-sparkasse-kontoauszug-excel)); the business side moves to camt V08 (Sparkasse Nürnberg, "FAQ EBICS camt Umstellung", PDF; unverified). Expect the CSV-CAMT layout to change.
- **N26**: CSV by date range ([N26 support](https://support.n26.com/de-de/konto-und-personliche-informationen/kontoauszuge-und-kontobestatigungen/kontoauszug-herunterladen)). **DKB**: official help names PDF only; CSV attested by [dkb2homebank](https://github.com/hamvocke/dkb2homebank). **ING**, **comdirect**: no official page found (unverified).
- **Share target for files** in an installed PWA: Chrome on Android 76+ and desktop 89+, POST multipart; no Safari/iOS ([Chrome docs](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target), [MDN](https://developer.mozilla.org/en-US/docs/Web/Manifest/Reference/share_target)).
- **Android**: intent filters `ACTION_SEND` / `ACTION_VIEW` with a MIME type ([Android docs](https://developer.android.com/training/sharing/receive)); which MIME type a bank app's CSV arrives with varies (unverified; test on the device).
- **Desktop folder**: `tauri-plugin-fs` has `watch` behind a Cargo feature, limited by `fs:` scopes ([Tauri file system](https://v2.tauri.app/plugin/file-system)).

## 2. Payment notifications on Android, as suggestions

**What you get.** You pay with the phone or card; the bank's or wallet's own notification ("12,90 € bei Bäckerei Beispiel") becomes a *suggestion* in Nemo: one tap books it, a swipe drops it. Nothing is booked by itself. The later file import recognises the same payment and does not double it.

| | |
| --- | --- |
| How | Android `NotificationListenerService`; you grant "Benachrichtigungszugriff" in the system settings ([Android reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService)) |
| What is read | only notifications of the apps you tick (e.g. Google Wallet, PayPal, your bank app); from each only **amount, merchant, time and the app**; everything else and every other app's notification is dropped in memory, never stored, never logged; a text without an amount is ignored |
| Effort | M–L: a small Kotlin plugin, one parser per app, matching against imports; Android APK only |
| Running cost | none |
| Leaves the device | nothing (suggestions sync like bookings, end-to-end encrypted, once accepted) |
| Risks | (a) notification texts are no stable interface – a parser can break with an app update; (b) Wallet and bank may both notify one payment → matched by amount and time, shown once; (c) Android 13+ blocks this access for a sideloaded APK until "Eingeschränkte Einstellungen zulassen" is tapped once in the app info ([Google help](https://support.google.com/android/answer/12623953)); (d) Android 15 hides "sensitive" notifications (one-time codes) from ordinary listeners – whether payment texts are ever caught is unverified ([Android Authority](https://www.androidauthority.com/android-15-sensitive-notifications-3416414)); (e) phone makers' battery savers can stop the listener; (f) a notification listener is a strong right: the security review must see it, and Play's fraud protection blocks such sideloads in some countries (not seen for Germany; [TechCrunch 2024-02-07](https://techcrunch.com/2024/02/07/google-starts-blocking-users-from-sideloading-certain-apps-in-singapore/)) |
| You do | switch it on, allow the restricted setting and the access once, tick the apps, turn on push for card payments in the bank app (Sparkasse: "Kontowecker", [sparkasse.de](https://www.sparkasse.de/pk/produkte/konten-und-karten/banking/online-services/kontowecker.html)); send three real notification texts per app with the values replaced, because the wording of Wallet, PayPal, Sparkasse, DKB, ING and N26 could not be verified from documents |

A new Android right: the package carries "mergt Sven selbst". If Nemo ever goes to the Play Store, a prominent disclosure and declarations are due ([Play policy](https://support.google.com/googleplay/android-developer/answer/11150561)) – to be clarified then.

## 3. FinTS directly (bank ↔ device)

**What you get.** Nemo fetches booked transactions from the bank itself, no third party.

| | |
| --- | --- |
| Works with | ING ([ing.de](https://www.ing.de/hilfe/log-in/fints/), 90 days), DKB ([dkb.de](https://www.dkb.de/geschaeftskunden/elektronicbanking)), comdirect ([comdirect.de](https://www.comdirect.de/cms/sicherheit-software-banking-fints.html)), Sparkasse (generally yes; no current official page found, unverified). Not N26, not PayPal |
| Conditions | the software must be registered with Die Deutsche Kreditwirtschaft; free, by form ([python-fints quickstart](https://python-fints.readthedocs.io/en/stable/quickstart.html)); every app needs its own number ([python-fints 3→4](https://python-fints.readthedocs.io/en/stable/upgrading_3_4.html)) |
| TAN | strong authentication at least every 180 days ([EBA Q&A 2023_6820](https://www.eba.europa.eu/single-rule-book-qa/qna/view/publicId/2023_6820)); banks may ask more often – DKB asks at every retrieval since 2024-11-25 ([Lexware help](https://help.lexware.de/de-form/articles/548915-lexware-office-dkb-anbinden)) |
| Platforms | desktop and Android only; the PWA cannot (no CORS on bank servers) |
| Effort | L: protocol, TAN dialogs (pushTAN, chipTAN, photoTAN), bank quirks, a library choice (hbci4j is Java/LGPL; the Rust crate is young) |
| Running cost | none |
| Leaves the device | requests to your bank: a **new network destination per bank** |
| Stored | banking PIN and user id – this round stores no bank credentials (sentence 7 of the brief) |
| To be clarified | may an individual / an open-source project register, may the number sit in a public repository, terms of use ([fints.org](https://www.fints.org/de/hersteller/produktregistrierung), not reachable from the sandbox) |

## 4. An aggregator service (PSD2)

**What you get.** One connection for many banks, possibly PayPal.

| | |
| --- | --- |
| Providers | GoCardless Bank Account Data: no new accounts since July 2025 (via [Actual Budget docs](https://actualbudget.org/docs/advanced/bank-sync/gocardless/), unverified) · Enable Banking: free "restricted mode" for one's own accounts, each user registers an own application and key ([enablebanking.com/docs/faq](https://enablebanking.com/docs/faq)) · Tink, Plaid EU, Salt Edge: sales contracts · finAPI: from about 60 €/month (unverified) |
| Effort | M |
| Running cost | 0 € (own key at Enable Banking) up to a contract |
| Leaves the device | account list, balances and transactions pass through the provider; a **new network destination** and a third party that sees every booking |
| Stored | the provider key and tokens (in `secrets`); consent renewed every 180 days |
| You do | open a provider account, create the key, renew the consent |
| To be clarified | whether app or user needs a registration under § 34 ZAG ([gesetze-im-internet.de](https://www.gesetze-im-internet.de/zag_2018/__34.html)); whether Enable Banking's terms cover an open-source app with a key per user |

## 5. PayPal by interface

The Transaction Search API needs live credentials of a **Business or Premier** account ([developer.paypal.com](https://developer.paypal.com/api/rest/production/), unverified); a private account would have to be upgraded and can mostly not go back ([PayPal help339](https://www.paypal.com/ke/cshelp/article/how-do-i-upgrade-or-downgrade-my-paypal-account-help339)). Windows of 31 days, up to 3 hours delay. A new network destination and a client secret on the device. **The export (way 1) gives the same data without any of it**; PayPal payments also post a notification (way 2).

## 6. Side by side

| Way | You get | Effort | Cost | New network destination | Credentials stored | Where |
| --- | --- | --- | --- | --- | --- | --- |
| 1 File import | everything booked, a few taps per export | S–M | 0 | no | no | everywhere |
| 2 Notifications | card and PayPal payments the moment they happen, as suggestions | M–L | 0 | no | no | Android APK |
| 3 FinTS | booked entries by themselves | L | 0 | yes, the bank | yes, PIN | desktop, Android |
| 4 Aggregator | the same, more banks | M | 0 to contract | yes, a third party | yes, key | everywhere |
| 5 PayPal API | PayPal by itself | M | 0 | yes | yes, secret | business accounts only |

Why 1 and 2: together they cover both needs – *the moment of paying* (2) and *the complete, correct record* (1) – without one new network destination and without one stored credential, so sentence 7 holds untouched. Ways 3–5 each break one of the two and add a duty that only the maintainer can take on (registration, contract, account upgrade). FinTS is the only one worth a second look later: no third party, no cost; it needs the registration answer first.

If way 2 is not wanted: way 1 alone still removes the typing for everything that reaches the bank statement; cash stays one grip on the overview card.
