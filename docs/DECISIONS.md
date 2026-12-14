# Decisions – Nemo

Index. Each area file holds one bullet per decision (**what** – why, with date or release; ≤0.2 = before 0.3.0), plus sources and rejected alternatives; nothing was dropped when the one-line list moved into the area files (2026-10-06). Add a decision as one bullet in its area file; a new area gets a file and a row here. Root rules: [CLAUDE.md](../CLAUDE.md) / [RULES.md](RULES.md); long design notes: [architecture.md](architecture.md).

| Area | File | Covers |
|---|---|---|
| Core: data, sync, AI | [decisions/core.md](decisions/core.md) | local-first, Dexie envelope + `createRepo`, money/dates, module isolation, local-only collections, LWW twice + `contract/`, `SyncAdapter`, E2E encryption, single-tenant server; AI never sees user data, three tiers, Zod-checked intents, provider router, vault/connector exclusion; deterministic seeds |
| Local model, AI writes, chat | [decisions/local-model.md](decisions/local-model.md) | rules → local model → cloud with preview, llama.cpp runtime behind a Cargo feature, models never bundled, chat module invisible to assistant/search/APIs |
| Training the local model | [decisions/local-model-training.md](decisions/local-model-training.md) | training ground: user examples in synced `_aiTraining`, picked by similarity into the stage-1 prompt, never to a cloud model; test run leave-one-out |
| AI off | [decisions/ai-off.md](decisions/ai-off.md) | one reversible master switch, deletes keys and caches, device or account scope |
| Native, distribution, releases, security | [decisions/distribution.md](decisions/distribution.md) | thin Tauri shell, `PlatformService` seam, portable exe + signed self-update, APK signing, bundle id never changes, OS keystore, Conventional Commits, tag or dispatch release, gitleaks + artifact audit, no Authenticode, Dev-Preview app + dev channel |
| Imports, local API, connectors, disk, setup, extension | [decisions/features.md](decisions/features.md) | preview-before-write, one import format per collection, local AI import API, MCP wrapper, Google OAuth, narrow `/v1/proxy`, `manifest.platforms`, disk scan/delete/block list, Tauri permissions, setup assistant, browser extension & vault bridge (native messaging, pairing, origin rule) |
| Modules 0.4–0.7 | [decisions/modules.md](decisions/modules.md) | merged and retired modules, tools, Notizzettel, Dieser PC, LWW-faithful app migrations, Listen, Unterlagen, Personen, Zeit |
| Tools (screenshot) | [decisions/tools.md](decisions/tools.md) | off by default, nothing stored or sent |
| UI, home screen, brand | [decisions/ui-brand.md](decisions/ui-brand.md) | home is not a module + widget per module, `PageContainer` + tokens, Design "Klar" / "Klar 2" tokens, widget types (red only for overdue), licence MIT, name Nemo with unchanged identifiers, `Nemo-*` release assets, logo v2 (tile fish in the accent token, NEMO pill), Android icons |
| Shell and navigation | [decisions/ui-shell.md](decisions/ui-shell.md) | navigation areas, favourites, one "+ Neu", settings categories and registry |
| Shared components | [decisions/ui-components.md](decisions/ui-components.md) | Klar 2 phase 3, `ItemRow`, sheets on phones, undo journal, shortcuts, fluid root size, grid heights and truncation |
| Focus and attention aids | [decisions/focus.md](decisions/focus.md) | one switch per aid, calm wording, notification centre instead of banners, doc budgets |
| Phone with one hand | [decisions/focus-phone.md](decisions/focus-phone.md) | Back closes the open thing first, keyboard fallback, thumb zone, step counts |
| Karten & Orte | [decisions/maps.md](decisions/maps.md) | Module, own tile map, nothing requested until the map is opened |
| Page data from the web | [decisions/web-page-data.md](decisions/web-page-data.md) | `fetchPublic` kinds (feed, page, image), proxy `?kind=`, plain-data page meta and reader text, no script into tabs |
| Weather line | [decisions/weather.md](decisions/weather.md) | Open-Meteo, a place chosen once, nothing sent without it |
| Weather scenes | [decisions/weather-scenes.md](decisions/weather-scenes.md) | the picture in the head: drawing as tokens and CSS, levels from the data, moon and sky events on the device |
| Readability | [decisions/readability.md](decisions/readability.md) | reading aid off by default, colour only with meaning, grouped lists, "Ruhig" mode |
| Supporter mode | [decisions/supporter.md](decisions/supporter.md) | cosmetic only, Ed25519 codes verified offline, status derived from the code, Cloudflare Worker issuer |
| Languages | [decisions/language.md](decisions/language.md) | English docs source with German `*.de.md` copies, brand claim per language, app UI in German and English (es/fr/pt-BR frozen) |
| Website | [decisions/website.md](decisions/website.md) | static `site/` (Astro), Cloudflare Pages from the repo, no tracking, release data at build time, tokens pinned to the app |
| Automations | [decisions/automation.md](decisions/automation.md) | rules as data, closed action list (no delete/send/pay), vault excluded, writes through the assistant contract + group undo, fixed ids, write hook + detectors, guards, calm notices |
| Chats and docs process | [decisions/meta.md](decisions/meta.md) | scribble (session folder + private repo, see meta), `chats:status` overlap check, stimulus budget and ratchet (blocking, signed approval) |
| Legal notices | [decisions/legal.md](decisions/legal.md) | placeholders instead of invented details, one-time notices at the place of use, generated + allowlisted licence list |
| Day and week planning | [decisions/plan.md](decisions/plan.md) | own module `planner` (`dataApi: false`), `contributions.plannable` with write-back, every open ToDo plannable (user dates = earliest, never pins), pure engine with stored deterministic assignments, no `aiSchema` (AI local-only in its own field), plan chips in the calendar, calm by construction, package 1 after identity-v3-frame |
