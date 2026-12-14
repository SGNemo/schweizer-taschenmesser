# Local model measurements (first round, 2026-10-05/06)

Question: which open model should be the built-in stage 1 ("Standard" profile)? Measured with `npm run ai:eval -- --bin <llm-batch> --models <id>=<file>` ([howto/ai-actions.md](../howto/ai-actions.md)): prompt v1, grammar-forced JSON, tuning set `tests/ai/eval-set.json`, first 40 inputs (0.8B: 60), CPU only (4 cores of a sandbox, no GPU). Absolute times are therefore much worse than on a desktop with GPU; compare models with each other, not with the stopwatch.

| Model (Q4_K_M) | exact | module+action right | wrong | invalid JSON | median / p95 per input | prompt cache | peak RAM | download |
|---|---|---|---|---|---|---|---|---|
| Qwen3.5 4B | 77.5 % | 85.0 % | 12.5 % | 1 | 79 s / 142 s | no | 4.3 GB | 2.55 GB |
| Qwen3 4B | 67.5 % | 87.5 % | 12.5 % | 0 | 12 s / 34 s | yes | 4.7 GB | 2.33 GB |
| Phi-4 mini | 57.5 % | 80.0 % | 17.5 % | 1 | 10 s / 41 s | yes | 4.3 GB | 2.32 GB |
| Qwen3.5 2B | 52.5 % | 82.5 % | 12.5 % | 2 | 34 s / 36 s | no | 2.0 GB | 1.19 GB |
| Qwen3.5 0.8B | 48.3 % | 75.0 % | 25.0 % | 0 | 19 s / 26 s | no | 1.0 GB | 0.50 GB |

## What the numbers say
- **Qwen3.5 models cannot reuse the prompt cache** (recurrent layers): every request reads the whole ~2k-token prompt again. On CPU that is 30–80 s; on a GPU it is seconds, but the difference stays. Qwen3 and Phi-4 mini keep the cache (first request ~68 s cold, then ~12 s).
- **Most errors are in the fields, not in the choice of module/action:** Qwen3 4B gets module+action right in 87.5 % but the whole op exactly right in 67.5 %. The rule stage (94 %+ on the same kind of sentences) stays the main path; the model only sees what rules cannot read.
- **No model is good enough as "Leicht" (≤ 2B)** with prompt v1: 0.8B has 25 % wrong module/action, 2B 52.5 % exact.
- **Two readings (top-2):** a second pass with the first answer's module/action forbidden (`--top2`, `core/ai/local/top2.ts`) raised module+action right from 87.5 % to 90.0 % (one input of 40) and did not change exact. Asking for two answers in one reply fails: the model leaves the second empty (39 of 40). So "show two suggestions" would mostly help when the module is ambiguous, not for wrong fields. Not built into the app.

## Preliminary recommendation (the maintainer decides)
- **Standard:** Qwen3 4B – best speed with a working cache, accuracy close to Qwen3.5 4B. Qwen3.5 4B is more accurate (77.5 %) but slow without the cache; worth re-measuring on the GTX 1070 (Vulkan) before deciding.
- **Leicht:** open. Candidates for the next step: a prompt/grammar tuned for small models, or a small model fine-tuned on Nemo's own action schema (LoRA on Qwen3 0.6B/1.7B, training data generated from the rule parser and the module `examples`, held-out set kept separate).
- Re-run on the real hardware (`--gpu-layers 99`, all 154 inputs, plus `eval-heldout.json` / `eval-blind.json` once the harness takes a set argument) before any model is marked recommended.

## Limits of this round
40 inputs per model, one run each (± ~8 points of noise), tuning set only, CPU only. Treat differences below ~10 points as a tie.

## Android, light profile (package 4, step 1, 2026-12-08)

Question: does `crates/local-llm` (llama.cpp, CPU, no Vulkan) carry the "Leicht" profile on a phone, and what does it cost? The cloud sandbox has no Android NDK (`dl.google.com` blocked), no KVM (no emulator) and no device, so the build was measured for `aarch64-unknown-linux-gnu` (same ISA and NEON kernels as `aarch64-linux-android`), run once under qemu as a function check, and timed natively on the sandbox CPU as a stand-in. **Phone numbers are not measured yet.**

| What | Value | How |
|---|---|---|
| Rust + llama.cpp build, cold, 4 cores | 2 min 53 s (user 9 min 36 s) | `cargo build --release --target aarch64-unknown-linux-gnu --bin llm-batch` |
| CI job "Android APK builds" today | 6 min 12 s (APK step 4 min 47 s, warm cache) | run 48070052625 |
| CI job with the model (estimate) | +2–3 min cold, ≈ +1 min warm | cold build above; desktop Dev-Preview measured +2 min warm |
| Code size, aarch64, stripped | 4.6 MB (gzip -9: 2.0 MB), incl. ~1 MB serde/ureq/rustls the app already has | `llm-batch` |
| APK size today | 20.6 MB (v0.3.1, aarch64 + armv7) | release asset |
| APK size with the model (estimate) | +3.5–4.5 MB per ABI if native libs are stored uncompressed (AGP default), +1.5–2 MB if compressed | from the line above |
| Function check, aarch64 under qemu | Qwen3.5 0.8B loads and answers in German | 16 tokens, speed meaningless |

| Model (Q4_K_M), chat, 3 German questions × 128 tokens, context 2048 | generate | prompt | load | peak RAM |
|---|---|---|---|---|
| Qwen3.5 0.8B, 4 threads (sandbox x86) | 26.0 tok/s | 130 tok/s | 0.9 s | 0.86 GB |
| Qwen3.5 0.8B, 2 threads | 15.6 tok/s | 69 tok/s | 1.0 s | 0.86 GB |
| Qwen3.5 2B, 4 threads | 12.9 tok/s | 52 tok/s | 2.1 s | 1.95 GB |
| Qwen3.5 2B, 2 threads | 7.1 tok/s | 27 tok/s | 1.2 s | 1.95 GB |

- **RAM does not depend on the CPU:** 0.86 GB (0.8B) and 1.95 GB (2B) are what a phone needs too (qemu run, aarch64: 0.72 GB with a 16-token answer). On a phone with 4 GB, 2B leaves little for the rest; 0.8B fits on 3 GB devices.
- **Speed on a phone is an estimate:** a current mid-range phone (4 big cores) is in the range of the 2–4-thread rows; older or budget phones are clearly slower. Chat (short prompt, streamed) is usable at these rates; the entry stage is not: its ~2k-token prompt cannot be cached by Qwen3.5 (see above), so every request would take 15–40 s of prompt reading before the first token, and ≤ 2B models are not accurate enough for entries anyway ("What the numbers say").
- **How it is built (2026-12-08):** every Android build passes `--features local-llm`; `Cargo.toml` declares `crates/local-llm` for the desktop and aarch64 Android only, `build.rs` sets `cfg(local_llm_built)`. CPU only, pinned NDK (`ANDROID_NDK`), API level 24 (`minSdkVersion`), static C++ runtime (`android-static-stdcxx`). Models in `app_local_data_dir()/models`, same download checks, context ≤ 4096 (`MAX_CONTEXT`); "Alle Daten löschen" removes them when ticked.
- **Still to measure on a real device** (manual test KL-K7): tok/s, RAM, heat and battery for both models; APK size and CI time from the first CI run with the feature.
