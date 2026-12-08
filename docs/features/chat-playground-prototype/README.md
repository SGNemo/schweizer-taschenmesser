# Chat playground: LoRA measurement prototype

Throwaway script, not part of the app. It compares five ways to give a small local model a personal style: base model (A), rules + 6 fixed examples in the prompt (B), rules + examples picked by similarity up to 7000 characters (B2, "stage 1"), a LoRA adapter (C) and LoRA + rules (D, "stage 2"). Per condition it measures NLL per token on held-out reference answers, style-rule hits (synthetic persona only), accuracy on 15 control questions (does the model still follow plain instructions), generation speed, training time and peak memory.

The committed `examples/` is **synthetic** (German persona with six style rules). [results.md](results.md) is the CPU run from the sandbox (no GPU), not a run on real data.

## Windows steps (PowerShell)

Copy this folder out of the repo first (e.g. to `C:\nemo-lora`), so runs, adapters and your own data never end up in git. Python 3.11 or 3.12.

```powershell
cd C:\nemo-lora
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
pip install torch --index-url https://download.pytorch.org/whl/cu126
pip install -r requirements.txt
python proto.py --device cuda
```

The model (`Qwen/Qwen3.5-0.8B` by default) is downloaded from Hugging Face on the first run. Output lands in `run\`: `results.json`, `train_info.json`, `outputs.jsonl`, `answers.md` (all answers side by side) and `adapter\`. At start the script prints torch version, card, compute capability, VRAM and dtype; at the end a summary with training wall time, peak RSS and peak VRAM. Other options: `--model`, `--train`, `--test`, `--control`, `--out`, `--batch`, `--max-len`, `--epochs`, `--dtype auto|fp32|fp16|bf16`, `--load-4bit`, `--conds A,B2,C` (fewer conditions). `--stage eval` skips conditions already in `results.json`; use a new `--out` for a fresh run.

## GTX 1070 (8 GB)

- float32 is chosen automatically (Pascal has no useful half precision).
- Start with the default 0.8B model. For `Qwen/Qwen3-1.7B` use `--model Qwen/Qwen3-1.7B --batch 2`; for a 4B model `--load-4bit --batch 1` (needs `pip install bitsandbytes`).
- **NOT VERIFIED here:** recent PyTorch CUDA builds reportedly no longer support Pascal cards (cu126 wheels end with torch 2.15). If torch warns that the card is unsupported, install the newest torch release that still ships cu126 wheels, e.g. `pip install "torch==<version>" --index-url https://download.pytorch.org/whl/cu126`.

## RTX 4070 (12 GB)

- bf16 is chosen automatically.
- 4B model with `--batch 2`, or `--load-4bit` if memory runs out.

## Own data

- JSONL, one `{"prompt": "...", "answer": "..."}` per line: at least ~100 pairs for `--train`, 20–30 different held-out pairs for `--test`. Keep `examples\control.jsonl`. Own data belongs in a folder named `data/` next to the script, which git ignores in this repo.
- Run with `--no-style-checks` (the style rules belong to the synthetic persona): `python proto.py --device cuda --train data\train.jsonl --test data\test.jsonl --out run_mine --no-style-checks`.
- Conditions B, B2 and D put the persona `RULES` from `proto.py` into the system prompt; replace them with your own rules or drop those conditions with `--conds A,C`.
- Your data and the adapter are private: keep them out of the repo and do not send them.

## What to send back

Only numbers, no answers: per condition NLL per token (or style "all" on the synthetic data) and control accuracy from the summary / `results.json`, plus training wall time and peak VRAM from `train_info.json`, model, batch and card. The same figures as in [results.md](results.md).
