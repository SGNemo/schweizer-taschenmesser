# Payment notifications – threat model (2026-11-29)

Finance & saving package 5 adds a `NotificationListenerService` to the Android APK (`web/src-tauri/plugins/payment-notes`): payment notifications of the apps the user ticks become suggestions ("Bäckerei Beispiel · 12,90 € · heute") that book only on "Buchen". Rules: [rules/payment-notifications.md](../rules/payment-notifications.md). This is the widest read right Nemo asks for: Android grants it for **every notification of every app**, with the power to dismiss and answer them. The defence is that Nemo's code uses almost none of it, and that the list of apps it reads is empty until the maintainer supplies sample texts.

## New rights

| Where | Right | Bound by |
| --- | --- | --- |
| Android manifest (plugin) | exported service `paymentnotes.PaymentNoteListener`, guarded by `android.permission.BIND_NOTIFICATION_LISTENER_SERVICE` (only the system can bind it) | the user grants notification access on Android's own page (a sideloaded APK: first "Eingeschränkte Einstellungen zulassen"); `apkManifest.ts` allow-lists the service only with that guard; no `uses-permission` added |
| Android manifest (plugin) | `<queries>` per listed app (to show "installed") | exactly `PAYMENT_NOTE_PACKAGES` in `apkManifest.ts` (extra or missing → release check fails); **none yet** (no samples) |
| `capabilities/mobile.json` | `payment-notes:default` (status, set_apps, open_access_settings, take_pending, clear_app, switch_off) | Android/iOS only; not in `default.json` or `desktop.json`; the plugin is registered only on Android (`src/lib.rs`) |

## Threats

| # | Threat | Defence | Proof |
| --- | --- | --- | --- |
| 1 | Nemo reads chats, 2FA codes, mail previews of other apps | the listener's first statement drops every package that is not a ticked app with a parser; the list is empty by default and has no entry until samples exist; no other callback reads notifications (active, snoozed, removed, connect) | `ListenerTest.foreignPackageYieldsNothing`, `SourceTest.theAllowListIsTheListenersFirstStatement`, `noOtherCallbackReadsANotification` |
| 2 | A malicious app posts notifications **through** a shared package (Google Play services) to look like a wallet | shared system packages are never allowed, whatever the list says | `ListenerTest.aSharedSystemPackageIsNeverAllowed`, `apkManifest.test.ts` |
| 3 | A ticked app's notification carries foreign text (a PayPal request note, a chat inside a bank app) | exact per-app pattern (`matchEntire`) or nothing; only amount, merchant and day leave the parser; the text is not stored, logged or returned | `ParserTest.anAlteredTextIsNull`, `ListenerTest.anUnmatchedTextOfATickedAppYieldsNothing`, `SourceTest.theRawTextIsNeverStoredOrHandedOver` |
| 4 | The merchant name spoofs the UI (bidi override, zero-width, control characters, markup) | control and format characters removed, 60 characters; React renders it as text, never markup | `ParserTest.controlAndBidiCharactersAreRemoved`, `paymentNotes.test.ts` (markup stays text) |
| 5 | A crafted notification books money | a note only becomes a suggestion; booking needs "Buchen", undoable | `paymentNotes.test.ts` "rule 4" |
| 6 | Nemo dismisses, snoozes or answers notifications (hides a bank alert, sends a reply) | no `cancel`, `snooze`, action, `RemoteInput` or `PendingIntent` anywhere in the plugin | `SourceTest.readOnlyNeverCancelSnoozeOrAnAction` |
| 7 | Values leave the phone (sync, backup, AI, diagnostics, Local API, network) | queue in plugin-private preferences (app backup off); suggestions in `_meta` (never synced or served); no `aiSchema`, collection or search; no network code in the plugin | `paymentNotes.exclusion.test.ts`, `privacy.test.ts`, `SourceTest.noNetworkCode` |
| 8 | Logs (logcat, console) leak a merchant or amount | no `Log`/`println` in the plugin; the web side logs nothing | `SourceTest.noLogNoPrint`, `paymentNotes.test.ts` "no log" |
| 9 | Unbounded storage from a flood of notifications | native queue ≤ 50 and 14 days; web store ≤ 50 and 14 days | `QueueTest.atMostFiftyTheOldestGo`, `anEntryOf15DaysIsDropped`, `paymentNotes.test.ts` |
| 10 | The webview widens the list (XSS sets apps) | `setApps` keeps only installed apps of the plugin's own list; the list grants nothing without Android's access, which only the user's tap on the system page gives | `PaymentNotesPlugin.setApps`; hand test PN-2 |
| 11 | Switched off, but Android keeps the access | switch-off empties the list (the listener returns at once) and the queue, and asks Android to unbind; the row says the grant stays and offers the system page | `paymentNotes.view.test.tsx`; hand test PN-5 |

## Open

- No parser is built: Google Wallet and PayPal wait for the maintainer's sample texts and posting package names (CONCEPT-INTAKE §4.5). Each new parser is a review: its fixtures (invented texts), its package in `Parsers.kt`, the plugin's `<queries>` and `PAYMENT_NOTE_PACKAGES`.
- Not run on a real phone in this package (no Android SDK in the build environment): the listener, the grant flow and "Eingeschränkte Einstellungen" are hand tests PN-1…PN-6 in [MANUAL-TESTS](../MANUAL-TESTS.md).
