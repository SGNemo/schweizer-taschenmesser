# Decisions: training the local model

Split from [local-model.md](local-model.md) (docs budget).

## Training ground (2026-12-11, `feat/ai-training-ground`)

- **The user teaches the entry stage by examples, not by weights (package 2 of "train your own model"):** an example is a sentence, the day it was meant on and the ops it should become (empty = a question/search, a negative example). Rows live in the new synced system table `_aiTraining` (`core/ai/training`, its only writer and reader): the user's own data, so synced and in the backup (Sven, 2026-12-11), never shared (system tables map to `core`, `NEVER_SHARED`), never in a data API, local API or search (no manifest), never sent to a provider (`privacy.test.ts`).
- **How the model sees them:** stage 1 picks up to 4 active examples by word overlap (`pickTraining`, folded Jaccard, only examples whose modules/actions are writable now) and puts them in front of the user message (`withTraining` in `prompts/v1.ts`), not into the system part, so the cached prefix stays; without examples the prompt is exactly v1, so `ai:eval` numbers stay comparable. An example keeps its own "Heute", so relative words ("morgen") are taught against the right day.
- **A taught sentence beats the rules:** from similarity 0.75 on (`LocalStage.prefers`) the model with the examples is asked before stage 0; an unusable answer still falls back to the rules, then the cloud as before.
- **Test run:** every active example is asked without its own answer (leave-one-out) and scored exact / partial / wrong / none / negative-ok / false-positive (`scoreTraining`); nothing is written. Needs the built-in model (PC app); adding examples works everywhere.
- **Where:** `/models/training`, linked from the models page; the chat's "⋯" menu now leads there and, in the PC app, to the roles playground, which had no visible way in from the chat list.
- **Next packages (decided 2026-12-11: both examples and real LoRA training, also on the GPU):** own GGUF / Ollama as the entry model; AI-generated training sets from the schemas only; JSONL export, LoRA adapters and on-device LoRA training (llama.cpp has no adapter support in the shell yet).
