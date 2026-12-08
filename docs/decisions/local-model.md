# Local model for AI writes (PR B)

- **AI writes (PR A, 0.3): rules → local model → cloud, always via a preview the user confirms; actions per module (`aiSchema.actions`); the cloud sees schemas, never entries; the local model is optional and never bundled.**
- **Order:** rules (0 tokens) → local model (0 tokens, offline) → cloud only if allowed; every answer carries its stage.
- **Runtime:** llama.cpp through `llama-cpp-2` (MIT/Apache) in `crates/local-llm`. GBNF grammar per action set forces valid JSON; the system prefix is cached between requests. Cargo feature `local-llm` is off by default so normal CI/release do not compile it; separate CI job covers it. Release builds need the feature, cmake/LLVM (Windows) and for GPU the Vulkan SDK – a `release.yml` change, to be made only after the maintainer agrees.
- **GPU:** Vulkan + CPU (target GTX 1070 / Ryzen 5 7600X). CUDA is out: Pascal is dropped by current CUDA and it adds ~0.5 GB of DLLs.
- **Models:** open licences only (Apache-2.0, MIT). Not bundled; the catalogue is data (`catalogue.json`), downloads are locked until `revision` and `sha256` are pinned. The choice between candidates is the maintainer's, based on `npm run ai:eval` tables; first round and a preliminary recommendation (Qwen3 4B for Standard, Leicht open) in [features/local-model-eval.md](../features/local-model-eval.md).
- **Not in scope here:** Android (CPU "Leicht" profile is a proposal), PWA (no built-in model).
- **Size:** +4.9 MB Linux release exe with the feature (CPU build).
- **Dev-Preview builds with `local-llm-vulkan` too (2026-11-06):** measured warm cost ≈ +2 min on the Windows job (same commit: release 8:25 vs. preview 6:22); without it testers saw "built without" and could not try the model. Where a build lacks it, the UI names the case (browser, Android, test version, other build, CPU) via `core/ai/local/availability.ts`, and hints only send users to "Lokales Modell" when it can be downloaded there.

## Chat module (PR C)

- **Module `chat`** (`threads` + `messages`, synced like other data, so the optional E2E encryption applies). No `aiSchema`, no `searchable`, `dataApi: false`, id in `BLOCKED_MODULES`: chat text never reaches the assistant's query layer, search, data API or local API.
- **Engines per chat:** built-in local model (0 tokens, `stage: local`) or the router (`stage: cloud`, cost counted). Providers get an optional `history` (earlier turns); the entry pipeline does not use it.
- **Context from other modules is opt-in per chat** (default none, never the vault). The question is answered by the local rule parser (no model, no tokens), the text is capped at 2000 characters and shown in a dialog before it is sent; the stored message keeps what was attached.
- **Answers are one piece** for providers (no streaming yet); the local model streams. Markdown is rendered by a small own renderer (no HTML, links only http/https/mailto).
- **Not done:** proposals from inside a chat (the bar stays the place for writes), streaming for providers, token estimate before sending.

## Modules without `aiSchema` (planner, package 4)

- **A module without `aiSchema` may use the local stage with its own prompt and grammar (2026-11-06):** the entry pipeline (`stage.ts`, prompt `v1.ts`, `aiModules()`/`writableModules`) stays the one route for modules with a schema; a module that must stay invisible to the cloud, the search and the chat (changed 2026-12-07: chat context by per-chat opt-in, see plan-contract) (the planner, `decisions/plan.md`) may still ask the built-in model directly – new files under `core/ai/local/prompts/` only (`plan.ts`), the same catalogue, prefs, `ensureLoaded`, `localStageReady()` and chat templates, the platform seam `getPlatform().localModel.generate` as the only way to the model, its own GBNF grammar with every repetition bounded, and the same gate `(await isAiOn()) && localStageReady()`. Nothing of it may touch `core/ai/{scope,assistant}.ts` or `core/ai/write/*`, and such a module never gets a cloud stage: without a schema the cloud cannot even name it (`privacy.test.ts` pins 3 and 4).

## Chat playground (profiles, LoRA)

- **Personal profiles for the built-in model (2026-12-08):** a profile (base model, instructions, examples, parameters, module data preset) is a different way to build the local prompt, no training; PC only, bound to the local engine (never the router), no Android runtime – the phone keeps online models. Builds on the model management (#1396); P1 runtime parameters in #1399. LoRA training (stage 2) is not decided: repeat the prototype on the maintainer's PC with real examples first. Profiles stay on the device (decided 2026-12-08): `chat_profile` is a local collection (`local: true`, repo `{ local: true }`), so it is neither synced nor in the JSON backup; a profile file export/import is a later option, not decided. Concept, feasibility, numbers: [features/chat-playground.md](../features/chat-playground.md).
- **Sampling parameters in the runtime (P1, 2026-12-08):** left out means greedy, exactly today's answer; the entry pipeline and the planner never pass them (pinned in `stage.test.ts`, `localStage.test.ts`), and out-of-range values are refused (`params: <name> out of range`), never clamped. Ranges: `temperature` 0 or 0.01–2 (sampling only above 0), `topP` (0, 1], `repeatPenalty` 1–2 (also when greedy; only the last 64 generated tokens count, not the prompt as in llama.cpp's server), `seed` 0 to 2³²−2. The grammar stays first in the chain, so it still decides what can come out; `samplingError()` in `core/platform/localModel.ts` mirrors the Rust check. A preset that promises today's answer ("Genau") sends no `sampling` at all, not even a repeat penalty.

## Models page (2026-12-08, `feat/models-hub`)

- **Own page, not a dialog over the chat:** the comparison needs width, the download consent would be a dialog in a dialog, and a running download stays visible while you move around. One component, mounted twice: `/models` (core) and `/chat/models` (the chat supplies `onUse`).
- **Model per chat = thread field `localModel`** (catalogue id, not a file, so it survives sync). Not installed on this device: the device default answers. Choosing for a chat never changes the device default, which keeps driving the entry stage.
- **Device fit:** rules in `core/ai/local/fit.ts`. `german` in the catalogue is an estimate from the model cards until measured. Speed is "estimated" until a real answer stored tokens/second for that file on this device (`recordLocalSpeed`); `promptCache` comes from the eval table.
- **Downloads:** pause = cancel that keeps the `.part`; the shell refuses with `no-space` below remaining + 200 MiB; still one download at a time.
- **Not in this package:** compare + trial question, catalogue extension + own GGUF file, Android runtime (the built-in model is not built for Android; the page lists light models read-only there).

## Compare and trial question (2026-12-08, `feat/models-compare`)

- **Pick on the cards, compare in a view of the same page:** a "Vergleichen" box on every card and Ollama row, at most 3 (three columns still fit a laptop); the bar under the tabs opens the view from 2 on. No own route: the choice is page state and the back step is one button.
- **Trial question one model after another** (`pages/models/compare.ts` `runTrial`): built-in models through `withLocalModel` (one runtime, one loaded model; the next loads only after the answer), Ollama models through their provider entry. Not installed = skipped, abort = the rest never start, leaving the page aborts. 256 tokens, a short system line in the UI language; time = whole wait incl. load, speed = the shell's generate time (Ollama: over the whole wait). A built-in answer also records the measured speed.
- **"Finden" thinned:** filters fold under one summary that counts the active ones; the "Deutsch" help icon moved from every card to one line above the list.
- **Settings → Lokales Modell** keeps status, next step, switches, folder and test; the model list there is gone (the models page is the one list).
- **`withLocalModel(file, run, signal)`:** a section cancelled while it waited loads nothing. Mail's built-in path runs load + generate in that section too (`builtinSection`); the planner's field (`modules/planner/localStage.ts`) too, since 2026-12-08 (`fix/planner-local-section`). No caller uses `ensureLoaded` + `generate` on its own any more.
