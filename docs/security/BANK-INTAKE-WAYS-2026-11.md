# Bank files: the ways in – threat model (2026-11-29)

Finance & saving package 4b adds three entry points for a bank file to the import line of package 4a ([BANK-IMPORT-REVIEW-2026-11](BANK-IMPORT-REVIEW-2026-11.md), which covers what happens once the bytes are read): Android "Teilen" / "Öffnen mit" (`plugins/share-intent`), the installed PWA's share target (`web/src/pwa/shareTarget.ts` in the service worker), and one watched folder on the PC (`crates/bank-folder`, `src-tauri/src/bank_folder.rs`). Rule for all three: checks (extension, ≤ 5 MB) before a byte is read, nothing written before "Übernehmen", no network, nothing logged.

## New rights

| Where | Right | Bound by |
| --- | --- | --- |
| Android `MainActivity` | two exported intent filters: `SEND` and `VIEW` (scheme `content`) for `text/csv`, `text/comma-separated-values`, `application/xml`, `text/xml`, `application/x-ofx`, `application/octet-stream` | no new permission or component; `apkManifest.ts` allow-lists exactly these filters (any other type or scheme fails the release check) |
| Desktop capability `desktop-commands` | `allow-bank-folder-{choose,forget,list,read}` | Android gets none; no command takes a path (`tests/commands.rs`) |
| PWA manifest | `share_target` POST multipart with `files` | the service worker refuses cross-site POSTs |

## Threats

| # | Threat | Defence | Proof |
| --- | --- | --- | --- |
| 1 | Another app sends `file:///data/data/<nemo>/…` (or any path) to make Nemo read its own private files into a line | only `content://` URIs; Nemo's own authorities (stable and `.dev`) refused | `IntakeRulesTest` `fileUrisAreDropped`, `ownAuthorityIsDropped` |
| 2 | A huge or endless stream (memory, storage) | provider size > 5 MB → not copied; the copy counts bytes and stops at 5 MB; at most 5 files wait | `IntakeRulesTest` `sizeHeaderOverFiveMbIsRefusedBeforeCopying`, `copyStopsAtTheLimit` |
| 3 | A non-bank file (PDF, APK) labelled `application/octet-stream` | extension `.csv/.xml/.ofx/.qif` required for every type; else only the sentence | `IntakeRulesTest` `onlyFittingExtensionsAlsoForOctetStream` |
| 4 | The webview asks the plugin to read or delete another file | `readFile`/`releaseFile` accept only a file directly inside `filesDir/intake/` (canonical path) | `IntakeRulesTest` `releaseOnlyInsideTheIntakeFolder` |
| 5 | A copy left behind (app killed) | the intake folder is emptied at every start | hand test FW-A3 |
| 6 | **A web page forges a POST to the share target** (a cross-site form submit to `/share` with a crafted file) to plant an import line | `Sec-Fetch-Site: cross-site` or `same-site` → `403`, nothing kept; and still nothing is written before the user's "Übernehmen" on a line marked „geteilt“ | `shareTarget.test.ts` |
| 7 | A token guessed or replayed to read a shared file | 128-bit random token, one-shot (second GET → 404), 10 min, only in the worker's memory; a cross-origin page cannot reach the worker | `shareTarget.test.ts` |
| 8 | **A symlinked or junctioned folder pointing at home** (or Downloads) so the watch reads personal files | the chosen path is canonicalised first, then refused when it is or holds home/Downloads/Desktop/Documents, is a drive root, is or is inside or holds the app's own folders, or has > 200 entries; the stored folder is checked again before every list and read (a link swapped in later is not followed) | `bank-folder` tests `a_link_to_home_is_refused`, `home_downloads_desktop_documents_are_refused`, `drive_roots_are_refused`, `the_apps_own_folders_are_refused_also_inside`, `more_than_200_entries_is_refused` |
| 9 | A file name with `..`, a separator, an alternate data stream (`a.csv:x`) or a link inside the folder | `read_child` takes a plain name only, a regular file directly inside (no link), ≤ 5 MB; links are not listed | `read_child_reads_only_a_plain_name_directly_inside`, `read_child_refuses_a_link`, `list_new_skips_links` |
| 10 | The watch writes, moves or deletes in the user's folder | the crate has no write/rename/remove; the command file writes only its own config | source tests in `bank-folder` and `tests/commands.rs` |
| 11 | The webview names a folder (XSS → read anywhere) | Rust opens the dialog and keeps the folder in its own file in the app data folder; no command takes a path | `tests/commands.rs` `bank_folder_commands_take_no_path` |
| 12 | Network | no network code in the plugin, the crate or the worker route | source tests (`IntakeRulesTest.noNetworkCode`, `the_source_never_writes_moves_deletes_or_connects`) |
| 13 | Sync / backup leak of what was seen | `finance.folderSeen` (name, size, modified time) in `_meta`: device-local, never synced or backed up; the folder path in Rust's file `bank-folder.json` in the app data folder (portable: `data/` next to the exe, no trace on the host) | design (`_meta` is never synced) |
| 14 | "Alle Daten löschen" leaves the folder choice, so the next start reads what lies there | wipe step `bank-folder` removes the file | `device_wipe.rs` |

## Known limits

A user who picks a folder that a shared tool also writes into (a synced cloud folder) gets lines for whatever lands there – still only after "Übernehmen". The PWA's held file dies with the service worker (a stopped worker loses it; sharing again is the way). On Windows the junction test needs developer mode to create the link; the canonicalisation it relies on is `std::fs::canonicalize` (resolves junctions and directory links), hand test FW-D1.
