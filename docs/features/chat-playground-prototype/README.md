# Chat playground: LoRA measurement prototype

Throwaway script, not part of the app. It compares five ways to give a small local model a personal style: A base model; B stage 1 as specified (rules + fixed examples); B2 stage 1 + retrieval (not in the concept: rules + examples picked by similarity up to 7000 characters); C a LoRA adapter; D LoRA + rules ("stage 2"). Per condition it measures NLL per token on held-out reference answers, style-rule hits (synthetic persona only: six rules, five checked (units/24 h is not scored)), accuracy on 15 control questions (does the model still follow plain instructions), generation speed (tokens/s is only meaningful on an otherwise idle PC), training time and peak memory.

The committed `examples/` is **synthetic** (German persona). [results.md](results.md) is the CPU run from the sandbox (no GPU), not a run on real data.

## Windows steps (PowerShell)

Copy this folder out of the repo first (e.g. to `C:\nemo-lora`), so runs, adapters and your own data never end up in git. Python 3.11 or 3.12. The venv's interpreter is called directly, so no execution-policy change is needed.

```powershell
winget install Python.Python.3.12
cd C:\nemo-lora
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install torch==2.15.0 --index-url https://download.pytorch.org/whl/cu126
.venv\Scripts\python.exe -m pip install -r requirements.txt
.venv\Scripts\python.exe proto.py --device cuda
```

Disk: about 3 GB for torch, 1.6 GB for the default model. Run time on a graphics card: not measured yet – the CPU run took 57 min in total.

The model (`Qwen/Qwen3.5-0.8B` by default, pinned to the measured revision; `--revision` for another commit) is downloaded from Hugging Face on the first run. Output lands in `run\`: `results.json`, `train_info.json`, `outputs.jsonl`, `answers.md` (all answers side by side) and `adapter\`. At start the script prints torch version, card, compute capability, VRAM and dtype; at the end a `== summary` block. Other options: `--model`, `--train`, `--test`, `--control`, `--rules`, `--out`, `--batch`, `--max-len`, `--epochs`, `--n_train`, `--n_test`, `--dtype auto|fp32|fp16|bf16`, `--load-4bit`, `--conds A,B2,C` (fewer conditions). A run with training (`--stage all` or `train`) refuses an `--out` that already holds results; use a new `--out`. `--stage eval` continues an existing run and skips conditions already in `results.json`.

## GTX 1070 (8 GB)

- float32 is chosen automatically (Pascal has no useful half precision).
- Start with the default 0.8B model. For `Qwen/Qwen3-1.7B` use `--model Qwen/Qwen3-1.7B --batch 2`; for a 4B model `--load-4bit --batch 1` (needs `.venv\Scripts\python.exe -m pip install bitsandbytes==0.50.2`).
- Check the card support: `.venv\Scripts\python.exe -c "import torch; print(torch.__version__, torch.cuda.is_available(), torch.cuda.get_arch_list())"` – the list must contain `sm_61`. If it does not, this torch build cannot use the card: install the newest torch version whose cu126 build still lists `sm_61` (which one is **NOT VERIFIED** here) and say so when sending results.

## RTX 4070 (12 GB)

- bf16 is chosen automatically.
- 4B model with `--batch 2`, or `--load-4bit` if memory runs out.

## When it fails

- `torch.cuda.is_available()` is False: graphics driver missing or too old, or a CPU-only torch was installed.
- Out of memory: `--batch 1`, then `--max-len 192`, then `--load-4bit`.
- Hugging Face download error: run again (downloads resume).
- Very slow with full VRAM: close other programs using the card (Windows falls back to system memory silently).

## Own data

- JSONL, one `{"prompt": "...", "answer": "..."}` per line: at least ~100 pairs for `--train`, 20–30 different held-out pairs for `--test`; all pairs are used by default. Keep `examples\control.jsonl`. Put own data in `data/` next to the script.
- First write your own style rules as plain UTF-8 text into `data\rules.txt`: they replace the synthetic persona's rules in conditions B, B2 and D.
- Run with `--no-style-checks` (the style checks belong to the synthetic persona): `.venv\Scripts\python.exe proto.py --device cuda --train data\train.jsonl --test data\test.jsonl --rules data\rules.txt --out run_mine --no-style-checks`.
- Without own rules: `.venv\Scripts\python.exe proto.py --device cuda --train data\train.jsonl --test data\test.jsonl --conds A,C --out run_mine --no-style-checks`.
- `data/` and runs in `run*/` are ignored by git in this folder (`.gitignore`). Your data and the adapter are private: keep them out of the repo and do not send them.

## What to send back

Paste the `== summary` block printed at the end – numbers only, no answers.
