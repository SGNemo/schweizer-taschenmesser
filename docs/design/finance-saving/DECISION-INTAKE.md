# Finance – bookings without typing: decision paper

For the maintainer's decision at the stop of phase 2 ([README](README.md)); the record of what was shown. Binding now: [CONCEPT-INTAKE](CONCEPT-INTAKE.md) – it dropped the keyed id of imported bookings and discloses that a waiting suggestion also remembers its app. Five ways, each with what you get, effort, risk, running cost, what leaves the device and what you would have to do yourself. Sources were read on **2026-11-28**; "(unverified)" means the primary page could not be opened from the build sandbox or only a third party says it – re-check before a package relies on it. Legal points are listed as **to be clarified**; nothing here is legal advice.

**Recommendation:** build way 1 (file import that needs no typing) first and way 2 (payment notifications on Android, as suggestions) after it, behind a switch and merged by the maintainer. Do not build ways 3–5 now. Reasons in §6.

## 1. File import, made effortless

**What you get.** Export at the bank or at PayPal as today, then *drop, share or save* the file and Nemo prepares the rest: recognises the bank, sets aside what is already booked, guesses categories from your rules and shows one line "14 neue Buchungen · 3 kannte ich schon" with "Übernehmen" and "Ansehen". **One rule for all three ways in (share, drop, watched folder): nothing is written before you confirm**; afterwards "Rückgängig" takes the whole import back, the joins with own entries included. No account choice, no column dialog for a known bank.

| | |
| --- | --- |
| Today | 7 grips through Finanzen → "Weitere Aktionen" → "Importieren"; CSV, CAMT XML, OFX, QIF; presets Volksbank/GLS, DKB (2), ING, comdirect, N26 (2), Sparkasse CSV-CAMT and CSV-MT940; no PayPal preset; duplicates by date, amount, payee and purpose ([ANALYSIS §5](ANALYSIS.md)) |
| To build | PayPal CSV preset · drop a file on the finance page · Android: "Teilen" / "Öffnen mit" for files · installed PWA: share target for files · desktop: one watched folder, opt-in · the account remembered per bank layout · a stable bank reference where the file has one (OFX `FITID`, CAMT reference) so an overlapping export never books twice |
| Effort | S–M, four small parts |
| New rights | Android: one exported intent filter for files (any app can then hand Nemo a file). Installed PWA: a share target for files. Desktop folder: the `watch` feature of the file-system plugin, a capability for it and a stored scope for **one folder you pick, made for this** (never Downloads or the home folder – a watcher there would see every file that lands); before a file is read: its extension (`.csv`, `.xml`, `.ofx`, `.qif`) and a size limit; recognising the bank is the parse step itself, under the same limits as below |
| Running cost | none |
| Leaves the device | nothing |
| Risks | banks change a layout without notice (a preset is data, so a fix is small); a pending row that later posts with another text can pass the duplicate check; **a shared or dropped file is untrusted input** (any app can send one; CSV, CAMT XML, OFX and QIF are parsed) – so a file only ever opens the preview and nothing is written before you confirm, with a size limit and no external XML entities; the launch review notes the bank importers were not read in full ([LAUNCH-REVIEW](../../security/LAUNCH-REVIEW-2026-11.md)), the package must close that |
| You do | export by hand; PayPal prepares long reports for up to 5 working days |

Facts behind it:
- **PayPal** private accounts: Aktivitäten → Download; CSV, TAB, PDF, QIF, IIF; up to 12 months per request, 7 years back; a report can take up to 5 working days ([PayPal help145](https://www.paypal.com/de/cshelp/article/help145)). The exact column list for private accounts: unverified – the preset is built from the header row of a real export of the maintainer; every identifying field (names, e-mail addresses, transaction ids, addresses, amounts) is replaced by invented data before anything enters a repository, the notes repo included.
- **Sparkasse** private online banking offers "CSV-CAMT V2" and "CSV-MT940", history about 90 days (third party, unverified: [imagetotable.ai](https://imagetotable.ai/de/blog/extract-sparkasse-kontoauszug-excel)); the business side moves to camt V08 (Sparkasse Nürnberg, "FAQ EBICS camt Umstellung", PDF, no stable link; unverified). Expect the CSV-CAMT layout to change.
- **N26**: CSV by date range ([N26 support](https://support.n26.com/de-de/konto-und-personliche-informationen/kontoauszuge-und-kontobestatigungen/kontoauszug-herunterladen)). **DKB**: official help names PDF only; CSV attested by [dkb2homebank](https://github.com/hamvocke/dkb2homebank). **ING**, **comdirect**: no official page found (unverified).
- **Share target for files** in an installed PWA: Chrome on Android 76+ and desktop 89+, POST multipart; no Safari/iOS ([Chrome docs](https://developer.chrome.com/docs/capabilities/web-apis/web-share-target), [MDN](https://developer.mozilla.org/en-US/docs/Web/Manifest/Reference/share_target)).
- **Android**: intent filters `ACTION_SEND` / `ACTION_VIEW` with a MIME type ([Android docs](https://developer.android.com/training/sharing/receive)); which MIME type a bank app's CSV arrives with varies (unverified; test on the device).
- **Desktop folder**: `tauri-plugin-fs` has `watch` behind a Cargo feature, limited by `fs:` scopes ([Tauri file system](https://v2.tauri.app/plugin/file-system)).

## 2. Payment notifications on Android, as suggestions

**What you get.** You pay with the phone or card; the bank's or wallet's own notification ("12,90 € bei Bäckerei Beispiel") becomes a *suggestion* in Nemo: one tap books it, a swipe drops it. Nothing is booked by itself. The later file import recognises the same payment and does not double it.

| | |
| --- | --- |
| How | Android `NotificationListenerService`; you grant "Benachrichtigungszugriff" in the system settings ([Android reference](https://developer.android.com/reference/android/service/notification/NotificationListenerService)) |
| What the right can reach | **every notification of every app** on the phone – messages, mail previews, and before Android 15 also one-time codes and pushTAN texts; a listener may also dismiss notifications and trigger their buttons. Android offers no narrower right. What narrows it is only Nemo's own code: a list of the app packages you ticked, checked first; that code is the security boundary and must be reviewed line by line |
| What Nemo keeps | from a ticked app's notification only **amount, merchant and the day** – the booking itself; no app name, no text, no time of day. (The brief says "amount and merchant"; the day is one thing more, because a booking needs one. Without it the day would be the day you accept.) The merchant is cut to a short length; for a payment between people it is that person's name, kept like any payee you type. Everything else and every other app's notification is dropped in memory, never stored, never logged; Nemo never dismisses a notification and never triggers a button; a text without an amount is ignored |
| Suggestions | wait on the phone only (device-local, not synced, not in the backup, not in diagnostics, not searchable, closed to the assistant, the data API and the Local API) and expire after 14 days; they are cleared when the way is switched off or an app is unticked, and are stored no more openly than bookings are. Only a booking you accepted goes into your own sync (server or home-network pairing) like any other booking, values end-to-end encrypted |
| Effort | M–L: a small Kotlin plugin, one parser per app, matching against imports; Android APK only |
| Running cost | none |
| Leaves the device | nothing new; an accepted booking goes into your own sync like any other |
| Risks | (a) notification texts are no stable interface – a parser can break with an app update; (b) Wallet and bank may both notify one payment → matched by amount and day (the time is compared only in memory while both arrive close together, never stored); two notifications that arrive far apart with the same amount on the same day show as two suggestions, and the second says "vielleicht dieselbe Zahlung"; (c) Android 13+ blocks this access for a sideloaded APK until "Eingeschränkte Einstellungen zulassen" is tapped once in the app info ([Google help](https://support.google.com/android/answer/12623953)); (d) Android 15 hides "sensitive" notifications (one-time codes) from ordinary listeners – whether payment texts are ever caught is unverified ([Android Authority](https://www.androidauthority.com/android-15-sensitive-notifications-3416414)); (e) phone makers' battery savers can stop the listener; (f) **text someone else wrote can arrive through a ticked app** (the note of a PayPal request, a sender's name) – it can only ever become a suggestion you see, with amount and merchant shown as plain text, never a booking; (g) Play's fraud protection blocks sideloads that ask for this right in some countries (state of 2024, re-check; not seen for Germany; [TechCrunch 2024-02-07](https://techcrunch.com/2024/02/07/google-starts-blocking-users-from-sideloading-certain-apps-in-singapore/)); (h) Google's developer verification for sideloaded apps (regional from 2026-09-30, worldwide from 2027, with a limited account for hobby developers; [Android Developers Blog 2026-03](https://android-developers.googleblog.com/2026/03/android-developer-verification-rolling-out-to-all-developers.html), unverified) concerns every APK, with or without this way |
| You do | switch it on, allow the restricted setting and the access once, tick the apps, turn on push for card payments in the bank app (Sparkasse: "Kontowecker", [sparkasse.de](https://www.sparkasse.de/pk/produkte/konten-und-karten/banking/online-services/kontowecker.html)); send three notification texts per app with merchant, amount, card digits and every name replaced by invented ones (the originals never enter a repository), because the wording of Wallet, PayPal, Sparkasse, DKB, ING and N26 could not be verified from documents |

**Must come with it** (ways 1 and 2, in the packages' hand-offs): a hard rule for the notification listener as its own file under `docs/rules/` (as for the remote control) and a line in `RULES.md`; rows in [DATA-FLOWS](../../legal/DATA-FLOWS.md) ("nur lokal") for notification reading, the file share and the watched folder, with the in-app text; a threat-model section in `docs/security/`; the merged-manifest assertion (`web/scripts/lib/androidManifest.ts`) extended by the new service, `BIND_NOTIFICATION_LISTENER_SERVICE` and the file intent filters; the suggestion store pinned by `exclusion.test.ts` / `privacy.test.ts`; a security review of the bank importers; the id of an imported booking is a keyed hash of the bank reference, with a key every device of the user derives alike (from the sync data key), so two devices get the same id (record ids travel unencrypted in the sync), the reference itself stays an encrypted value.

A new Android right: the package carries "mergt Sven selbst". If Nemo ever goes to the Play Store, a prominent disclosure and declarations are due ([Play policy](https://support.google.com/googleplay/android-developer/answer/11150561)) – to be clarified then.

## 3. FinTS directly (bank ↔ device)

**What you get.** Nemo fetches booked transactions from the bank itself, no third party.

| | |
| --- | --- |
| Works with | ING ([ing.de](https://www.ing.de/hilfe/log-in/fints/), 90 days), DKB ([dkb.de](https://www.dkb.de/geschaeftskunden/elektronicbanking)), comdirect ([comdirect.de](https://www.comdirect.de/cms/sicherheit-software-banking-fints.html)), Sparkasse (generally yes; no current official page found, unverified). Not N26, not PayPal |
| Conditions | the software must be registered with Die Deutsche Kreditwirtschaft; free, by form ([python-fints quickstart](https://python-fints.readthedocs.io/en/stable/quickstart.html)); every app needs its own number ([python-fints 3→4](https://python-fints.readthedocs.io/en/stable/upgrading_3_4.html)) |
| TAN | strong authentication at least every 180 days ([EBA Q&A 2023_6820](https://www.eba.europa.eu/single-rule-book-qa/qna/view/publicId/2023_6820)); banks may ask more often – DKB asks at every retrieval since 2024-11-25 ([Lexware help](https://help.lexware.de/de-form/articles/548915-lexware-office-dkb-anbinden)) |
| Platforms | desktop and Android only; the PWA cannot (bank servers send no CORS headers; third party: [open_fints_js_client](https://github.com/jschyma/open_fints_js_client)) |
| Effort | L: protocol, TAN dialogs (pushTAN, chipTAN, photoTAN), bank quirks, a library choice (hbci4j is Java/LGPL; the Rust crate is young) |
| Running cost | none |
| Leaves the device | requests to your bank: a **new network destination per bank** |
| Stored | the PIN could be asked every time and never stored, or kept in `secrets` (a later decision); the user id and bank address are stored either way. This round stores no bank credentials (sentence 7 of the brief) |
| To be clarified | may an individual / an open-source project register, may the number sit in a public repository, terms of use ([fints.org](https://www.fints.org/de/hersteller/produktregistrierung), not reachable from the sandbox) |

## 4. An aggregator service (PSD2)

**What you get.** One connection for many banks; PayPal only with some providers (listed for Plaid and Salt Edge by [openbankingtracker.com](https://openbankingtracker.com/provider/paypal-europe-sa-rl-et-cie-sca), unverified).

| | |
| --- | --- |
| Providers | GoCardless Bank Account Data: no new accounts since July 2025 (via [Actual Budget docs](https://actualbudget.org/docs/advanced/bank-sync/gocardless/), unverified) · Enable Banking: free "restricted mode" for one's own accounts, each user registers an own application and key ([enablebanking.com/docs/faq](https://enablebanking.com/docs/faq)) · Tink, Plaid EU, Salt Edge: sales contracts · finAPI: from about 60 €/month (third party, [europeanpurpose.com](https://europeanpurpose.com/tool/finapi), unverified) |
| Effort | M |
| Running cost | 0 € (own key at Enable Banking) up to a contract |
| Leaves the device | account list, balances and transactions pass through the provider; a **new network destination** and a third party that sees every booking |
| Stored | the provider key and tokens (in `secrets`); consent renewed every 180 days |
| You do | open a provider account, create the key, renew the consent |
| To be clarified | whether app or user needs a registration under § 34 ZAG ([gesetze-im-internet.de](https://www.gesetze-im-internet.de/zag_2018/__34.html)); whether Enable Banking's terms cover an open-source app with a key per user |

## 5. PayPal by interface

The Transaction Search API needs live credentials of a **Business or Premier** account ([developer.paypal.com](https://developer.paypal.com/api/rest/production/), unverified); a private account would have to be upgraded and can mostly not go back ([PayPal help339](https://www.paypal.com/ke/cshelp/article/how-do-i-upgrade-or-downgrade-my-paypal-account-help339)). Windows of 31 days, up to 3 hours until a payment appears ([Transaction Search](https://developer.paypal.com/docs/integration/direct/transaction-search/), unverified). A new network destination and a client secret on the device. **The export (way 1) gives the same data without any of it**; PayPal payments also post a notification (way 2).

## 6. Side by side

| Way | You get | Effort | Cost | New network destination | Credentials stored | Where |
| --- | --- | --- | --- | --- | --- | --- |
| 1 File import | everything booked, a few taps per export | S–M | 0 | no | no | everywhere |
| 2 Notifications | card and PayPal payments the moment they happen, as suggestions | M–L | 0 | no | no | Android APK |
| 3 FinTS | booked entries by themselves | L | 0 | yes, the bank | user id; PIN asked each time or stored | desktop, Android |
| 4 Aggregator | the same, more banks | M | 0 to contract | yes, a third party | yes, key | everywhere |
| 5 PayPal API | PayPal by itself | M | 0 | yes | yes, secret | business accounts only |

Why 1 and 2: together they cover both needs – *the moment of paying* (2) and *the complete, correct record* (1) – without one new network destination and without one stored credential, so sentence 7 holds untouched. Ways 3–5 each break one of the two and add a duty that only the maintainer can take on (registration, contract, account upgrade). FinTS is the only one worth a second look later: no third party, no cost; it needs the registration answer first.

If way 2 is not wanted: way 1 alone still removes the typing for everything that reaches the bank statement; cash stays one grip on the overview card.
