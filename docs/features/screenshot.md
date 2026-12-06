# Bildschirmfoto (Werkzeug `screenshot`)

Tool in `web/src/tools/screenshot/` (group extra, **off by default**, order 170). Capture a screen, window or tab, then copy, save or share the picture. Decision: [decisions/tools.md](../decisions/tools.md).

## Windows app: native snip (like the system snipping tool)
- `getPlatform().snip` exists only in the desktop app on Windows (`core/platform/tauri/snip.ts`, user-agent check); Rust: command `screen_snip` (`src-tauri/src/screenshot.rs`) → crate `crates/screen-snip` (selection model in plain Rust, tested on Linux; Win32/GDI overlay in `win.rs`).
- Trigger → (Nemo's own windows are set to `WDA_EXCLUDEFROMCAPTURE` on the main thread, one compositor frame) → **one GDI copy of the whole virtual screen** → a topmost popup over all monitors shows it dimmed, crosshair cursor, no dialog in between, no fade-in (`DWMWA_TRANSITIONS_FORCEDISABLED`).
- Idle: the window under the pointer (or the monitor, over the desktop) is shown bright with its size; **a click takes it whole**. Drag: the region follows live with "W × H" in physical pixels. After the release: 8 handles, edges and the inside can be dragged; arrows move by 1 px, Shift+arrows resize; **Enter**, a double click inside or **„Übernehmen“** take it; **Esc**, right click, „Abbrechen“ or switching away cancel. A press outside an adjusted region starts a new one (a click there keeps the old one).
- **DPI / monitors:** the overlay thread is per-monitor-v2 DPI aware, so the virtual screen, window frames (`DWMWA_EXTENDED_FRAME_BOUNDS`), mouse positions and the picture are all physical pixels; `WM_DPICHANGED` is ignored so Windows never rescales the spanning window. Text, borders and handles scale with the DPI of the monitor they are on.
- Result: cropped from the frozen picture (not re-captured), **put on the clipboard at once** (clipboard-manager plugin: DIB + PNG), then sent to the page as PNG (binary IPC: header length, JSON header, PNG); the page shows the preview with Speichern/Kopieren/Teilen as before. Nothing stored, nothing logged.
- **Nemo in the picture:** without the pause Nemo steps aside (like the system tool); with the 3 s pause Nemo stays as it is, so Nemo itself can be captured. Windows before 10 2004 cannot exclude windows: Nemo is then in the picture.
- **Global key (off by default):** Einstellungen → Werkzeuge shows „Tastenkürzel für den Ausschnitt“ only in the Windows app and only while the tool is on. Stored per device (`localStorage` `tm-snip-hotkey`, empty = off); `tools/screenshot/hotkey.ts` `useSnipKey` (mounted in `AppShell`) registers it through `getPlatform().snip.setHotkey` → command `desktop_set_snip_hotkey` (same plumbing and error codes as the quick-capture key in `capture.rs`), and again when the language changes (the overlay and notice texts go with the key). A press runs the same snip in the background, always with Nemo out of the picture; the result goes **to the clipboard only** (no PNG to the page) and a quiet system notice says „in der Zwischenablage“ / „Zwischenablage belegt“ / „hat nicht geklappt“; a cancel says nothing. Nemo need not be in front or even visible (tray). **Focus:** the hotkey message gives the process the right to take the foreground, and `win.rs` `take_focus` falls back to joining the front window's input queue for that one call, so Esc/Enter work at once. **Taken at start:** if the stored key is refused when the shell registers it by itself (another program owns it), the key field says so in one line (`core/keyboard/hotkeyStart.ts`, hand test BF-B8) instead of the key silently doing nothing.
- **Latency:** the native side measures trigger → frozen picture (`captureMs`) and trigger → overlay on screen after the compositor's next frame (`shownMs`); the preview carries them as `data-capture-ms` / `data-shown-ms` (developer tools). Measured values: see the PR / MANUAL-TESTS BF-B6.

## Flow (browser, Linux/mac desktop builds, fallback)
- `capture.ts` `captureFrame`: `getDisplayMedia({ video: true, audio: false })` → one frame on a canvas → PNG blob; the stream is stopped at once. The browser asks for permission every time.
- Optional pause (checkbox, 3 s): starts **after** the source is picked, so the user can switch to the window. Calm text counter ("Aufnahme in 3 …"), no animation (reduced motion needs nothing), "Abbrechen" stops it.
- Result: preview, then **Kopieren** (Web `ClipboardItem` `image/png`), **Speichern** (`getPlatform().saveFile`: download in the browser, dialog in the desktop app), **Teilen** (`navigator.share` with a file, button only where `canShare({ files })` accepts this PNG; many desktop browsers share text only), **Verwerfen**.
- No history, no automatic storage: the picture lives in memory (object URL, revoked on discard) until an action. It never goes into diagnostics or error reports and is never sent anywhere.
- Clipboard: `getPlatform().clipboard` has text only; an image method would touch the platform seam (hotspot), so the Web API is used on every platform.

## Platforms
| Platform | `getDisplayMedia` | Tool shows |
|---|---|---|
| Chromium browser / PWA (desktop) | yes | full tool |
| Firefox, Safari desktop | yes (own pickers) | full tool, copy may fall back to "Speichern" |
| Windows app (Tauri, WebView2) | not used | native snip (above) |
| Android app / phone browsers (WebView) | no (`mediaDevices.getDisplayMedia` missing) | friendly "nicht verfügbar" text, no button |

Hand test: [MANUAL-TESTS](../MANUAL-TESTS.md) ("Bildschirmfoto").

## Tests
`crates/screen-snip/tests/` (selection model, layout, pixels, source rules), `src/screenshot.rs` (answer frame, key notice), `core/platform/tauri/snip.test.ts`, `logic.test.ts` (support, file name, error classes), `capture.test.ts` (frame → PNG with mocked video/canvas, delay, cancel, copy, share), `Tool.test.tsx`, `e2e/screenshot.spec.ts` (canvas `captureStream` mock on desktop and pixel-7; hint where capture is missing).
