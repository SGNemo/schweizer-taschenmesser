New right – merged by the maintainer

# Handoff 4b – Ways in: Android share, PWA share target, watched folder

**Scope:** three more ways a bank file reaches the one line of package 4a – "Teilen"/"Öffnen mit" on Android, the installed PWA's share target, one watched folder on the PC – each ending at "Übernehmen", nothing written before. Concept [CONCEPT-INTAKE §1, §3, §5](../CONCEPT-INTAKE.md); words COPY §7; rules `docs/RULES.md` (Platform), [core-privacy](../../../rules/core-privacy.md). Needs 4a ([04a](04a-import.md)). Draft PR first line: "Neue Rechte – mergt Sven selbst" and the hotspot `core/platform/types.ts`.

## Manifest and capability diff (written out in the PR)

| Where | Diff |
| --- | --- |
| `web/src-tauri/plugins/share-intent/android/src/main/AndroidManifest.xml` (on `${applicationId}.MainActivity`) | **+** `<intent-filter>` `SEND` + `DEFAULT`, `mimeType` `text/csv`, `text/comma-separated-values`, `application/xml`, `text/xml`, `application/x-ofx`, `application/octet-stream`; **+** `<intent-filter>` `VIEW` + `DEFAULT`, `scheme="content"`, the same six types. No new permission, no new component |
| `web/scripts/lib/apkManifest.ts` | `MergedManifest` gains `filters` of the exported activities; `APK_ALLOW_LIST` gains the exact MainActivity filter list (actions × mime types); `exported` unchanged (MainActivity comment: "+ bank files"); `apkManifest.test.ts` fails on any other type |
| `web/vite.config.ts` `share_target` (:165) | `method: 'POST'`, `enctype: 'multipart/form-data'`, `params: { title, text, url, files: [{ name: 'file', accept: ['.csv','.xml','.ofx','.qif','text/csv','application/xml','text/xml','application/x-ofx'] }] }` |
| `web/src-tauri/capabilities/desktop.json` | **+** `allow-bank-folder-choose`, `allow-bank-folder-forget`, `allow-bank-folder-list`, `allow-bank-folder-read` (desktop only; Android gets none) |
| `web/src-tauri/build.rs` `COMMANDS`, `src/lib.rs`, `tests/commands.rs` | the four commands (pattern `src/downloads.rs:211` `downloads_pick_dir`: Rust opens the dialog and keeps the folder) |
| `core/platform/types.ts` (hotspot) | `ShareService.takePendingFile?(): Promise<SharedFile \| undefined>`, `releaseFile?(path)`; `SharedFile { path: string; name: string; size: number }`; `PlatformApi.bankFolder?: { supported; choose(): Promise<'set' \| BankFolderRefusal \| 'cancelled'>; forget(); listNew(): Promise<{ name: string; size: number }[]>; read(name): Promise<Uint8Array> }` |

## Files to touch

| File | Change |
| --- | --- |
| `plugins/share-intent/android/…/ShareIntentPlugin.kt` | `remember()` (:42): for `SEND`/`VIEW` only a `content://` stream URI whose authority is not Nemo's own (`file://` and own-authority URIs dropped); size from `OpenableColumns.SIZE` first (> 5 MB → drop, keep only the refusal flag), name from `DISPLAY_NAME`; extension must be `.csv/.xml/.ofx/.qif` (also for `octet-stream`), else drop; copy (counting bytes, abort at 5 MB) to `filesDir/intake/<random>`; `takePendingFile`, `releaseFile` (deletes; only paths inside `filesDir/intake/`) |
| `plugins/share-intent/src/{commands,mobile,desktop}.rs`, `permissions/` | the two commands |
| `core/platform/tauri/share.ts` | binds them; `core/platform/web.ts` leaves them out |
| `quickCapture/nativeShare.ts` | a share that brought a file navigates to `/finance?tab=transactions` (no text capture) |
| `web/src/sw.ts` | `POST /share`: refused (`403`, nothing kept) when `Sec-Fetch-Site` is `cross-site` (a web page forging the POST); otherwise `file` part → checked (extension, size) → kept in the worker's memory under a random token → `303` to `/finance?tab=transactions&intake=<token>`; the page fetches it once with `GET /share-file/<token>`, which the worker serves and then forgets (a second GET → 404); text parts → `303` to today's `GET /share?title&text&url` |
| `modules/finance/intake/lineStore.ts` | sources `drop`, `pick`, `share`, `pwa`, `folder`; `share`: `releaseFile` after "Übernehmen", dismissal or "Rückgängig"-window end |
| `src-tauri/crates/bank-folder/` **new** (no Tauri, testable on Linux; add to the `-p` lists in `.github/workflows/ci.yml`) | `check_folder(path, known) -> Result<(), Refusal>` (canonicalises the chosen path first – symlinks, junctions – then compares) (refuses home, Downloads, Desktop, Documents, drive roots, the app's own data/config/cache folders, > 200 entries); `list_new(dir, seen)`; `read_child(dir, name)` (no separator, no `..`, a regular file directly inside, ≤ 5 MB, fitting extension) |
| `src-tauri/src/bank_folder.rs` **new** | commands; the chosen folder in the app config dir, never sent in by the webview |
| `modules/finance/settings` UI | "Ordner wählen" row (desktop only, off = no folder) per COPY §10 |
| `modules/finance/intake/folderWatch.ts` **new** | while the app runs: `listNew()` on start, on window focus and every 60 s; each new file → a line (4a); seen files keyed by name + size + modified time, device-local `_meta` `finance.folderSeen` (a file rewritten in place counts as new) |
| docs | [DATA-FLOWS](../../../legal/DATA-FLOWS.md) rows "nur lokal" with the in-app text (share, folder); `docs/security/` threat-model section (rows: a forged cross-site POST to the share target; a symlinked folder pointing at home); [MANUAL-TESTS](../../../MANUAL-TESTS.md) (real phone, real PC; path D by share = 2 grips, share + "Übernehmen"; one case: a PWA-shared file the service worker lost shows no line – sharing again is the way) |

## Behaviour

| State | What shows |
| --- | --- |
| Android share/open of a fitting file | the app opens on Buchungen with the line (4a), marked „geteilt“ (COPY §7) |
| too large / wrong extension | only COPY §7's sentence; the file was not copied (or the copy is deleted at once) |
| PWA share (Chrome Android/desktop, installed) | same line; other browsers: the entry does not exist |
| folder off (default) | the settings row "Ordner wählen" |
| folder refused | COPY §7 refusal sentence; nothing stored |
| folder set | the row names the folder + "Nicht mehr beobachten" and the sentence of COPY §7 `finance.import.folderExisting` ("Dateien, die schon im Ordner liegen, liest Nemo nicht von selbst ein."); a new file → a line |
| files already there when chosen | not read: `choose()` records them all in `seen` |
| app closed with a held share | the copy is deleted on next start; nothing written |

Desktop drop: if 4a found that the HTML5 drop needs an fs capability (see 04a), it moves here and the capability diff above gains that one entry.

## Rules – checklist with proof

| Rule | Proof |
| --- | --- |
| Nothing is written before "Übernehmen", for every way in | e2e `finance-import-ways.spec.ts`: a PWA-shared file and a fake folder file → no `finance_transaction` row until "Übernehmen" |
| Check before reading: extension, ≤ 5 MB, ≤ 2 000 rows | Kotlin unit test (size header 6 MB → no copy; `.pdf` as octet-stream → dropped); SW test; Rust test `read_child` |
| No network; no new destination | the plugin and the crate have no network code (source test: no `java.net`, `okhttp`, `reqwest`, `std::net`) |
| Folder path canonicalised before the check | Rust test: a symlink (Windows: junction) to home → refused |
| Share target refuses a cross-site POST; shared lines are marked | SW test: `Sec-Fetch-Site: cross-site` → 403, no line; `same-origin`/`none` → line with COPY §7 `finance.import.shared` („geteilt“), also on Android shares |
| Folder: refused for home, Downloads, Desktop, Documents, drive roots, the app's own folders, > 200 entries | Rust test `check_folder` with `known = { home, download, desktop, document, app_data, app_config, app_cache }`, `/` and `C:\`, and a temp dir of 201 files |
| Scope = that one folder, read-only, never move/delete | Rust test: `read_child("../x")`, `"a/b"`, a symlink → refused; the crate has no `remove`/`rename` (source test) |
| Only new files with a fitting extension | `list_new` test with `seen` (name + size + mtime: same name, other size → new) and a `.pdf` |
| Only foreign `content://` URIs | Kotlin tests: `file:///sdcard/x.csv` → dropped; `content://io.github.sgnemo.taschenmesser…/x.csv` → dropped; a foreign provider → copied |
| PWA hand-over is one-shot | SW test: `GET /share-file/<token>` twice → second 404 |
| Watch only while the app runs, off by default | unit test of `folderWatch` (no timer without a folder); settings default |
| Folder path never comes from the webview | `tests/commands.rs`: commands take no path argument |
| Shared copy lives only in the private folder and is deleted | Kotlin test `releaseFile` refuses paths outside `filesDir/intake/`; hand test |
| Android: no new permission, only the listed filters | `apkManifest.test.ts`; merged-manifest check in `release.yml` dry run |
| Device-local settings, never synced | `_meta` keys; the folder in the app config dir |
| §4.3 rules 1–5, 8, 9 | not applicable (no notifications); rule 6 (no network) and 7 (off by default, user's own tap) as above |

## Layout

Settings row as `SettingRow`; refusal text `--text-sm` under it; the line exactly as 4a.

## Interactions

"Ordner wählen" opens the system dialog (Rust); Esc/cancel → nothing; "Nicht mehr beobachten" clears it at once (undo toast).

## Data

No schema change; `_meta` `finance.folderSeen` (name + size + mtime); Rust config file for the folder; no index.

## Edge cases

The PWA's text share must keep working after the switch to POST (test: shared link still lands in bookmarks) · a share while the app runs → `onNewIntent` path · two files shared at once → two lines, oldest first · the folder disappears → the row says it is gone, the watch stops · Windows paths with non-ASCII names.

## Tests

The checklist above, plus: `share.test.ts` (fake plugin), `nativeShare.test.tsx` (file → navigation), Rust `cargo test -p taschenmesser-bank-folder`, `cargo clippy`. Green: all 4a tests, `privacy.test.ts`, `web/scripts/lib/androidManifest.test.ts`, `web/scripts/lib/apkManifest.test.ts`.

## Not in this package

Any change to matching · notifications (5) · more folders, subfolders, moving after reading.

## Not specified – ask the designer chat

none
