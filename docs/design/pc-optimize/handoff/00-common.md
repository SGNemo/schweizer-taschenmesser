# Hand-off 00 – common to every package

Read first, then your package's hand-off. Binding: [CONCEPT](../CONCEPT.md) (behaviour), [COPY](../COPY.md) (every word, de + en), [A11Y](../A11Y.md) (roles, keys, tests), [CATALOG](../CATALOG.md) (row ids, sources). Mockups: `PR=1 node docs/design/pc-optimize/mockups/render.mjs` → `web/.screens/pc-optimize/` (never committed).

## Where things live

| What | Path |
| --- | --- |
| Page and tabs | `web/src/modules/disk/routes/DrivesPage.tsx` (`TABS`, line 28) |
| Today's tabs to merge | `web/src/modules/disk/components/StartupTab.tsx`, `TweaksTab.tsx` (+ `.module.css`) |
| New tab | `web/src/modules/disk/components/OptimizeTab.tsx` (+ `OptimizeTab.module.css`), sections as small components next to it (`Befund.tsx`, `Since.tsx`, `Measures.tsx`, pkg 2 `Profiles.tsx`, `ProfilePreview.tsx`, pkg 3 `GuidedCard.tsx`) |
| Pure logic | `web/src/modules/disk/logic/optimize.ts` (Befund selection, since rows, profile plan) – unit-tested, no React |
| Platform seam | `web/src/core/platform/optimize.ts` (`OptimizeService`), `core/platform/tauri/optimize.ts`, fake in `core/platform/fakeDisk.ts`/`noOptimize` |
| Commands | `web/src-tauri/src/optimize.rs`; every new command in `web/src-tauri/build.rs` `COMMANDS`, `capabilities/desktop.json` and `generate_handler!` in `web/src-tauri/src/lib.rs` (`tests/commands.rs` compares them) |
| Crate | `web/src-tauri/crates/pc-tune/src/{tweaks,tools,journal,startup,reg}.rs`; reads of display/SMBIOS stay in `crates/system-info` |
| Words | `web/src/strings.ts` block `disk.opt` (own block, append only) + `web/src/i18n/locales/en/` same keys |
| Tests | `web/src/modules/disk/__tests__/optimize*.test.ts(x)`; e2e `web/e2e/disk-optimize.spec.ts` (replaces `disk-startup.spec.ts`, `disk-tweaks.spec.ts` in pkg 1) |

## Layout and tokens

- Content column `--page-content` (70 rem) centred; sections separated by `--space-6`; section header: eyebrow `--text-caps` muted, title `--text-lg` 600, meta right-aligned `--text-meta` muted.
- Every list is a `ListSurface` of `ItemRow`s: padding `--space-3` × `--space-4`, row gap 0 with hairline `--border`; icon 20 px `--text-muted`; title `--text-label` 600; sub `--text-sm` `--text-muted`; "Bringt:/Kostet:" label 600 `--text`, text `--text-muted`; "Für:" chip `Chip` small, `--surface-2`.
- Controls right, vertically centred; at < 900 px the control wraps below the text, left-aligned (mockup 412).
- Profile card: `card` frame of `home/Home.module.css` pattern (`--card-pad`, `--radius-lg`), max two per row at 1920, stacked below 900 px.
- Colour: module hue slate only in the head mark; no status colour except `--success-ink` + check icon for "gut so"; no red, no warning colour.
- No hex, no new token; `@/ui` components only (`Button` variants `primary|secondary` size `sm` in rows, `Switch`, `SelectField`, `Checkbox`, `Dialog`, `Chip`, `Toaster`).

## States every section has

| State | Shows |
| --- | --- |
| loading | `SkeletonRows count={3}` + `opt.loading` for screen readers |
| failed | `ErrorState title={opt.failed}` with "Nachsehen" |
| not Windows | one line `opt.onlyWindows`, no sections |
| empty (Befund) | `opt.befund.allFine` |
| read not verified | `opt.state.cannotCheck` (never "aus") |
| managed | `opt.state.managed`, control disabled with that text as description |

## Must hold in every PR

- `git diff origin/develop -- '**/guard.rs'` empty; no `reg.exe`, PowerShell, elevation, service, driver or policy write; `WRITABLE` grows only by a line the hand-off names.
- No command takes a path, key, value name or URI; new `Tool` variants only from CONCEPT §3. Test: a Rust test over the argument types of the `optimize.rs` commands – only `u64` ids, closed serde enums, or strings checked against a catalogue before use.
- Each write: one test "change → journal → undo = value from before" (Rust, `MemRegistry`/`MemEffects`) and the web test that the row calls the service with an id only.
- `npm run check`, `npm test`, `npm run e2e`, `cargo test -p pc-tune` (and `-p system-info` where touched), `cargo check --target x86_64-pc-windows-msvc` where the environment has it; else say so.
- FOCUS checklist answered in the PR text; screenshots 1920/412 light/dark beside the mockups (invented data).
- Hand tests on Windows 10 and 11 as a standard user go into `docs/MANUAL-TESTS.md` with ids `PO-<pkg>-<n>`.
