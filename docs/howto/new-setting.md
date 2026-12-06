# Add a setting

Settings live on `/settings/<slug>`: the address is language neutral (`CATEGORY_SLUGS` in `registry/paths.ts`, e.g. `benachrichtigungen` → `/settings/notifications`) while the category id stays the internal key. Never rename a slug; the old German addresses redirect (`pages/settings/legacyRoutes.tsx`, one test per address). The page, the search, the palette ("Einstellung: …") and deep links are generated from the **settings registry** (`web/src/core/settings/registry/`); a section without a valid category fails `registry` tests and `npm run check:modules`. Never append UI to the page by hand.

## Categories (route ids)
`allgemein` · `darstellung` · `module` · `werkzeuge` · `benachrichtigungen` · `sicherheit` · `sync` · `ki` · `verbindungen` · `schnellerfassung` · `updates` · `entwickler` (Dev-Preview only) · `ueber`. Titles and texts: `t.settings.cat` in `strings.ts`. A new category = add the id to `SETTINGS_CATEGORY_IDS` (`registry/types.ts`), its English slug to `CATEGORY_SLUGS`, icon in `categories.ts`, texts in `strings.ts`, **its look in `pages/settings/categoryLook.ts`** (hue, area pattern, and a place in `NAV_GROUPS`: `categoryLook.test.ts` fails otherwise), an entry in `e2e/a11y.spec.ts`, a line in DECISIONS.

## Where it appears (settings v2)
`/settings` is the **overview**: the title line and a card of six status lines (security, sync, backup, updates, AI, storage; `StatusHead.tsx`, data from `useSettingsStatus.ts`) and three cards below (look, notifications, modules; `SettingsOverview.tsx`). Every page has a `SettingsTitle` head (category hue from `categoryLook.ts`, the module's own plate on a module page); a section never draws its own h1. A category page has a breadcrumb (wide windows), its **groups** as the second level of the navigation (`registry/groups.ts`: a section names its `group`, core sections are placed in that file) and, from 1440 px, a table of contents on the right. Optional section props: `group`, `level` (`basic`|`advanced`), `scope` (`local`|`synced`|`mixed`).

## Clarity helpers (settings v2, package 2)
- **Erweitert fold:** a category folds its rarely needed sections behind one "Erweitert" line when it also has Basis sections (`levelOf` in `registry/meta.ts`; a section can set `level: 'advanced'` itself). The state is remembered per category on this device (`core/settings/foldState.ts`, `tm-settings-adv`), default = "Alle Module Erweitert". Keep daily things in Basis: help, diagnostics, reset, legal, sync, backup, anything that can be switched on and run. A link, search hit or the TOC opens the fold by itself.
- **Scope line** ("Nur auf diesem Gerät" / "Abgeglichen" / "Teils …"): `scopeOf` in `registry/meta.ts` (table for core sections, module sections are always synced); a section can set `scope` itself. No entry = no label.
- **"Vom Standard abweichend":** a section with `reset: <ResetPlan>` also needs `defaults()` in the plan; the reset row (badge + button) only shows while the values differ (`core/settings/changed.ts`). Module fields get "Geändert · Auf Standard" per field and "Alle Einstellungen des Moduls auf Standard" on the module page, both with an undo toast, from the module's `defaults`.
- **Explanation:** every field needs a one-sentence `help`. If a module wrote none, `strings.settingsHelp.ts` (keyed `<module>.<field>`, German and English) fills in; a test fails for a field with neither.
- **Preview** (`SettingExtras.tsx`: `SettingPreview`, `LookPreview`, `ReminderPreview`): static, nothing is sent or saved; show it inside the open group, not at rest (stimulus budget).
- **Security note:** `core/settings/warnings.ts` maps a field anchor + value to a calm note (`SecurityNote`); it informs, never blocks.

## Profiles, export/import, change history (package 3a)
- **What may be switched or exported:** the allow-list in `core/settings/values.ts` (look and feel from `stores/ui.ts`, a few reminder choices from the synced `focus` scope), one zod schema per key; the same list serves profiles, the history and the file. A new key goes in there with its schema and in the test list of `profiles.test.ts`; nothing security related is ever added (vault, auto-lock, keys, tokens, update channel, disk, local API).
- **Profiles** (`core/settings/profiles.ts`): three built-ins in code, own ones in the synced scope `profiles`; "active" is derived (the profile whose values all match, the last switched-on wins), schedules and the last-run marker are device-local. Switching goes through `applyProfile` (toast with undo, one history entry).
- **Export/import** (`core/settings/transfer.ts`): scopes `core`, `focus`, `comfort`, `profiles`, `module.<id>` and the look; modules of the category Sicherheit, `supporter`, `ai.switch`, secrets and any value that looks like a web address never leave. Import validates every value with the schemas above, previews the changes and can be undone.
- **History** (`core/settings/history.ts`): records through the store subscription and the observer seam in `setSettings(scope, patch, defaults)`. Pass `defaults` where the caller knows them, so the first change of a setting can be taken back. `isRecorded` keeps the vault, supporter, AI switch and secrets out. A write that is a group (profile, import) wraps itself in `withoutHistory` and calls `recordGroup`.

## Control: alerts per module, storage, accessibility, shortcuts (package 3b)
- **Alerts per module and channel** (`core/notifications/channels.ts`, settings → Benachrichtigungen, behind "Erweitert"): a module that has `contributions.notifications` gets two switches, the bell list (`center`) and the notice at the due time (`alert`). Stored as a switch-off only in the synced `focus` scope (`notifyChannels`; absent = on). `collectDue(range, manifests, channel)` leaves the module out of that channel; the app's own "Später" and focus-round notices always pass. A new place that shows notifications passes its channel.
- **Storage** (`core/settings/storageInfo.ts`): read-only figures; "Zwischenspeicher leeren" empties only `nemo-lazy-v1` (files the app fetches again), never the precache and never module data. The vault is not counted.
- **Accessibility** is a category (`barrierefreiheit`): an overview with the three controls people need most (text size, motion, reading aid; the same store as in Appearance) and the sections Lesehilfe and Fokus, which moved here. A link to a section that now lives in another category follows it (`CategoryPage` redirects), so old links work. The category's texts live in `strings.settings4.ts`.
- **Shortcuts:** the assignable F-keys are changed in the list (conflicts refused with the holder's name); the shell's own shortcuts are listed as fixed (`core/keyboard/fixed.ts`) and a global hotkey (quick capture) may not take them.

## A module setting (usual case)
1. Add the field to `modules/<id>/settings.ts` (`schema`, `defaults`, `fields`: `boolean` → switch, `select` ≤ 4 short options → segmented, else select, `number`/`text` → input saved on blur). Keys and defaults never change silently: `pages/settings/inventory.test.ts` pins them (a deliberate change needs a migration and `npx vitest run -u pages/settings/inventory.test.ts`).
2. It appears on the module's own page **Module → <module name>** (`/settings/modules/<id>`, `ModuleSettingsPage`), in the fixed blocks General · Display · Notifications · Data · Advanced. Place a field with the optional `group: 'display'|'notifications'|'data'|'general'` and `level: 'advanced'` (default: General, basic; `check:modules` rejects unknown values). Start data and "Schema kopieren" always sit in Data. Links: `settingsPath('module', 'module-<id>', fieldKey)` gives the page URL. Another category: `category: 'sicherheit'` (accounts does), plus optional `order` and German `keywords` for the search.
3. Texts (label, `help`) come from `strings.ts`; `help` is the one-line description in the row.

## A section of your own (core feature, tool, connector UI)
1. Component with `SettingsGroup` (title, optional `hint`) and `SettingRow` rows (label, description, control on the right; controls get `labelHidden` because the row shows the text). Destructive actions go into `DangerZone`; irreversible ones use `TypedConfirmDialog`.
2. Register it in `pages/settings/sections.tsx` (`CORE_SECTIONS`): `id` (deep-link anchor, unique), `category`, `order`, `title`, `description`, `keywords`, `fields` (labels the search and palette can jump to; row ids are `<section>--<field>`), `visibleWhen(ctx)` (`ctx.platform`, `ctx.isDev`, `ctx.isModuleEnabled(id)`), `render`.
3. Dev-only UI must be lazy and behind `layout/devTools.ts` (the stable build must not contain it, `core/seed/devFlag.test.ts`); do not import `strings.dev.ts` in `sections.tsx`.
4. Link to it with `settingsPath(category, sectionId, fieldKey?)` (`registry/paths.ts`), never a literal URL.

## Offer a setting with a context link (gear)
Where a setting matters (widget, module header, dialog) show `<SettingsLink to={settingsPath(category, sectionId, fieldKey)} label={…} />` from `@/ui`: one tap, the section opens and is highlighted. Widgets of modules with settings and the module header (`AreaFrame`) get the gear without module code (`moduleSettingsPath(manifest)` in `pages/settings/useSections.ts`). For a link in docs or the palette use the internal schema in `core/deeplink.ts`: `nemo://settings/<slug>[/<section>[/<field>]]` (an old category id is still accepted), `nemo://library/<module>`, `nemo://tools/<tool>` (`parseAppLink` → route; `/library#module-<id>` and `/tools#tool-<id>` are marked by `useHashTarget`). The schema is internal: no OS registration, ids only.

## Quick switch, reset, search words
- **Quick switch** (palette command per value + the quick bar in Settings): add an entry to the allow-list in `core/settings/quick.ts`. Appearance choices only; anything security related never goes in (tested).
- **Reset** (button under the section, toast with "Rückgängig"): set `reset: <ResetPlan>` on the section in `sections.tsx` (`core/settings/reset.ts`). Opt-in; never for vault, auto-lock, keys, tokens, update channel, disk (tested).
- **Everyday search words** for a section or one setting: `synonyms` in `strings.comfort.ts` (`<section>` or `<section>--<field>`, German and English; a test rejects ids that do not exist).
- **Frequently used** (top of the settings list) is device-local, switched off by "Verlauf in der Suche", emptied by "Verlauf löschen" (`core/settings/frequent.ts`).

## Checks
`npx vitest run src/core/settings src/pages/settings`, `npm run check:modules`, `npx playwright test e2e/settings.spec.ts e2e/a11y.spec.ts -g settings`. Secrets (keys, tokens) stay in `getPlatform().secrets`; never show them in clear text.

## Section components are lazy
A new core section's component goes through `pages/settings/sectionChunks.ts` (`lazyOnline` wrapper), never a direct import in `sections.tsx`; metadata (title, keywords, fields) stays cheap and string-bundle based. Exception: sections that must work offline without a service worker (Sync, Backup).

## Search
Sub-groups, sections and settings are found without extra work; give a new setting a real `label`, a core section its `keywords` and, for everyday words, an entry in `strings.comfort` `synonyms` (German and English, the test checks the keys). A module setting shows its page block in the path (`group`/`level` in `manifest.settings.fields`). Only the quick switches (`core/settings/quick.ts`) can be changed inside a hit; do not add security settings there.
