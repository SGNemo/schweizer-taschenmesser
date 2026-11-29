# PC optimieren – the catalogue

Every row has a source or a figure the app reads itself. Sources are keyed `[S…]` at the end. Inventory: [ANALYSIS](ANALYSIS.md); rights: [DECISION-RIGHTS](DECISION-RIGHTS.md).

**Source check (honest):** the research chat could search but not open `learn.microsoft.com`, `support.microsoft.com` or `tomshardware.com` (not on the session's network allowlist). Every claim rests on the search-result text of the named page. "Sure" says who names the mechanism: `MS` (a Microsoft page), `3rd` (third parties only) or `K` (own knowledge, to be checked on a real PC). Effects without any measurement are marked `K` too.

## Rules for the rows

- **Write (W)** – the full admission rule of [rules/disk-pc-care.md](../../rules/disk-pc-care.md) and [disk-deep/TWEAKS](../disk-deep/TWEAKS.md), unchanged: a per-user setting Windows offers itself; a mechanism a Microsoft page names (URL in the entry, line quoted in the PR); registry only at listed key + value names below `HKCU\Software` (`reg.rs` `WRITABLE`), never `Policies`; otherwise a documented Windows API; risk ≤ low; no admin; undo = value from before, bounded in shape (PC2).
- **Read back (R)** – a lower bar, said openly: a read may use a `3rd` value only after a hand test on Windows 10 and 11 (MANUAL-TESTS id per row); the text says "laut Windows-Einstellung"; a missing or unexpected value reads "unbekannt", never "aus"; one read when the tab opens and on "Nachsehen", no timer. Without a hand-tested read: jump only and "Nemo kann das nicht nachsehen".
- **Jump (J)** – a fixed `Tool` enum id in `tools.rs` (opened by full path, no arguments from the web view).
- **E** = explain only; **–** = not offered. **Admin** = needed to change it.

## Start and background

| # | Measure | Effect (source) | Für | Risk | Undo | Admin | Today | Action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A1 | User autostart entries off | real per entry; Windows' own impact: High > 1 s CPU or > 3 MB disk at start, Low < 300 ms and < 300 KB [S1] | alle | low (tray tool starts only when opened) | `StartupApproved` back (today) | no | yes | W (today) |
| A2 | Startup cost per entry | no public API for Windows' figure [S1, decisions/features-disk] | – | – | – | no | pointer | J (Task Manager) |
| A3 | Machine-wide autostart entries off | as A1, often vendor updaters | alle | low | HKLM `StartupApproved` back | **yes** (`K`) | read only | J + guided steps · W only under way b, and only after a Microsoft page names the HKLM value |
| A4 | Startup delay (`Serialize`) | apps start sooner, boot not faster, may feel slower [S2] | – | low | – | no | no | – |
| A5 | Background activity of Store apps | small, packaged apps only, mostly battery [S3] | Laptops | low | Windows' switch | no | no | J (`ms-settings:appsfeatures`) |
| A6 | Scheduled tasks | negligible for speed; disabling Microsoft tasks breaks updates and TRIM [K] | – | high | – | yes | no | – (not this round; actions are command lines) |

## Gaming, display and power

| # | Measure | Effect (source) | Für | Risk | Undo | Admin | Today | Action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| D1 | Monitor below its highest refresh rate (60 instead of 144 Hz) | smoother motion in games and scrolling; read via `EnumDisplaySettingsW` modes, `MS` [S23] | wer einen schnellen Bildschirm hat | none (a little more power) | Windows' setting | no | Hz shown in "System" | R + Befund line + J (`ms-settings:display-advancedgraphics`… exact id in package) |
| D2 | Memory below its rated speed (XMP/EXPO off) | real in CPU-bound games [K]; read `Win32_PhysicalMemory` `ConfiguredClockSpeed` vs `Speed`, `MS` [S24] | Desktop-PCs mit schnellem RAM | changing it is BIOS work | – | – | no | R + E ("im BIOS"; never written, no guide) |
| P1 | Power plan among existing plans | more boost and power on mains; on desktops small [K – no measurement found] | alle; am Laptop mit Bedacht | low | previous GUID (today) | no | yes | W (today) |
| P2 | Windows 11 power mode | the setting Windows 11 shows; overlay API undocumented [S5] | alle unter Windows 11 | low | Windows' setting | K | no | J (`ms-settings:powersleep`, tool exists) |
| P3 | "Ultimate Performance" plan | no benchmark beats High Performance [S6] | – | medium | – | yes | no | – (never) |
| G1 | Game Mode on | ±1–2 % average FPS, sometimes better 1 % lows [S7, weak]; on by default | wer spielt | low | – | no | no | R (`3rd`) + J (`ms-settings:gaming-gamemode`) |
| G2 | Background recording off | continuous encoding; small with a hardware encoder, more on iGPUs [S8 weak, K] | wer spielt, vor allem mit Grafik im Prozessor | none (no instant replay) | Windows' switch | no | no | R (`3rd`) + J (`ms-settings:gaming-gamedvr`); **stays J for good**: its value lies in `HKCU\System`, outside `HKCU\Software` |
| G3 | Optimisations for windowed games | lower latency for DX10/11 games in borderless windows (flip model) [S9] | ältere Spiele im randlosen Fenster | low | Windows' switch | no | no | R (`3rd`) + J (display → graphics) |
| G4 | Game on the fast GPU | real on laptops with two GPUs [S9, K] | Laptops mit zwei Grafikchips | low | Windows' page | no | no | J only, no read (value names are program paths); phase-3 idea: only for games the scan already found (Steam) |
| G5 | Hardware-accelerated GPU scheduling | ±0 in games, ±5 % in creative apps; needed for frame generation [S10] | wer Frame Generation nutzt | low | old value + restart | **yes** + restart | no | J · W under way b only with a rule exception (value `K`) |
| G6 | Memory integrity (VBS) off | 0–10 % in some games [S11] | – | **high** (kernel protection) | – | yes | no | E (state read, never a button to turn it off) |
| G7 | "Enhance pointer precision" | same hand movement, same cursor travel; raw-input games ignore it [K] | Geschmackssache – kein Tempo | none | the three numbers from before | no | no | W via `SPI_GETMOUSE`/`SPI_SETMOUSE` (`MS` [S12]); single switch, never in a profile |
| G8 | Do not disturb while gaming | attention, not speed | wer spielt | none | Windows' switch | no | no | J only (`ms-settings:notifications`); `gaming.rs` reads whether a game runs, not this switch |

## Storage

| # | Measure | Effect (source) | Für | Risk | Undo | Admin | Today | Action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| S1 | Free space on a nearly full SSD | speed only above ≈ 85–90 % full; keep 10–20 % free [S13] | alle mit vollem Laufwerk | none | recycle bin | no | yes | unchanged delete path (`guard.rs`) |
| S2 | Temp, browser caches, crash reports, old downloads | space; speed only with S1 | alle | low | recycle bin | no | yes | unchanged |
| S3 | Recycle bin, update leftovers, delivery cache | space | alle | updates cannot be uninstalled after | – | partly | jump | J (today) |
| S4 | Storage Sense on | Windows keeps space free itself [S14] | wer nicht aufräumen mag | low | Windows' switch | no | jump | R (`3rd`) + J (`ms-settings:storagesense`) |
| S5 | Search indexing off | no measured SSD gain, breaks search [S15] | – | medium | – | yes | no | – (placebo list) |

## Calm and privacy (no speed – said so)

| # | Measure | Effect | Für | Risk | Undo | Admin | Today | Action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| C1 | Advertising ID off | privacy [S16] | wer weniger Werbe-Zuordnung will | none | today | no | yes | W (today) |
| C2 | App-launch tracking off | privacy; empty "Meistverwendet" | dito | low | today | no | yes | W (today) |
| C3 | Tips, suggestions, Start recommendations | attention; ids undocumented on Windows 11 [S16, K] | wer Ruhe will | none | – | no | no | J (`ms-settings:privacy-general`) |
| C4 | Diagnostic data level | privacy; policy, Home not below "Required" [K] | – | – | – | yes | no | J (`ms-settings:privacy-feedback`) |
| C5 | Fewer notifications | attention | wer Ruhe will | none | – | no | no | J (`ms-settings:notifications`) |
| C6 | Animations, window dragging | no speed effect expected on current GPUs [K, no measurement found]; a calm setting | wer es ruhiger mag | none | today | no | yes | W (today), group "Ruhiger" – never in a profile |
| C7 | Preinstalled apps | memory/disk only if they autostart | – | low | Store | no | no | J (`ms-settings:appsfeatures`) |

## Read only

| # | What | How | Admin | Action |
| --- | --- | --- | --- | --- |
| R1 | GPU driver version and date | `gpu.rs` (version, today); date `Win32_PnPSignedDriver` [K] | no | R, no rating, no download link |
| R2 | Pending Windows updates | an online search can run for minutes | – | J only (`ms-settings:windowsupdate`) |
| R3 | Drive health, TRIM | existing (`drives.rs`, `health.rs`) [S17] | partly | unchanged |
| R4 | Processor clocked down | PDH `% Processor Performance` [K]; one read on "Nachsehen", no timer, no load created | no | R under "Nur zum Ansehen", calm text; not in Befund (the PC rests while Nemo is open) |
| R5 | CPU temperature | no reliable value without a kernel driver [S18] | – | E (today) |
| R6 | GPU temperature | vendor libraries [K] | no | – (new native dependency) |

## Placebo – never shipped (Leitsatz 1)

Registry cleaners (Microsoft warns, may force a reinstall [S19]) · RAM boosters, memory "cleaners", clearing the standby list [S20] · SysMain off on an SSD [S21, unverified URL] · Prefetch off or cleared · indexing off "for speed" · visual effects "for speed" · Ultimate Performance · bulk-disabling services or Microsoft tasks · VBS off (explained only) · "game boosters" that raise process priority (Windows already favours the foreground) [K] · `NetworkThrottlingIndex` / Nagle tweaks (no effect on game traffic, which is UDP) [K] · HPET / `bcdedit` timer tweaks (system-wide boot settings, mixed results) [K] · core-parking hacks (the power plan owns it) [K] · turning off fullscreen optimisations globally (per-game compatibility switch, not a speed knob) [K].

## Measuring (no new store)

| # | Figure | How | Admin |
| --- | --- | --- | --- |
| M1 | Autostart entries on, before/now | "before" from the journal's values from before, "now" from the list | no |
| M2 | Power plan before/now | journal `originals` | no |
| M3 | Free space on the system drive | the drive card now; "before" only while the app runs (session memory) | no |
| M4 | Time to a usable desktop | boot-performance event 100 [S22] | **yes** – only under way b |

Not measured: memory in use and process counts (noisy: Nemo's own web view, standby cache, updates; lower does not mean faster – exactly the RAM-booster reading the round avoids).

## Sources

| Key | Page (search-result text only, not opened) | Strength |
| --- | --- | --- |
| S1 | <https://techcommunity.microsoft.com/blog/askperf/windows-8--windows-server-2012-the-new-task-manager/375149> · <https://learn.microsoft.com/en-us/archive/blogs/tip_of_the_day/tip-of-the-day-startup-itemsagain> | Microsoft |
| S2 | <https://www.thewindowsclub.com/disable-windows-10-startup-delay-startupdelayinmsec> | how-to |
| S3 | <https://support.microsoft.com/en-us/topic/4f32dffe-b97c-40e8-a790-3ca10373a1ef> | Microsoft |
| S5 | <https://learn.microsoft.com/en-us/answers/questions/1194268/edit-a-posh-script-to-adjust-the-power-mode-slider> | forum on a Microsoft site |
| S6 | <https://www.winhelponline.com/blog/what-is-ultimate-performance-plan-in-windows-10-power-options/> | how-to |
| S7 | <https://windowsforum.com/news/windows-11-game-mode-raises-1-lows-not-average-fps.437707/> | forum test, weak |
| S8 | <https://laptopmedia.com/news/game-dvr-fps-performance-impact-while-recording-at-different-settings/> | one laptop, weak |
| S9 | <https://support.microsoft.com/en-us/topic/3f006843-2c7e-4ed0-9a5e-f9389e535952> · <https://learn.microsoft.com/windows/win32/direct3ddxgi/for-best-performance--use-dxgi-flip-model> | Microsoft |
| S10 | <https://www.tomshardware.com/news/gpu-hardware-scheduling-tested> · <https://www.pugetsystems.com/labs/articles/impact-of-hardware-accelerated-gpu-scheduling-on-content-creation-performance/> | measurement |
| S11 | <https://www.tomshardware.com/news/windows-vbs-harms-performance-rtx-4090> · <https://www.pcworld.com/article/541137/tested-does-the-windows-11-nuke-gaming-performance.html> | measurement |
| S12 | <https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-systemparametersinfow> | Microsoft API |
| S13 | <https://www.anandtech.com/show/6489> | measurement |
| S14 | `ms-settings:storagesense`; values only on <https://gist.github.com/ekky1328/146513b852cef21a917cb1d9ecb25d9a> | `3rd` |
| S15 | <https://learn.microsoft.com/en-us/troubleshoot/windows-client/shell-experience/windows-search-performance-issues> | Microsoft |
| S16 | <https://learn.microsoft.com/windows/privacy/manage-connections-from-windows-operating-system-components-to-microsoft-services> | Microsoft |
| S17 | <https://learn.microsoft.com/en-us/powershell/module/storage/get-storagereliabilitycounter> | Microsoft |
| S18 | <https://learn.microsoft.com/en-ca/answers/questions/4323807/how-do-i-get-exact-cpu-temps-using-cmd-wmic> | forum on a Microsoft site |
| S19 | <https://support.microsoft.com/kb/2563254> | Microsoft |
| S20 | <https://www.howtogeek.com/171424/why-memory-optimizers-and-ram-boosters-are-worse-than-useless> | explainer |
| S21 | <https://www.windowslatest.com/2026/10/26/everyone-says-disabling-sysmain-speeds-up-windows-11-so-i-benchmarked-it-on-two-pcs-k4l9/> | unverified URL |
| S22 | <https://learn.microsoft.com/en-us/archive/technet-wiki/11559.event-id-100-windows-diagnostics-performance> | Microsoft wiki |
| S23 | <https://learn.microsoft.com/windows/win32/api/winuser/nf-winuser-enumdisplaysettingsw> | Microsoft API, `K` (not searched) |
| S24 | <https://learn.microsoft.com/windows/win32/cimwin32prov/win32-physicalmemory> | Microsoft WMI class, `K` (not searched) |

**Before any package writes or reads a new value:** open its Microsoft page, quote the line in the PR, and hand-test on Windows 10 and 11 as a standard user (MANUAL-TESTS id per row).
