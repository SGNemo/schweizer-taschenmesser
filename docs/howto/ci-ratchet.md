# CI – stimulus ratchet (warning only)

Part of [CI and Dev-Preview](ci.md). Switch and budget: [ci-stimulus-budget.md](ci-stimulus-budget.md).

`web/scripts/ratchet.mjs` compares merge base and head of a PR and flags changes that loosen a guard: a raised value in `e2e/stimulus-budget.json` or `scripts/baselines/*.json`, fewer seed rows, a changed `web/package.json` beyond `version` and plain ranges, any workflow, protected config, guard script or guard spec. It never blocks: off by default, with `STIMULUS_CHECK=warn` it prints the hit table and a `::warning`. No label, signature or approval comment is needed or checked; `RATCHET_PUBLIC_KEY`, `stimulus-raise` and `nemo-merge` rule 7 are leftovers that do nothing now. If a hit is on purpose, say so in the PR text.
