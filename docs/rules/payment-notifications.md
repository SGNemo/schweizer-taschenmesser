# Hard rule – payment notifications (Android)

Unabridged text of the rule (finance & saving package 5, [CONCEPT-INTAKE](../design/finance-saving/CONCEPT-INTAKE.md) §4.3); short line in root [CLAUDE.md](../../CLAUDE.md), index in [RULES.md](../RULES.md). Code: `web/src-tauri/plugins/payment-notes` (Kotlin listener, allow-list, parsers, queue), `web/src/modules/finance/notes/`. Threat model: [security/PAYMENT-NOTES-2026-11.md](../security/PAYMENT-NOTES-2026-11.md).

1. **Allow-list first.** The listener's first statement compares the notification's package with the ticked list; anything else returns at once. No other code path reads a notification: `getActiveNotifications`, `getSnoozedNotifications`, `onNotificationRemoved` and `onListenerConnected` are absent or behind the same guard. A shared system package (e.g. Google Play services) is never on the list; an app is on the list only with three sample texts from the maintainer (invented values) and its posting package name.
2. **Three values out.** A per-app parser turns title and text into amount (cents), merchant (cut to 60 characters, control and Unicode format characters – bidi – removed) and the day; while the suggestion waits it also keeps, device-local, which app it came from (never on the booking). A text that does not match the parser's pattern exactly yields nothing – never a guess. The raw text never leaves the function, is never stored, never logged, never sent to the web layer.
3. **Read-only.** The listener never dismisses or snoozes a notification and never triggers an action or reply.
4. **Never a booking.** A notification can only create a suggestion; text someone else wrote (a PayPal request's note) can at most appear as a merchant name the user sees before deciding.
5. **Suggestions stay on the phone.** Amount, merchant, day and the source app; device-local (`_meta`), at most 50, each gone after 14 days (the native queue drops older entries too and is emptied on switch-off); not synced, not in the backup, not in diagnostics, not searchable, no `aiSchema`, no data API, no Local API; masked by "Werte ausblenden". Only an accepted booking is ordinary data.
6. **No network.** The plugin has no network code; nothing about notifications leaves the device.
7. **Off by default, Android only,** every widening by the user's own tap on the system page; the setting is device-local and never synced.
8. **The same payment once.** Two suggestions with the same amount on the same day from different apps within ten minutes (compared in memory) become one; later ones stay separate and say "vielleicht dieselbe Zahlung". A suggestion that an imported or typed booking already covers (CONCEPT-INTAKE §2, case 5) disappears.

## Proof

| # | Where |
| --- | --- |
| 1 | `plugins/payment-notes/android/src/test/…/ListenerTest.kt` (foreign package, unticked, nothing ticked, shared system package), `SourceTest.kt` (first statement, no other callback) |
| 2 | `ParserTest.kt` (exact pattern or nothing, 60 characters, `\u0007`, `‮`, `⁦` removed), `QueueTest.kt` (stored form = the values + app), `SourceTest.kt` (no log, the queue holds no text) |
| 3 | `SourceTest.kt` (no `cancel`, `snooze`, `actions`, `RemoteInput`, `PendingIntent`) |
| 4 | `web/src/modules/finance/__tests__/paymentNotes.test.ts` (drained notes → no booking until "Buchen") |
| 5 | `paymentNotes.exclusion.test.ts` (backup, diagnostics, search, `aiSchema`, data API), `core/ai/privacy.test.ts` (prompt, provider), `QueueTest.kt` / `paymentNotes.test.ts` (50, 14 days); "not synced" and "no Local API": `_meta` is never synced nor served |
| 6 | `SourceTest.kt` `noNetworkCode` (Kotlin and the plugin's Rust) |
| 7 | `paymentNotes.view.test.tsx` (no row without the service, off by default, nothing set before Android grants it); allow-list in the plugin's private preferences |
| 8 | `QueueTest.kt` (10:00 + 10:04 → one; 10:30 → two, the second `maybeSame`), `paymentNotes.test.ts` (covered → gone) |
| manifest | `web/scripts/lib/apkManifest.ts`: the service only with `BIND_NOTIFICATION_LISTENER_SERVICE`, the `<queries>` packages exactly `PAYMENT_NOTE_PACKAGES`, no new permission |
