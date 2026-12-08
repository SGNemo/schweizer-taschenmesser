# Change notes and changelog

Data flow: `.changes/*.md` (one note per PR) → release step `npm run changelog:release -- <x.y.z>` → `CHANGELOG.md` (EN) + `CHANGELOG.de.md` + `web/src/generated/changelog.json` → app (Settings → Über Nemo → "Änderungen dieser Version", offline). Notes are deleted when processed. Commits no longer feed the changelog.

## Create a note (every PR, before opening it)

`npm run change` in `web/` (interactive), or by hand `.changes/<branch-or-slug>-<type>.md`; several entries per file, each its own `---` block:

```
---
type: fixed            # added | changed | fixed | removed | security | performance
area: calendar         # module or tool id, or app | home (alias overview) | ui | settings | sync | ai | backup | accessibility | automation | platform | tools
breaking: false
highlight: true        # optional: the 1–3 most important points of a release
pr: 123                # optional
de: Der Kalender zeigt Feiertage jetzt auch in der Jahresansicht.
en: The calendar now shows holidays in the year view as well.
---
```

`npm run check:changes` validates (type, area, both languages, ≤ 200 characters, one line). CI rule for PRs into `develop`: at least one new file in `.changes/` **or** the label `no-changelog` (docs, tests, CI only). New module/tool ids need a label in `AREAS` (`web/scripts/lib/changes.ts`; a test checks it).

## What belongs in a note

One sentence, from the user's view, no technology, no ticket jargon; say what changes for them.

- Good: "Todos haben jetzt Tags und eine Board-Ansicht." · "Fixed: the calendar no longer shows a holiday twice."
- Bad: "Refactor useCalendarStore", "feat(todos): add tags (#395)", "Improved performance" (what got faster?).
- Skip pure refactors, tests, docs and CI (use `no-changelog`).
- Breaking (`breaking: true`): data, format or version consequences the user must act on.

## Release (maintainer's release chat, in the release-branch step)

1. `npm run changelog:release -- 1.2.0` in `web/`: adds `## [1.2.0] – date` (Highlights, then by type; breaking first; area prefix) to both changelogs and the JSON, deletes the notes. `-beta.N` versions change nothing. `--dry` previews, `--notes` prints the GitHub release text (German above, English below).
2. The files belong to the release commit. `release.yml` then builds the GitHub release text with `node scripts/changelog-notes.mjs <x.y.z>` (the `## [x.y.z]` sections of `CHANGELOG.de.md` above `CHANGELOG.md`) and fails with a clear message when a section is missing.
3. Dev-Preview release text: `node scripts/changelog-release.mjs --unreleased` (open notes, nothing deleted).

CI: `.github/workflows/change-note.yml` (PRs into `develop`; own workflow so labelling does not re-run the heavy CI) runs `check-changes.mjs --pr`.

## Dev-Preview and the app

Previews (Dev channel, `-beta`/`-dev` versions, `npm run dev`) read the open `.changes/` at build time as "Unveröffentlicht" (`virtual:changelog`, `scripts/lib/changelogBuild.ts`); stable builds only embed released versions. The list shows the running version, then older ones folded; text German or English (other languages show English). "Neu" mark: device-local (`_meta` keys `changelog.seen`, `changelog.hint`), no pop-up, switchable.

Both places that show notes (update banner `layout/UpdateBanner.tsx`, Settings → Über Nemo `pages/settings/ChangelogList.tsx`) render with `layout/ReleaseNotes.tsx`; the banner reads the release body via `core/changelog/notes.ts` (German block above `---`, English below; other languages read English; the Dev-Preview preamble lines starting with `>` are dropped).

"New" dot: `core/changelog/useNewChangelog.ts` (token = hash of the open notes in a preview, else the running version; seen tokens in `_meta` `changelog.seen`, switch `changelog.hint`) drives `layout/NewDot.tsx` at the Settings entry of the sidebar (wide and rail) and the status of "Über Nemo" in the settings list. It clears when the list was open and left, or a version was opened. No count, no pop-up.

Settings → Updates shows the history below the controls (`pages/settings/ChangelogHistory.tsx`: one card per version, newest first, all open, link to `CHANGELOG.md` for older ones); the per-version body is `pages/settings/VersionNotes.tsx`, shared with the folded list in "Über Nemo".

Per build (Dev-Preview): a note belongs to the build of the commit on `develop` that added its file (`scripts/lib/changesBuild.ts`: the oldest first-parent commit that added it, build = `git rev-list --count` of it = the number in `1.0.0-dev.<n>`). The preview release text (`changelog-release.mjs --unreleased`) has one `## Build <n>` section per build, newest first (German above `---`, English below), notes not yet committed under `## Unreleased`; the update banner and Settings → Updates list them that way and mark the installed build. Needs full git history: a shallow clone gives no attribution (one `Unreleased` block); the two build jobs of `dev-preview.yml` therefore check out with `fetch-depth: 0`. Notes of a released version are no longer split by build.

Every build number: `firstParentBuilds` (`scripts/lib/changesBuild.ts`) lists the number of each first-parent commit of `develop` (the numbers a preview can have; merge commits skip some), the preview text and the Updates page get a row for each (`## Build N`, an empty one where no note exists). The update banner shows every build since the installed one (it ends the list, marked), newest first, scrollable, nothing older; with no known installed build (not a `-dev.<n>` install) the newest 10 builds and a button for the rest. Settings → Updates shows 30 builds at first and 30 more per click.

Summary first (`core/changelog/summary.ts`, view `layout/ChangeSummary.tsx`): the banner and Settings → Updates open with one list over all builds since the last update instead of one heading per build. One line names the range ("Build 640 bis 687"); sections in the order breaking, highlights, added, changed, removed, security, fixed, performance; inside each, one group per area: active modules first, then app-wide areas, then modules that are off. Builds without a note (only internal work: those PRs carry `no-changelog`) fold into one line; three or more fixes (or three or more speed-ups; counted per area and kind) of one area fold into "N kleine Korrekturen". No extra note field is needed: "small" = `fixed`/`performance` without `highlight` or `breaking`. The banner shows the 3 most important points, the rest behind "mehr"; "Alle Builds anzeigen" opens the per-build list in both places. The range in Settings is "after the build that ran here before" (`core/changelog/lastBuild.ts`, `_meta` key `changelog.builds`, noted at start-up; without one, the newest 30 builds); in the banner it is "after the installed build". The banner reads the release text, so it maps the type headings back (`HEADING_KINDS`, kept in step with `HEADINGS` in `scripts/lib/changelogRelease.ts` by a test) and the area labels back to ids via the embedded `areas`. The Markdown formats (preview text, `CHANGELOG.md`, `CHANGELOG.de.md`) are unchanged: an older installed app reads the new text as before.
