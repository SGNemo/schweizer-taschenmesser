# PC optimieren – real optimising for work and gaming, with a price tag and a way back

Brief (maintainer, 2026-11-29): "PC optimieren hat nicht genug zum wirklichen Optimieren." The PC is for work and gaming. Design round only – **nothing here is product code.** Module "Dieser PC" (`disk`, crate `web/src-tauri/crates/pc-tune`); rule [rules/disk-pc-care.md](../../rules/disk-pc-care.md), earlier round [disk-deep](../disk-deep/PLAN.md).

**State: concept ready, packages not started.** The maintainer answered the stop on 2026-11-29 with "ok": way a plus guided steps, groups 1 → 2 → 3, profile "Spielen" only (+ "Akku" on laptops). Next: package 1 ([PACKAGES](PACKAGES.md)).

| File | What |
| --- | --- |
| [ANALYSIS](ANALYSIS.md) | what "Dieser PC" can do today, why it feels like little, what the app can measure itself |
| [CATALOG](CATALOG.md) | every measure: effect with source, risk, way back, admin, today, action (write / jump / read / explain / never); placebo list; sources |
| [DECISION-RIGHTS](DECISION-RIGHTS.md) | three ways for administrator rights, attack surface, effort, release dependency, recommendation |
| [PROPOSAL](PROPOSAL.md) | the record of the stop: the page, profiles, the three questions |
| `mockups/` | pages `p2-*`, `render.mjs` (pictures go to `web/.screens/pc-optimize/`, never into the repo) |
| [CONCEPT](CONCEPT.md) | binding: boundaries, the tab, every measure exactly, the profile, guided steps, edge cases |
| [COPY](COPY.md), [A11Y](A11Y.md) | every word (de, en); roles, keys, contrast, targets, tests |
| `handoff/` | `00-common` first, then one per package |
| [PACKAGES](PACKAGES.md) | order, the prompts, "As built" |
