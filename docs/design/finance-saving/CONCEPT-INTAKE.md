# Finance – reading in without typing: concept of the two chosen ways

Chosen on 2026-11-28 ([DECISION-INTAKE](DECISION-INTAKE.md)): **the file import made effortless** (packages 4a, 4b) and **payment notifications on Android as suggestions** (package 5). No bank connection. Words: [COPY](COPY.md). The number and the card: [CONCEPT](CONCEPT.md).

## 1. One way through, however the file arrives

```
file arrives → checks before reading → read and recognise → match → the import line → "Übernehmen" → written → "Rückgängig"
```

| Step | Rule |
| --- | --- |
| Arrives by | (a) "Datei einlesen" / the existing import page · (b) dropped on the finance page (desktop) · (c) Android "Teilen" or "Öffnen mit" · (d) the installed PWA's share target · (e) the watched folder (desktop, opt-in) |
| Before reading | extension `.csv`, `.xml`, `.ofx`, `.qif`; size ≤ 5 MB; at most 2 000 rows (as today). Anything else: "Diese Datei kenne ich nicht als Bank-Export." and nothing more |
| Read | today's readers (`core/io/bank.ts`, presets, OFX, CAMT, QIF); XML without external entities or DTD loading; no network; Windows-1252 fallback as today |
| Recognise | preset by header signature → generic names → remembered assignment; unknown layout: the existing column dialog, reached from "Ansehen" |
| Account | remembered per layout signature – for OFX, CAMT and QIF per the file's own account id, hashed – (device-local `_meta`, as the column assignments); first time: the line asks "Auf welches Konto?" with the accounts as buttons |
| The line | "Sparkasse-Export erkannt · 14 neue Buchungen · 3 kannte ich schon · 2 mit eigenen Einträgen zusammengeführt" + "Übernehmen" + "Ansehen" (the existing preview with every row, the joins marked, rule suggestions as today). It stands on top of the Buchungen tab and as one item in "Jetzt wichtig" until answered or dismissed |
| **Nothing is written before "Übernehmen"** | for every way in, the watched folder included. A waiting file is held in memory (ways b–d) or stays in its folder (way e); closing the app drops a held file, the line says so: "Noch nicht übernommen." |
| After | "14 Buchungen übernommen. · Rückgängig" – undo removes the new bookings and takes every join back; available until the next import and at least for the session |
| Several files | one line per file, oldest first; the same file twice (same content hash) is named: "Diese Datei ist schon eingelesen." |

## 2. Matching – never twice

Order per imported row; the first that fits wins.

| # | Case | Rule | Result |
| --- | --- | --- | --- |
| 1 | already imported, bank reference known | same `bankRef` (OFX `FITID`, CAMT `AcctSvcrRef` / end-to-end reference) on the same account | skipped ("kannte ich schon") |
| 2 | already imported, old rows | today's key: date, amount, payee, first 40 letters of the purpose (+`#n`) | skipped |
| 3 | waiting main income | kind income, payee word of the repeating income contained in the bank's text, date within five days of the due date; the amount may differ | joined: the occurrence is settled with the bank's amount and date. The preview asks "Ist das das Gehalt vom 1. Dez.?" when the amount differs by more than 10 % |
| 4 | typed by hand or accepted from a suggestion | same amount, same account, date within three days, and – where the own booking has a payee – that word contained in the bank's text; several candidates: nearest date, then the one without a `bankRef` | joined: the own booking keeps its id, category and note, takes the bank's date, payee text and `bankRef` |
| 5 | subscription charge | CONCEPT §1.2 predicate | booked with `sourceRef subscription:<id>` (as the bank rule does today) |
| 6 | open invoice | amount equals the rest, and the payee or the invoice's reference in the bank's text, date within three days of the booking | booked; the preview offers "Als bezahlt markieren" (ticked by default; uses the existing paid event without a second booking) |
| 7 | none | | a new booking; category by rule → last category → keyword |

- The stored key: `bankRef` is an internal field of the booking (a value, so end-to-end encrypted). **The id of an imported booking with a bank reference is a keyed hash** (HMAC-SHA-256 over account id + reference; the key is a random value created with the first import and kept as a synced, end-to-end-encrypted finance setting, so every device of the user has the same one), so no reference appears in an id and two devices importing the same file converge. Nothing depends on that: case 1 compares the reference itself.
- This supersedes "dedupe key unchanged" of 2026-10-31; the package adds the bullet to `docs/decisions/modules-money.md`.
- Every join is listed in "Ansehen" as "mit Eintrag vom 12. Nov. zusammengeführt" and can be unticked there.

## 3. What gets built for the file import

| Part | Package | Notes |
| --- | --- | --- |
| The import line, the pipeline of §1, matching of §2, `bankRef`, drop on the finance page, "Datei einlesen" | 4a | no new right |
| PayPal CSV preset | 4a | from the header row of a real export the maintainer sends with every identifying field replaced; PayPal's own balance moves ("Bankgutschrift auf PayPal-Konto") are transfers and skipped; a foreign-currency row is skipped and named in the line |
| Android: intent filters `ACTION_SEND` and `ACTION_VIEW` for `text/csv`, `text/comma-separated-values`, `application/xml`, `text/xml`, `application/x-ofx`, `application/octet-stream` (the last only with a fitting extension), in the existing share plugin | 4b | **a new exported entry point – merged by the maintainer.** The plugin copies the file into the app's private folder (size limit first), hands over a path, deletes it after the line is answered |
| Installed PWA: `share_target` with `files` (POST, multipart) handled by the service worker, same limits | 4b | Chrome on Android and desktop; elsewhere the entry simply does not exist |
| Desktop: one watched folder | 4b | **a new capability – merged by the maintainer.** Off by default; "Ordner wählen" through the system dialog; files already lying in the folder are not read by themselves; refused for the home folder, Downloads, Desktop, Documents and any folder with more than 200 entries ("Bitte einen eigenen Ordner nur für Bank-Exporte wählen."); the scope is that one folder, read-only; only new files with a fitting extension are looked at; Nemo never moves or deletes a file there; the watch runs only while the app runs |

## 4. Payment notifications (Android), package 5

### 4.1 What the user gets

A card payment or a PayPal payment posts a notification by the wallet or bank app. Nemo turns it into a **suggestion**: "Bäckerei Beispiel · 12,90 € · heute" with "Buchen" and "Verwerfen". Suggestions stand on top of the Buchungen tab and as one line on the card "Geld" ("2 Vorschläge aus Zahlungen"). Nothing is booked by itself. "Buchen" books like the card's capture (category guessed from the merchant); the next file import joins it (§2, case 4).

### 4.2 Switching it on

Einstellungen → Finanzen → "Zahlungen aus Benachrichtigungen" (Android APK only; the row does not exist elsewhere). One explaining sheet before anything is asked:

1. what Android grants with this right – every notification of every app – and what Nemo keeps – amount, merchant and the day of the apps ticked below, nothing else;
2. the apps to tick: only installed apps from Nemo's list (first: Google Wallet, PayPal; a bank app joins the list once its notification texts are known, [§4.5](#45-open-before-the-build));
3. "Zugriff erlauben" opens the system page. On a sideloaded APK Android blocks it first; the sheet then shows the three steps for "Eingeschränkte Einstellungen zulassen";
4. back in Nemo: "Eingeschaltet. Vorschläge erscheinen bei den Buchungen." – or, if the access was not granted, nothing changes and nothing nags.

Switching off, or unticking an app, clears that app's waiting suggestions; with no app left the listener stops reading at once and unbinds. Android does not let an app give the access back by itself: the row then says so and offers "Android-Einstellungen öffnen".

### 4.3 Rules (become `docs/rules/payment-notifications.md` and a line in `RULES.md` with the package)

1. **Allow-list first.** The listener's first statement compares the notification's package with the ticked list; anything else returns at once. No other code path reads a notification.
2. **Three values out.** A per-app parser turns title and text into amount (cents), merchant (cut to 60 characters, control characters removed) and the day. A text that does not match the parser's pattern exactly yields nothing – never a guess. The raw text never leaves the function, is never stored, never logged, never sent to the web layer.
3. **Read-only.** The listener never dismisses or snoozes a notification and never triggers an action or reply.
4. **Never a booking.** A notification can only create a suggestion; text someone else wrote (a PayPal request's note) can at most appear as a merchant name the user sees before deciding.
5. **Suggestions stay on the phone.** Device-local (`_meta`), at most 50, each gone after 14 days; not synced, not in the backup, not in diagnostics, not searchable, no `aiSchema`, no data API, no Local API; masked by "Werte ausblenden". Only an accepted booking is ordinary data.
6. **No network.** The plugin has no network code; nothing about notifications leaves the device.
7. **Off by default, Android only,** every widening by the user's own tap on the system page; the setting is device-local and never synced.
8. **The same payment once.** Two suggestions with the same amount on the same day from different apps within ten minutes (compared in memory) become one; later ones stay separate and say "vielleicht dieselbe Zahlung". A suggestion that an imported or typed booking already covers (§2, case 4) disappears.
9. **Proof in the package:** a unit test per rule 1–4 on the Kotlin side with invented notification texts; the merged-manifest assertion lists the service and `BIND_NOTIFICATION_LISTENER_SERVICE`; `exclusion.test.ts` and `privacy.test.ts` cover the suggestion store; the security review gets a section.

### 4.4 Build shape

A Tauri plugin `payment-notes` beside `share-intent` (Kotlin: the listener service, the allow-list in the plugin's private preferences, the parsers, a small private queue the web layer drains with `takePending()`); the platform seam `getPlatform().paymentNotes` (hotspot: say so in the draft PR's first line); finance holds the suggestion list and its UI. Parsers are data plus one function per app, each with fixtures of invented texts.

### 4.5 Open before the build

The wording of the notifications of Google Wallet, PayPal and the bank apps could not be verified from documents. Package 5 starts with three sample texts per app from the maintainer, **with merchant, amount, card digits and names replaced by invented ones**; the originals never enter a repository. Without samples for an app, that app is not on the list.

## 5. What every intake package adds to the docs

Rows in [DATA-FLOWS](../../legal/DATA-FLOWS.md) ("nur lokal") with the in-app text for: file share and watched folder (4b), notification reading (5) · the rule file of §4.3 (5) · a threat-model section in `docs/security/` (4b, 5) · a review of the bank importers (4a; the launch review left them unread in full) · `docs/user/` notes in English and German (4a, 5) · the hand tests in MANUAL-TESTS (4b, 5: a real phone and a real PC).
