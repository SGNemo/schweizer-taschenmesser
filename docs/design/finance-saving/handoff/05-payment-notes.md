New right – merged by the maintainer

# Handoff 5 – Payment notifications (Android) as suggestions

**Scope:** a notification listener for the apps the user ticks turns a card or PayPal payment into a suggestion "‹merchant› · ‹amount› · ‹day›" with "Buchen" / "Verwerfen"; nothing books itself. Concept [CONCEPT-INTAKE §4 (all – §4.3 are hard rules), §5](../CONCEPT-INTAKE.md); words COPY §8, §10; A11Y §8; mockups `p2-intake` (a), `p3-notes-states`. Needs 4b ([04b](04b-ways-in.md); not parallel: shared `Cargo.toml`/lock, `src/lib.rs`, `apkManifest.ts`, `core/platform/types.ts`) and 4a's matching. **Before the build:** three sample texts per app from the maintainer with invented values **and the posting package name** (§4.5); an app without samples is not on the list, and a shared system package (e.g. Google Play services) is never put on the allow-list – that app then stays off the list (test: `Parsers.kt` has no entry for `com.google.android.gms`). Draft PR first line: "Neues Android-Recht – mergt Sven selbst" + hotspot `core/platform/types.ts`.

## Manifest and capability diff (written out in the PR)

| Where | Diff |
| --- | --- |
| `web/src-tauri/plugins/payment-notes/android/src/main/AndroidManifest.xml` **new** | **+** `<service android:name="io.github.sgnemo.taschenmesser.paymentnotes.PaymentNoteListener" android:exported="true" android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">` with `<intent-filter><action android:name="android.service.notification.NotificationListenerService"/></intent-filter>`; **+** `<queries>` with one `<package android:name="…"/>` per listed app (Google Wallet, PayPal – only apps with samples) |
| `web/scripts/lib/apkManifest.ts` `APK_ALLOW_LIST.exported` | **+** `io.github.sgnemo.taschenmesser.paymentnotes.PaymentNoteListener (android.permission.BIND_NOTIFICATION_LISTENER_SERVICE)`; `permissions` unchanged; the check also lists the `<queries>` packages exactly |
| `web/src-tauri/Cargo.toml`, `src/lib.rs` (mobile only), `capabilities/mobile.json` | **+** plugin `tauri-plugin-payment-notes`, `payment-notes:default` (commands below); nothing in `desktop.json`/`default.json` |
| `core/platform/types.ts` (hotspot) | **+** `paymentNotes?: PaymentNotesService` (below) |

```ts
export interface PaymentNote { /** source app, kept only while the suggestion waits, never on the booking */ app: string; amountMinor: number; merchant: string; /** 'YYYY-MM-DD' */ day: string; maybeSame?: boolean }
export interface PaymentNotesService {
  supported: boolean;                                   // true only in the Android APK
  status(): Promise<{ granted: boolean; apps: { id: string; installed: boolean; ticked: boolean }[] }>;
  setApps(ids: string[]): Promise<void>;                // the allow-list (plugin-private preferences); non-empty → requestRebind()
  openAccessSettings(): Promise<void>;                  // the system page
  takePending(): Promise<PaymentNote[]>;                // drains the private queue
  clearApp(id: string): Promise<void>;                  // drops its queued notes
  switchOff(): Promise<void>;                           // empty list (the listener then returns at once) + requestUnbind()
}
```

## Files to touch

| File | Change |
| --- | --- |
| `web/src-tauri/plugins/payment-notes/` **new** (pattern `plugins/share-intent`) | Rust shell (`commands.rs`, `mobile.rs`, `desktop.rs` = unsupported, `permissions/`); Kotlin `PaymentNotesPlugin.kt`, `PaymentNoteListener.kt`, `AllowList.kt`, `Queue.kt` (≤ 50, plugin-private, drops entries older than 14 days, emptied on switch-off), `parsers/Parsers.kt` (table of `{ app, package, parse(title, text): Parsed? }`), `parsers/<App>Parser.kt` + fixtures of invented texts |
| `core/platform/tauri/paymentNotes.ts` **new**, `core/platform/tauri/index.ts` | the seam; `web.ts` leaves `paymentNotes` undefined |
| `modules/finance/notes/suggestions.ts` **new** | `_meta` `finance.paymentSuggestions`: drain `takePending()` on start and on resume, keep ≤ 50, drop older than 14 days, drop those covered (4a case-5 predicate from `intake/match.ts`) |
| `modules/finance/notes/SuggestionGroup.tsx` **new** | group "Vorschläge" (`GroupedList` head + count, `ItemRow` wrap, icon receipt, "Buchen" **secondary** sm (footnote COPY §8 `finance.notes.from` with `{apps}` joined from `finance.notes.apps`: „Google Wallet und PayPal“) · "Verwerfen" ghost sm – the tab keeps one primary; both accessible names carry the merchant, A11Y open finding 8) + footnote |
| `modules/finance/notes/NotesSetup.tsx` **new** | the explaining sheet (CONCEPT-INTAKE §4.2 steps 1–4, incl. the "Eingeschränkte Einstellungen" steps) |
| `modules/finance/components/Tabs.tsx` | the group on top of Buchungen (above 4a's lines) |
| `modules/finance/widgets/FreeWidget.tsx` | one line "‹n› Vorschläge aus Zahlungen" → `/finance?tab=transactions` |
| finance settings page | row "Zahlungen aus Benachrichtigungen" only when `getPlatform().paymentNotes?.supported` |
| `docs/rules/payment-notifications.md` **new** | §4.3 rules – in this PR. The one line in `docs/RULES.md` and root `CLAUDE.md` (hotspot) is a **separate small PR** by the same chat, merged by the maintainer |
| docs | [DATA-FLOWS](../../../legal/DATA-FLOWS.md) row, `docs/security/` threat-model section, `docs/user/` (en + de), [MANUAL-TESTS](../../../MANUAL-TESTS.md) |

## Behaviour

| State | What shows (COPY §8) |
| --- | --- |
| not Android APK | the settings row does not exist |
| off (default) | settings row; the allow-list is empty, so the listener returns at once |
| explaining sheet | steps 1–3; only installed apps of the list as checkboxes; "Zugriff erlauben" → `openAccessSettings()` |
| back, granted | "Eingeschaltet. …" |
| back, not granted | nothing changes, no nag |
| suggestions waiting | group on Buchungen; line on the card |
| "Buchen" | books like the card's capture (01: account rule, category from the merchant, payee = merchant, date = day); toast with "Rückgängig", its amount masked with hidden values; the booking does not keep the source app |
| "Verwerfen" | removed; undo toast |
| `maybeSame` | meta adds "vielleicht dieselbe Zahlung" |
| covered by an import or own booking | gone |
| hidden values | amounts in rows and the card line masked |
| switched off / app unticked | `clearApp`, that app's suggestions removed; none left → `switchOff()`; Nemo cannot revoke the grant, so the row then shows COPY §8's sentence + "Android-Einstellungen öffnen" (`openAccessSettings()`) while Android still reports access |

## Rules (CONCEPT-INTAKE §4.3) – checklist with proof

| # | Rule | Proof |
| --- | --- | --- |
| 1 | Allow-list first: the listener's first statement compares the package with the ticked list; else return | Kotlin test `ListenerTest.foreignPackageYieldsNothing` (invented `com.example.chat` notification → queue empty); source test: `onNotificationPosted`'s first statement is the allow-list check, and `getActiveNotifications`, `getSnoozedNotifications`, `onNotificationRemoved`, `onListenerConnected` are absent or behind the same guard |
| 2 | Three values out; exact pattern or nothing; merchant ≤ 60 chars, control and Unicode format characters (bidi) removed; raw text never leaves the function, never stored or logged | `ParserTest` per app: 3 fixtures → values; altered text → `null`; 80-char merchant → 60; `\u0007` and a fixture with `\u202E` / `\u2066` removed; source test: no `Log.`/`println` in listener and parsers; queue entries hold only the three values + app id; `QueueTest`: an entry of 15 days is dropped, switch-off empties the queue |
| 3 | Read-only: never `cancelNotification`, `snoozeNotification`, an action or reply | source test over the plugin's Kotlin: none of `cancel`, `snooze`, `actions`, `RemoteInput`, `PendingIntent.send` |
| 4 | Never a booking: only a suggestion | web test: `takePending()` with notes → no `finance_transaction` row until "Buchen" |
| 5 | Stays on the phone: `_meta`, ≤ 50, 14 days; not synced, not in backup, not in diagnostics, not searchable, no `aiSchema`, no data API, no Local API; masked | `modules/finance/__tests__/paymentNotes.exclusion.test.ts` (backup export, `buildDiagnostics`, search, `core/dataapi/scope`, aiSchema keys); `web/src/core/ai/privacy.test.ts` extended: a stored suggestion's merchant never appears in a prompt; limit/age test. "Not synced" and "no Local API" need no own test: `_meta` is never synced nor served (said in the PR) |
| 6 | No network: the plugin has no network code | source test: no `java.net`, `okhttp`, `HttpURLConnection`, `reqwest` |
| 7 | Off by default, Android only, every widening by the user's tap on the system page; setting device-local | default test; switched off → a posted notification of a former app yields nothing and `requestUnbind()` was called; `supported` false on web/desktop; the allow-list lives in plugin preferences, never in synced settings |
| 8 | The same payment once: same amount, same day, other app, within 10 minutes (in memory) → one; later → separate with `maybeSame`; covered by a booking → gone | Kotlin `QueueTest` (Wallet + PayPal 12,90 at 10:00 and 10:04 → one; 10:30 → two, second `maybeSame`); web test with 4a's predicate |
| 9 | Proof in the package | this table; merged manifest lists the service, `BIND_NOTIFICATION_LISTENER_SERVICE` and the `<queries>` packages, nothing else new (`apkManifest.test.ts`); security review section |

## Layout

Group as `p2-intake` (a): `ListSurface`, row min 2.75 rem, title 500, meta "‹amount› · ‹day›" `--text-sm` muted, actions right (phone: under the text, indented); footnote `--text-sm` muted, `--space-2` above. Card line `--text-sm` with a link. Sheet: `Dialog` default, steps as an ordered list.

## Interactions

"Buchen" moves focus to the next row's "Buchen" (or the group head when none is left); "Verwerfen" same; every action undoable; nothing time-based.

## Data

No schema change, no collection; `_meta` `finance.paymentSuggestions`; plugin-private allow-list and queue.

## Edge cases

Phone restarts → the queue survives in plugin storage, drained on next start · the app uninstalled → unticked on next status · a PayPal request's note as merchant → shown as text only, never interpreted · foreign currency in a notification → no suggestion (main currency only) · two phones → each its own suggestions. **Known limit:** two phones both tap "Buchen" before they sync → two own bookings; the next import joins one (case 5), the other stays – no convergence is claimed.

## Tests

The checklist, plus `suggestions.test.ts` (drain, cap, age, cover), Acceptance wording: Kotlin tests for rules 1–3, a web test for rule 4. Also: render test with hidden values (rows, card line, the "… gebucht" toast), `setApps(['wallet'])` calls `requestRebind`, e2e with a fake `paymentNotes` (suggestion → "Buchen" → booking, card line count). Green: all 4a tests, `web/scripts/lib/apkManifest.test.ts`, the vault's `exclusion.test.ts` (unchanged), the extended `privacy.test.ts`, the new `paymentNotes.exclusion.test.ts`.

## Not in this package

Bank apps without sample texts · SMS · automatic booking · iOS, desktop, PWA.

## Not specified – ask the designer chat

none
