# Hand-off M – close the round

After packages 1–3 are merged.

0. Branch `feat/pc-optimize-verified-reads` (product code changes: change note in `.changes/`, `cargo test -p pc-tune -p system-info`, `npm test`).
1. Collect the hand-test results (MANUAL-TESTS `PO-*`) that the maintainer reported; add the passing rows to `VERIFIED_READS` (one line each, with the test id in a comment) – that is the only code change, with its own test.
2. Count clicks "ready for gaming" before/after (FOCUS item 8) and put the numbers in the PR.
3. Decisions: one bullet per decision in `docs/decisions/features-disk.md` (tab merge, Befund rules, profile as one journal entry with a `profile` tag, gated reads, no WMI).
4. `docs/rules/disk-pc-care.md`: only if a package changed what the rule states (it should not); otherwise untouched.
5. STATUS (own `docs(status)` PR): the round as one line under "Abgeschlossene Runden".
6. Delete the working documents that served only this round (`PROPOSAL.md`, `handoff/`, `PACKAGES.md` prompts, `mockups/`), keep `README.md`, `CATALOG.md`, `CONCEPT.md`, `COPY.md`, `A11Y.md`, `DECISION-RIGHTS.md` (DOCS-GUIDE "Finished working documents").
