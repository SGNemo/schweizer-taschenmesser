---
saved-at: 2026-12-07T14:59:12Z
saved-at-sha: a202beb23
saved-at-branch: feat/browser-speed-start
saved-from-cwd: /home/user/schweizer-taschenmesser
---

# Handoff: browser module, speed (A) and usability (B)

**Pick up:** finish the branch `feat/browser-speed-start` and open the PR against `develop` (do not merge). The code of both parts is on the branch and green; what is left is tests, final design critique, review, docs, change note, PR.

**Read first:** `.claude/handoff/browser/RESULTS.md` (cause, before/after numbers, design decisions, open points, the remaining steps in order). Numbers for the PR and the perf report come from there and from `before.summary.json` / `after.summary.json` (47 KB each: Grep or Read with `limit`).

**Delete this folder** (`.claude/handoff/`) in one commit before the PR is opened; nothing in it belongs into `develop`. Move what should stay (the flood test, the numbers) to its real place first.

**Constraints (decided by the maintainer, do not relitigate):**
- Roles: the main model only analyses, designs and evaluates and edits no files; measurements and code go to Opus subagents, tests and the change note to Sonnet subagents; briefs short, with file paths.
- Do not touch: app frame (`web/src/layout`), resize/placement logic, other modules, shared `web/src/ui`, Rust.
- Chosen design: side panel beside the page (variant 2), not a popover. Preview pictures stay opt-in (setting default off).
- Skills still owed, in this order: `design:design-critique` on the result, `review loop` before the PR, `nemo-note` (change note), `nemo-done`, `full stop` at the end.
- No pictures in the code branch (`docs/howto/pr-screenshots.md`); regenerate them with `browser/shots.mjs`.

**State expectations:** no PR exists yet; the branch is pushed; `develop` has not been merged in (merge it once, right before the PR). A stop hook demands a clean tree: have subagents commit and push in verified steps.

**Open questions for the maintainer** (bundle them, each with the recommendation from RESULTS.md): native request filter needs a Windows measurement; preview pictures default on or off; the hint "Kein vollwertiger Browser" now only on the start view; history tombstones purged after 10 minutes.
