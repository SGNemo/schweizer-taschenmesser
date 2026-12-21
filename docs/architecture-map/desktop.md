# Architecture map – platform, desktop, update, legal, supporter, vault

Part of the [architecture map](../ARCHITECTURE-MAP.md) ("Where things live").

| Area | Location | Key names |
|---|---|---|
| **Legal notices** | `web/src/core/legal/` (identity: contact + imprint link, address only in the site build env, `dataFlows.ts`, one-time `notices.ts` + `layout/NoticeHost.tsx`), UI `pages/settings/LegalSections.tsx`, licence list `core/about/licenses.json` ← `scripts/gen-licenses.mjs` (`gen|check:licenses`, policy `scripts/lib/licensePolicy.ts`), `check:legal`; docs `docs/legal/` | |
| **Supporter mode** | code package `packages/supporter-codes`, CLI `tools/supporter-cli`, app `web/src/core/supporter/`, themes `web/src/ui/supporterThemes.css`, UI `pages/settings/SupporterSection.tsx` + `PaletteRows.tsx`, `layout/SupporterBadge.tsx`; service `services/supporter-webhook/` (Worker, own CI job). Details: [architecture/supporter.md](../architecture/supporter.md) | |
| Platform layer | `web/src/core/platform/{index,types,web}.ts`, `tauri/{index,localApi,disk,system,secureStore,updater,desktop,display,share,traySnapshot,vaultBridge,localModel,browser,customTabs,downloads,launch,torrent}.ts` | `getPlatform()`, `PlatformService` |
| **Disk module (desktop)** | UI `web/src/modules/disk/`, seam `core/platform/disk.ts`, Rust `web/src-tauri/crates/disk-scan/`, wrapper `src-tauri/src/disk.rs`; no collections, no `aiSchema`. Details: [architecture/desktop.md](../architecture/desktop.md) | |
| **PC care (desktop)** | tabs `modules/disk/components/{CleanupTab,HistoryTab}.tsx`, seam `core/platform/optimize.ts` (`disk.optimize`), Rust `crates/disk-scan/src/cleanup.rs`, `crates/pc-tune` (journal, HKCU-only registry seam, Windows tools), `src-tauri/src/optimize.rs`. Plan: [disk-deep](../design/disk-deep/PLAN.md) | |
| **System tab (desktop)** | `web/src/modules/disk/components/SystemTab.tsx`, `core/platform/system.ts`, Rust `crates/system-info` + `src/system.rs`. Details: [architecture/desktop.md](../architecture/desktop.md) | |
| **Browser module (desktop)** | UI `web/src/modules/browser/` (`routes/BrowserPage`, `tabsStore.ts` = tabs outlive the page, `lib/{omnibox,searchEngines,urlPolicy}.ts`); seam `core/platform/browser.ts` (`BrowserService`), bridge `tauri/browser.ts`, e2e fake `fakeBrowser.ts`; Rust `src-tauri/src/browser.rs` (+ `browser_win.rs`, Windows request blocking), `crates/browser-filter` (`classify`, `Blocker`). Local collections `bookmark`, `history`, `blockrule`. Details: [architecture/desktop.md](../architecture/desktop.md) | `BrowserService`, `Blocker` |
| **Browser on Android, magnet/.torrent association** | Android: `web/src-tauri/plugins/custom-tabs` (Kotlin `CustomTabsPlugin`, `androidx.browser`; Rust checks http(s) before and after), seam `core/platform/customTabs.ts` (+ `tauri/`, `fakeCustomTabs.ts`), page `modules/browser/routes/ExternalBrowser.tsx` (address/search, bookmarks, history; no tabs/blocker). Desktop: `crates/os-association` (`launch_target`, registry `plan`/`apply`, HKCU only, no default taken over), `src-tauri/src/association.rs` (`launch_take_pending`, `association_status|set`), seam `core/platform/launch.ts`, hook `quickCapture/launchOpen.ts` → `/downloads?add=` pre-fills the torrent dialog | `CustomTabsService`, `LaunchService` |
| **Downloads module (desktop)** | UI `web/src/modules/downloads/` (`routes/DownloadsPage`, `store.ts` = one native watcher, `widgets/RunningWidget`, `lib/format.ts`); seam `core/platform/downloads.ts` (`DownloadsService`), bridge `tauri/downloads.ts`, e2e fake `fakeDownloads.ts`; Rust `src-tauri/src/downloads.rs`, `crates/downloader` (`Manager`, `Job`; tests `src/download_tests.rs` (cfg(test), a local HTTP server on loopback, which only a test build may reach)). No collections. **Torrent part:** `routes/{TorrentSection,AddTorrentDialog,TorrentIp}.tsx`, `torrentStore.ts`; seam `core/platform/torrent.ts` (`TorrentService`), `tauri/torrent.ts`, `fakeTorrent.ts`; Rust `src-tauri/src/torrent.rs`, `crates/torrent` (`Engine`, `SeedLimits`). | `DownloadsService`, `Manager` |
| **Tauri command permissions** | `web/src-tauri/build.rs` `COMMANDS` + `capabilities/{default,desktop,capture}.json`; guard test `web/src-tauri/tests/commands.rs`. New desktop command = handler in `lib.rs` + `build.rs` + `desktop.json`. Details: [architecture/desktop.md](../architecture/desktop.md) | |
| **Tauri shell** | `web/src-tauri/`: `src/{lib,main,local_api,oauth,portable,update,webview2}.rs`, `tauri.conf.json`, `tauri.windows.conf.json`, `capabilities/default.json`, `Cargo.toml` | identifier `io.github.sgnemo.taschenmesser` |
| Tauri plugins (local) | `web/src-tauri/plugins/apk-installer/` (Android APK update), `plugins/secure-store/` (OS keystore, biometrics, screen protection; Kotlin in `android/`), `plugins/lan-watch/` (Android: Wi-Fi events → `core/platform` `lanWatch`, `NsdManager` hub search for `src/lan_client.rs` only) | |
| Changelog | `.changes/*.md` → `web/scripts/{change,check-changes,changelog-release}.mjs` + `scripts/lib/{changes,changelogRelease,changelogBuild}.ts` → `CHANGELOG(.de).md`, `web/src/generated/changelog.json` → `core/changelog/*`, `pages/settings/ChangelogList.tsx` | [howto/changelog.md](../howto/changelog.md) |
| Self-update (TS) | `web/src/core/update/{controller,github,notes,prefs,semver,backup,types}.ts`; UI `layout/UpdateBanner.tsx`, `pages/settings/UpdateSection.tsx` | |
| **Update channels & manifests** | stable/beta/dev channels, `core/update/buildInfo.ts` `effectiveChannel`, `update.rs`, `web/scripts/dev-preview.mjs`. Details: [architecture/native.md](../architecture/native.md) | |
| Browser extension, vault bridge | see [architecture/browser-extension.md](../architecture/browser-extension.md) | |
| Vault (passwords) | `web/src/modules/accounts/` (never AI-visible) | |

## Crates and Android plugins

Every crate is pure Rust without Tauri (unit-tested on any machine); the wrappers that make them commands are in `web/src-tauri/src/`. Rules for the guarded ones: [RULES](../RULES.md), [rules/](../rules/).

| Crate (`web/src-tauri/crates/`) | What it does |
|---|---|
| `bank-folder` | the one watched folder for bank exports (finance): which folder, which files, reading one; read-only |
| `browser-filter` | built-in browser: URL scheme policy, HTTP warning, ad/tracker blocking decisions |
| `disk-scan` | disk module: parallel read-only scan, drive list, scan-tree queries; cleanup and delete behind `guard.rs` ([rule](../rules/disk-pc-care.md)) |
| `downloader` | Downloads module: HTTP(S) jobs, pause/resume, speed limits, checksum; never runs a file |
| `file-names` | cleaner for file names from outside (exchange, downloads, torrents) and Mark-of-the-Web |
| `lan-sync` | home-network sync hub: field store (LWW, pinned by `contract/`), Noise, pairing, network |
| `local-api` | loopback-only transport of the local AI import API: Host/Origin checks, token auth, limits |
| `local-llm` | built-in local model (llama.cpp, grammar-constrained, verified download) |
| `net-guard` | where the app's own HTTP may go: public addresses only (checked after lookup and on redirects) unless the user allowed an endpoint |
| `os-association` | optional Windows registration for `magnet:` / `.torrent`, launch-argument check |
| `pc-tune` | PC care: history with undo, HKCU-only registry seam, allow-listed Windows tools |
| `remote-input` | remote control sink on the PC: volume, media, lock, power, pointer, keyboard, program list ([rule](../rules/remote-control.md)) |
| `screen-snip` | screenshot tool's native snip on Windows |
| `system-info` | read-only system facts: CPU, memory, battery, graphics, addresses, processes |
| `thumbs` | device exchange: small previews of received images with hard decoder limits |
| `torrent` | BitTorrent engine of Downloads (librqbit); magnet links and files the user provides |
| `vault-bridge` | native messaging bridge between the browser extension and the desktop vault |
| `window-state` | main window size, place and maximised state across starts |

| Plugin (`web/src-tauri/plugins/`) | What it does (Kotlin in `android/`; desktop builds compile a stub, `secure-store` also drives Windows) |
|---|---|
| `apk-installer` | downloads a release APK, checks SHA-256, hands it to the package installer |
| `clip-clear` | system alarm that clears a copied secret from the clipboard when the app's timer is frozen |
| `custom-tabs` | opens http(s) in a Chrome Custom Tab |
| `exchange-files` | device exchange: system file picker, share sheet, "Speichern unter"; reached from Rust only |
| `home-widgets` | home-screen widgets „Schnellzugriff“, „Heute“, „Wetter“, „Kalender“, „E-Mail“, „KI-Chat“: stores the page's snapshots, a tap opens a fixed screen (`share-intent`'s `OPEN`) |
| `lan-watch` | Wi-Fi events and `NsdManager` search for the hub PC (Rust only) |
| `payment-notes` | payment notifications of apps the user ticks become suggestions in finance ([rule](../rules/payment-notifications.md)) |
| `screen-mode` | immersive mode and keep-awake for the cockpit |
| `secure-store` | OS keystore (Credential Manager / Android Keystore), biometric gate, screenshot protection |
| `share-intent` | text and links shared from other apps (`ACTION_SEND`) |
