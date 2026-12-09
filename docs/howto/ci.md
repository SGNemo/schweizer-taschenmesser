# CI and Dev-Preview

CI jobs, caches, sharding; rolling Dev-Preview build. Index: [HOW-TO](../HOW-TO.md). Commands run in `web/` unless stated.

- [ci-layout](ci-layout.md) – "CI layout, caches and sharding": which checks run when, concurrency, small packages, Dev-Preview build/publish stages (which jobs gate the publish), Windows release cache, jobs side by side, doc-only changes, shards, caches, cache problems, timeouts, timings; "Bundle budget (blocking on pull requests)"
- [ci-stimulus-budget](ci-stimulus-budget.md) – stimulus budget (warning only, off by default): the switch `STIMULUS_CHECK`, what is measured, bands, changing a budget; [ci-ratchet](ci-ratchet.md): the guard-loosening check, same switch
- [ci-dev-preview](ci-dev-preview.md) – "Dev-Preview": what, never lost, files, version, install, dev channel, back to stable, manual trigger, cleanup
