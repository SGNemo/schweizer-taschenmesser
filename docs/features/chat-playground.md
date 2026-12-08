# Chat playground: a personal version of a local model

Status: **concept, decision open** (2026-12-08). Nothing is built. Stage 1 = profile without training; stage 2 = LoRA training on a PC with a graphics card. Everything stays on the device.

## Stage 1 – profile without training (concept)

**What a profile is.** New collection `chat_profile` in the chat module: name, base model (catalogue id), instructions, examples (`question` + `answer` pairs: "this is how I want answers"), parameters, knowledge (module ids + options, the existing per-chat context mechanism). Synced like the other chat data (optional E2E applies). Threads get `profileId?`. Shape change → `manifest.version` 6, `db:bump`. The chat module keeps no `aiSchema`, no `searchable`, `dataApi: false`.

**How it reaches the model.** A profile is only a different way to build the local prompt: `systemOf` (`modules/chat/engine.ts`) adds the instructions, the examples go in as turns before the history (`core/ai/local/prompts/chat.ts`), parameters go with the generate request. Fixed examples keep the prompt prefix stable, so the KV cache reuses it after the first turn. Examples share the 7000-character prompt cap with the history; the playground shows how much room they take.

**Parameters need a small runtime change.** `crates/local-llm` samples greedily and exposes nothing but `max_tokens`. Stage 1 adds optional `temperature`, `top_p`, `repeat_penalty` (and seed) to `GenerateRequest`, `llm_generate` and `LocalGenerateRequest`; absent = greedy as today, so the entry pipeline and its grammars do not change. UI: three presets (Genau / Ausgewogen / Frei) as `Segmented`, numbers under `AdvancedFields`; no new slider component.

**Knowledge from modules.** Reuses `contextModules`/`contextOptions` and the preview dialog; the profile only presets the choice for new chats. `CHAT_CONTEXT_NEVER = ['accounts']` stays; the vault is never offered.

**Local only.** A profile is bound to the built-in model. Instructions, examples and attached knowledge never go to a cloud provider; a test in `privacy.test.ts` pins that a thread with a profile cannot run on the router.

**Playground.** Route `/chat/playground` (`?profile=<id>`). `SplitView` from 1200 px: left the profile form, right the try-out (question, streamed answer, time and tokens). Narrower windows and phones: two tabs "Einstellen" / "Ausprobieren". Changes apply to the next try without saving. Switch "Mit Basismodell vergleichen": the same question runs twice, one after the other (one model in memory, same base file, no reload), shown side by side. "Speichern", then "Im Chat verwenden". In a chat answer: "Als Beispiel übernehmen" adds the pair to a profile – this also builds the data stage 2 would need.

**Choosing it like a model.** The engine choice of a chat lists the profiles below the local model. Today the local model is one per device (`prefs.file`); a profile with another base model must load that file first. This belongs to the new model management (parallel chat) – stage 1 builds on it and does not touch catalogue or download.

**Android: not possible today.** The local runtime is excluded from Android builds (`Cargo.toml` target gate; `decisions/local-model.md`: "not in scope"). Profiles would sync to the phone and could be edited there, but not run. Running them needs an Android runtime (llama.cpp via NDK, CPU, light profile) – a package of its own with its own decision.

**Packages.** P1 runtime parameters (Rust + seam). P2 profile data, engine, choice in the chat, privacy test. P3 playground UI with comparison. P4 (optional, separate decision) Android runtime.

## Stage 2 – LoRA training (feasibility)

Sources checked 2026-12-08; unverified points are marked.

- **Tools on Windows.** Mature: PyTorch (CUDA) + transformers + PEFT; bitsandbytes ships official Windows wheels. Unsloth and LLaMA-Factory run on Windows but are larger stacks (Unsloth's UI is AGPL). llama.cpp's own `llama-finetune` is back but is a full fine-tune, work in progress, 24 GB for a 1B model – not usable. A fork (Tether `qvac-fabric-llm.cpp`, Apache-2.0) trains LoRA natively on Vulkan/CUDA without Python; not upstream, Windows training unproven. Pure Rust (candle, burn): not realistic.
- **Into or beside the app.** Training cannot live in `crates/local-llm`. Realistic: an optional component beside the app, fetched on demand – a pinned Python environment (uv) in the data folder, estimated 6–8 GB on disk (not verified against the PyTorch index), plus the unquantised base weights (1–8 GB) in addition to the GGUF. Then `convert_lora_to_gguf.py` → adapter GGUF → loaded in `local-llm` through `llama-cpp-2` (`lora_adapter_init` / `lora_adapter_set`; present in the crate's main branch and older versions, our pinned 0.1.158 not checked directly). Downloading on the user's machine avoids redistributing NVIDIA runtime files.
- **Duration and memory (RTX 4070, 12 GB).** Estimates, no published benchmark for this card: 0.5–0.8B: 2–5 min, 2–4 GB VRAM; 1.5–2B: 5–15 min, 4–7 GB; 4B: 15–40 min, 6–12 GB (4-bit advisable). Adapter 20–70 MB. The app's own model must be unloaded first.
- **Licences.** All catalogue models are Apache-2.0 or MIT; training and private adapters are allowed, base weights are ungated. Gemma-terms and Llama models stay out as before.
- **Risks.** (1) A multi-GB Python/CUDA environment on consumer Windows: driver mismatch, antivirus, long or non-ASCII paths, VRAM shared with other programs (Windows silently falls back to system memory, about 10× slower). (2) The adapter memorises private text; it is a private file and must be kept out of diagnostics and treated like the chat data. (3) Small gain with few examples: published comparisons (LaMP, per-user LoRA vs retrieval) find examples in the prompt ahead of LoRA for users with little data. (4) Effort: estimated 3–5 weeks for provisioning, job runner (progress, cancel, resume), VRAM hand-over, conversion, an automatic before/after check, UI; loading an adapter alone 2–4 days.

## Prototype (throwaway, outside the app)

Qwen3.5 0.8B (catalogue `qwen3.5-0.8b`), 120 synthetic German question/answer pairs in one checkable personal style (five rules), 30 held-out test questions, 15 neutral control questions. CPU only (the sandbox has no graphics card), one run, one seed.

| Variant                                             | all five style rules | control questions right | style forced onto control answers | speed (tokens/s) | prompt tokens |
| --------------------------------------------------- | -------------------- | ----------------------- | --------------------------------- | ---------------- | ------------- |
| A base model                                        | 0 %                  | 11/15                   | 0/15                              | 6.9              | 27            |
| B stage 1: rules + 6 fixed examples                 | 70 %                 | 8/15                    | 1/15                              | 5.0              | 602           |
| B2 stage 1: rules + matching examples up to the cap | 80 %                 | 9/15                    | 2/15                              | 2.3              | 2042          |
| C LoRA                                              | 97 %                 | 8/15                    | 7/15                              | 12.5             | 27            |
| D LoRA + rules                                      | 93 %                 | 9/15                    | 13/15                             | 11.6             | 172           |

Training: 7 min on 4 CPU cores, 10.5 GB RAM, adapter 20.5 MB (f16 GGUF). The full path works: adapter converted and applied to the catalogue's Q4_K_M file in llama.cpp, style held in 5/5 answers (0/5 without). Memorisation probe: 1 of 10 training answers completed near-verbatim.

**Reading.** LoRA holds the style more reliably (97 % vs 70–80 %) and is faster because it needs no examples in the prompt. It also over-applies the style to questions where it does not belong (7/15 vs 1–2/15), and it does not make the model know more: facts are as shaky as before in every variant. Limits: synthetic data in an easy-to-learn style, the smallest model, one run, 30 questions, not the user's real data, not the RTX 4070, not the 4B standard model (which follows instructions better, so stage 1 is likely closer there – not measured).

## Decision table

| Stage                        | Benefit                                                                         | Effort                                     | Risk                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------- |
| 1 Profile + playground (PC)  | high: personal tone, examples, knowledge; immediately usable; collects examples | medium: 3 packages                         | low: one runtime change, privacy rules unchanged                             |
| 1b Android runtime           | profiles usable on the phone                                                    | high: own package                          | medium: memory and speed on phones unknown                                   |
| 2 LoRA training (PC, NVIDIA) | medium: steadier style, faster answers, free context                            | high: 3–5 weeks, optional 6–8 GB component | high: fragile environment, memorised private text, style applied too broadly |

**Recommendation.** Build stage 1 on the PC. Do not decide stage 2 from this run: the gain is real for style but was measured on synthetic data with the smallest model. Repeat the prototype on the RTX 4070 with real examples collected through stage 1 and with the 4B model; decide then.
