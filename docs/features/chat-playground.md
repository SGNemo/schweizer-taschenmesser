# Chat playground: a personal version of a local model

Status: **stage 1 decided, waits for the new model management; stage 2 open** (2026-12-08). Nothing is built. Stage 1 = profile without training; stage 2 = LoRA training on a PC with a graphics card.

## Stage 1 – profile without training (concept)

**What a profile is.** New collection `chat_profile` in the chat module: name, base model (catalogue id), instructions, examples (`question` + `answer`: "this is how I want answers"), parameters, module data preset (module ids + options of the existing per-chat context). Threads get `profileId?`. Shape change → `manifest.version` 6, `db:bump`. The chat module keeps no `aiSchema`, no `searchable`, `dataApi: false`. Profiles are user entries: never in diagnostics or bug reports (negative-list test in P2).

**Open – sync.** "Stays on the device" and "synced like chat data" contradict each other. Recommendation: profiles are not synced in stage 1 (the phone cannot run them). The repo has no non-synced collection yet, so this needs a small mechanism in the sync layer (hotspot, own review) – or profiles sync like chats and the UI says so. The maintainer decides.

**How it reaches the model.** A profile only changes how the local prompt is built: its instructions take the place of the thread's `systemPrompt` in `systemOf` (`modules/chat/engine.ts`), the examples go in as turns before the history (`core/ai/local/prompts/chat.ts`), parameters go with the generate request. `fitTurns` drops the oldest turns first, so examples must be kept out of it: examples are never trimmed, they get a fixed budget (proposal: 2500 of the 7000 characters), the history gets the rest. The form shows the used budget; examples beyond it are marked "wird nicht mitgeschickt", a calm hint, saving stays possible. Fixed examples keep the prompt prefix stable, so the KV cache reuses it – except on the Qwen3.5 models (hybrid, `engine.rs` clears the whole cache on a mismatch): there the examples are evaluated again on every turn.

**Parameters need a small runtime change.** `crates/local-llm` samples greedily and exposes only `max_tokens`. Stage 1 adds optional `temperature`, `top_p`, `repeat_penalty`, seed to `GenerateRequest`, `llm_generate`, `LocalGenerateRequest`; absent = greedy as today, so the entry pipeline and its grammars do not change. UI: three presets as `Segmented` – "Genau" (default, today's behaviour: same question, same answer), "Ausgewogen", "Frei" – each with one plain help line; numbers only under `AdvancedFields`. No new slider component.

**Data from modules.** Reuses `contextModules`/`contextOptions` and the preview dialog; the profile only presets the choice for new chats. `CHAT_CONTEXT_NEVER = ['accounts']` stays; the vault is never offered.

**Local only (decided 2026-12-08).** A thread with a profile runs on the built-in model and nowhere else: its engine choice is locked (changing it starts a new chat without the profile); regenerate, retry, title and "new chat with summary" keep `profileId` and stay local; a device or build without the runtime shows the thread read-only with a note ("Profile laufen in der PC-App") and never falls back to an online model. `privacy.test.ts` pins each of these paths.

**Playground.** Route `/chat/playground` (`?profile=<id>`). `SplitView` from 1200 px: left the profile form, right the try-out (question, streamed answer in a live region, time and tokens). Narrower: two tabs "Einstellen" / "Ausprobieren". One primary action per pane: "Ausprobieren" on the right, "Speichern" on the left; "Im Chat verwenden" appears after saving. Changes apply to the next try without saving. The screen says what a profile is: "Ein Profil ändert Ton und Form der Antworten, nicht das Wissen des Modells."

- **Comparison** ("Mit Basismodell vergleichen", off by default): the profile answers first, then the base model; the waiting side shows "Wartet …", "Abbrechen" stops both. One model in memory, same file, no reload. Below 1200 px the answers stack, with text headings "Profil" / "Basismodell".
- **States:** no local model yet → one step "Modell laden" (to the model management); model loading → progress in the try-out, form stays usable; base model of the profile not on this PC → name it and offer the download there; browser/phone → note as above, no form.
- **From a chat answer:** "Als Beispiel übernehmen" opens the pair for editing before it is stored (hint when the answer used attached module data: the example keeps that text). Target = the chat's profile, otherwise a picker with the last used profile preselected. Undo toast. These pairs are also the data stage 2 would need.
- Detailed copy, keyboard order and touch targets: design critique and UX copy pass when the screen is built.

**Choosing it like a model.** The engine choice of a chat lists the profiles below the local model. Today the local model is one per device (`prefs.file`); a profile with another base model must load that file first. This belongs to the new model management (parallel chat) – stage 1 builds on it and does not touch catalogue or download.

**Android (decided 2026-12-08).** No runtime there (`Cargo.toml` target gate; `decisions/local-model.md`). The phone keeps using an online model through the provider key; profiles are not offered as an engine. No Android runtime planned.

**Packages.** P1 runtime parameters (Rust + seam). P2 profile data, engine, locked choice in the chat, privacy and diagnostics tests. P3 playground UI with comparison. All stage 1 code waits until the new model management is merged.

## Stage 2 – LoRA training (feasibility)

Sources read 2026-12-08, linked at the end; estimates are marked.

- **Tools on Windows.** Mature: PyTorch (CUDA) + transformers + PEFT; bitsandbytes ships official Windows wheels [1]. Unsloth [2] and LLaMA-Factory [3] run on Windows but are larger stacks (Unsloth's UI is AGPL). llama.cpp's own `llama-finetune` is a full fine-tune, work in progress, 24 GB for a 1B model [4] – not usable. A fork (Tether `qvac-fabric-llm.cpp`, Apache-2.0) trains LoRA natively on Vulkan/CUDA without Python [5]; not upstream, Windows training unproven. Pure Rust: not realistic (estimate).
- **Into or beside the app.** Training cannot live in `crates/local-llm`. Realistic: an optional component beside the app, fetched on demand – a pinned Python environment in the data folder, estimated 6–8 GB, plus the unquantised base weights (1–8 GB). Then `convert_lora_to_gguf.py` [6] → adapter GGUF → loaded through `llama-cpp-2` (`lora_adapter_init` / `lora_adapter_set` [7]; our pinned 0.1.158 not checked directly).
- **Duration and memory.** Estimates, no published benchmark: 0.5–0.8B: 2–5 min, 2–4 GB VRAM; 1.5–2B: 5–15 min, 4–7 GB; 4B: 15–40 min, 6–12 GB on an RTX 4070 (12 GB). The maintainer's current GTX 1070 (8 GB, Pascal): float32 only, 0.8B–1.7B fit, 4B needs 4-bit loading; recent PyTorch CUDA builds reportedly drop Pascal (not verified), which would pin an older PyTorch. Adapter 20–70 MB. The app's own model must be unloaded first.
- **Licences.** All catalogue models are Apache-2.0 or MIT; training and private adapters are allowed, base weights are ungated. Gemma-terms and Llama models stay out.
- **Risks.** (1) A multi-GB Python/CUDA environment on consumer Windows: driver mismatch, antivirus, long or non-ASCII paths, VRAM shared with other programs (silent fallback to system memory, about 10× slower). (2) The adapter memorises private text [9]: adapters and released training data stay in the data folder, never sync, never go into backups, exports or diagnostics unencrypted. (3) Deleting an example or profile does not remove it from a trained adapter – the adapter must be deleted or retrained. (4) Supply chain of the fetched toolchain: pinned versions with hashes, official indexes only, safetensors only, no remote code, an update policy. (5) Small gain with few examples: per-user LoRA vs retrieval on LaMP finds examples in the prompt ahead for users with little data [8]. (6) Effort: estimated 3–5 weeks (provisioning, job runner with progress/cancel/resume, VRAM hand-over, conversion, automatic before/after check, storage and deletion rules, UI); loading an adapter alone 2–4 days.

## Prototype (throwaway, outside the app)

Script, data and full numbers: [chat-playground-prototype/](chat-playground-prototype/README.md). Qwen3.5 0.8B (catalogue `qwen3.5-0.8b`), 120 synthetic German question/answer pairs in one checkable personal style, 30 held-out test questions, 15 neutral control questions. CPU only, one run, one seed.

| Variant                                                                    | all five style rules | NLL per token (lower = closer to the reference answers) | control questions right | "Nächster Schritt" leaked into control answers | prompt tokens |
| -------------------------------------------------------------------------- | -------------------- | ------------------------------------------------------- | ----------------------- | ---------------------------------------------- | ------------- |
| A base model                                                               | 0 %                  | 3.44                                                    | 11/15                   | 0/15                                           | 27            |
| B stage 1 as specified: rules + 6 fixed examples                           | 70 %                 | 2.62                                                    | 8/15                    | 1/15                                           | 602           |
| B2 stage 1 + retrieval (not in the concept): rules + ~26 matching examples | 80 %                 | 2.34                                                    | 9/15                    | 2/15                                           | 2042          |
| C LoRA                                                                     | 97 %                 | 2.37                                                    | 8/15                    | 7/15                                           | 27            |
| D LoRA + rules                                                             | 93 %                 | 2.46                                                    | 9/15                    | 13/15                                          | 172           |

Training: 7 min on 4 CPU cores, 10.5 GB RAM, adapter 20.5 MB (f16 GGUF). The path works end to end: adapter converted and applied to the catalogue's Q4_K_M file in llama.cpp, style held in 5/5 answers (0/5 without). Memorisation probe: 1 of 10 training answers completed near-verbatim.

**Reading.** LoRA holds the checkable style rules more reliably (97 % vs 70–80 %) with a short prompt, so the context stays free for history. By NLL, stage 1 with retrieval is level with LoRA; stage 1 as specified is behind both. LoRA over-applies the style where it does not belong (7/15 vs 1–2/15) and does not make the model know more: facts are as shaky as before in every variant. Speed was not measured cleanly (other load during the run) and is left out. Limits: synthetic data in an easy-to-learn style, the smallest model, one run, 30 single-turn questions, not real data, no graphics card, not the 4B standard model (which follows instructions better, so stage 1 is likely closer there – not measured).

## Decision table

| Stage                        | Benefit                                                                                      | Effort                                     | Risk                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------- |
| 1 Profile + playground (PC)  | high: personal tone, examples, module data; usable as soon as it is built; collects examples | medium: 3 packages                         | low: one runtime change, privacy rules unchanged                             |
| 2 LoRA training (PC, NVIDIA) | medium: steadier style with a short prompt                                                   | high: 3–5 weeks, optional 6–8 GB component | high: fragile environment, memorised private text, style applied too broadly |

**Decision (2026-12-08).** Stage 1 on the PC is built once the model management is merged; profiles run on the local model only; no Android runtime. Open: profile sync (see above). Stage 2 is not decided: repeat the prototype on the maintainer's PC (GTX 1070 now, RTX 4070 later) with real examples collected through stage 1. Recorded in [decisions/local-model.md](../decisions/local-model.md).

Sources: [1] <https://pypi.org/project/bitsandbytes/> · [2] <https://github.com/unslothai/unsloth> · [3] <https://github.com/hiyouga/LLaMA-Factory> · [4] <https://github.com/ggml-org/llama.cpp/tree/master/examples/training> · [5] <https://github.com/tetherto/qvac-fabric-llm.cpp> · [6] <https://github.com/ggml-org/llama.cpp/blob/master/convert_lora_to_gguf.py> · [7] <https://github.com/utilityai/llama-cpp-rs/blob/main/llama-cpp-2/src/model.rs> · [8] <https://arxiv.org/abs/2409.09510> (abstract only) · [9] <https://arxiv.org/abs/2506.20856> (abstract only)
