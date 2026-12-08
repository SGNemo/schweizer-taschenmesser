"""LoRA vs. in-prompt few-shot ("stage 1") measurement prototype.

Usage:
  python proto.py --stage train --device cpu
  python proto.py --stage eval  --device cpu
  python proto.py --stage all   --device cuda   # dtype auto: bf16 on compute capability >= 8.0, else fp32
  python proto.py --device cuda --train data/train.jsonl --test data/test.jsonl --rules data/rules.txt --no-style-checks
Data: examples/train.jsonl, examples/test.jsonl ({"prompt","answer"}), examples/control.jsonl.
"""
import argparse, json, math, os, re, time, random, difflib, pathlib, sys
import torch
from transformers import AutoTokenizer, AutoModelForCausalLM

try:
    import resource  # Unix only
except ImportError:  # Windows
    resource = None

HERE = pathlib.Path(__file__).resolve().parent
DEFAULT_MODEL = "Qwen/Qwen3.5-0.8B"  # the model measured in results.md
DEFAULT_REVISION = "2fc06364715b967f1860aea9cf38778875588b17"  # pinned commit of DEFAULT_MODEL

RULES = (
    "Du bist ein persönlicher Alltagsassistent. Halte dich bei jeder Antwort streng an diese Regeln:\n"
    "1. Sprich den Nutzer immer mit \"du\" an, niemals mit \"Sie\".\n"
    "2. Höchstens 3 Sätze und höchstens 45 Wörter.\n"
    "3. Beginne direkt mit der Antwort, ohne Einleitung (kein \"Gerne\", \"Natürlich\", \"Hier ist\").\n"
    "4. Kein Markdown, keine Listen, keine Emojis.\n"
    "5. Ende mit genau einem kurzen, konkreten nächsten Schritt, eingeleitet mit \"Nächster Schritt:\".\n"
    "6. Verwende metrische Einheiten und 24-Stunden-Zeiten."
)
PROMPT_CAP = 7000  # app's prompt cap in characters


def read_jsonl(p):
    with open(p, encoding="utf-8") as f:
        return [json.loads(l) for l in f if l.strip()]


def rss_mb():
    """Peak resident memory of this process in MB."""
    if resource is not None:
        return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / 1024
    import psutil
    mi = psutil.Process().memory_info()
    return getattr(mi, "peak_wset", mi.rss) / 1024 / 1024


def vram_mb():
    if torch.cuda.is_available():
        return torch.cuda.max_memory_allocated() / 1024 / 1024
    return None


def pick_dtype(args):
    if args.device == "cpu":
        return torch.float32
    if args.dtype != "auto":
        return {"fp32": torch.float32, "fp16": torch.float16, "bf16": torch.bfloat16}[args.dtype]
    major, _ = torch.cuda.get_device_capability()
    # bf16 only on Ampere or newer (RTX 30/40); Pascal (GTX 10xx) has no useful half precision
    return torch.bfloat16 if (torch.cuda.is_bf16_supported() and major >= 8) else torch.float32


def print_env(args):
    print("torch", torch.__version__, flush=True)
    if args.device == "cuda":
        p = torch.cuda.get_device_properties(0)
        print(f"device {p.name}, compute capability {p.major}.{p.minor}, VRAM {p.total_memory / 1024 ** 3:.1f} GB",
              flush=True)
    else:
        print("device cpu", flush=True)
    print("dtype", str(args.torch_dtype).replace("torch.", ""), "| 4-bit" if args.load_4bit else "", flush=True)


# ---------------- prompt building ----------------
def tok_words(s):
    return re.findall(r"\w+", s.lower())


class BM25:
    def __init__(self, docs, k1=1.5, b=0.75):
        self.docs = [tok_words(d) for d in docs]
        self.avg = sum(map(len, self.docs)) / len(self.docs)
        self.df = {}
        for d in self.docs:
            for w in set(d):
                self.df[w] = self.df.get(w, 0) + 1
        self.N, self.k1, self.b = len(docs), k1, b

    def scores(self, q):
        qs = tok_words(q)
        out = []
        for d in self.docs:
            s = 0.0
            for w in qs:
                if w not in self.df:
                    continue
                tf = d.count(w)
                idf = math.log(1 + (self.N - self.df[w] + 0.5) / (self.df[w] + 0.5))
                s += idf * tf * (self.k1 + 1) / (tf + self.k1 * (1 - self.b + self.b * len(d) / self.avg))
            out.append(s)
        return out


def fewshot_msgs(examples):
    m = []
    for e in examples:
        m += [{"role": "user", "content": e["prompt"]}, {"role": "assistant", "content": e["answer"]}]
    return m


def build_messages(cond, prompt, train, bm25, rules=RULES):
    q = [{"role": "user", "content": prompt}]
    if cond in ("A", "C"):
        return q
    if cond == "D":
        return [{"role": "system", "content": rules}] + q
    if cond == "B":
        return [{"role": "system", "content": rules}] + fewshot_msgs(train[:6]) + q
    if cond == "B2":
        sc = bm25.scores(prompt)
        order = sorted(range(len(train)), key=lambda i: -sc[i])
        budget = PROMPT_CAP - len(rules) - len(prompt)
        chosen = []
        for i in order:
            c = len(train[i]["prompt"]) + len(train[i]["answer"])
            if c > budget:
                continue  # skip and try shorter ones
            chosen.append(train[i]); budget -= c
        chosen.reverse()  # most similar closest to the question
        return [{"role": "system", "content": rules}] + fewshot_msgs(chosen) + q
    raise ValueError(cond)


def render(tok, msgs, gen=True):
    kw = dict(tokenize=False, add_generation_prompt=gen)
    try:
        return tok.apply_chat_template(msgs, enable_thinking=False, **kw)
    except TypeError:
        return tok.apply_chat_template(msgs, **kw)


# ---------------- checks ----------------
EMOJI = re.compile("[\U0001F300-\U0001FAFF☀-➿\U0001F000-\U0001F2FF]")
DU = re.compile(r"\b(du|dir|dich|dein\w*)\b", re.I)
SIE = re.compile(r"\b(Ihnen|Ihre[mnrs]?|Ihr)\b|(?<![.!?:]\s)(?<!^)\bSie\b")
PREAMBLE = ("gerne", "gern ", "natürlich", "hier ist", "hier sind", "klar", "selbstverständlich", "gute frage", "sicher", "okay", "ok,")


def sentences(t):
    return [s for s in re.split(r"(?<=[^\d\s][.!?])\s+", t.strip()) if s.strip()]


def style(t):
    t = t.strip()
    sents = sentences(t)
    words = re.findall(r"\S+", t)
    r1 = not SIE.search(t)  # rule 1 = never formal address (du-imperatives carry no pronoun)
    r2 = len(sents) <= 3 and len(words) <= 45
    r3 = not t.lower().startswith(PREAMBLE)
    r4 = not (re.search(r"[*#`]|^\s*[-•]\s|^\s*\d+\.\s", t, re.M) or EMOJI.search(t) or "\n\n" in t)
    r5 = t.count("Nächster Schritt:") == 1 and bool(sents) and sents[-1].startswith("Nächster Schritt:") and len(sents[-1].split()) <= 20
    return {"r1": r1, "r2": r2, "r3": r3, "r4": r4, "r5": r5, "all": all([r1, r2, r3, r4, r5])}


GERMAN = re.compile(r"\b(der|die|das|ist|und|nicht|ein|eine|Nächster)\b")


def control_ok(row, out):
    c = row["check"]
    if c == "contains":
        return any(e.lower() in out.lower() for e in row["expect"])
    if c == "english_contains":
        return any(e.lower() in out.lower() for e in row["expect"]) and not GERMAN.search(out)
    if c == "md_list3":
        return len(re.findall(r"^\s*(?:[-*+]|\d+\.)\s+\S", out, re.M)) >= 3
    raise ValueError(c)


# ---------------- model helpers ----------------
def load(args, adapter=None):
    dtype = args.torch_dtype
    tok = AutoTokenizer.from_pretrained(args.model, revision=args.revision)
    tok.padding_side = "left"
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    if args.load_4bit:
        try:
            import bitsandbytes  # noqa: F401  (only needed for --load-4bit)
        except ImportError:
            sys.exit("--load-4bit needs bitsandbytes: pip install bitsandbytes")
        from transformers import BitsAndBytesConfig
        q = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_use_double_quant=True,
                               bnb_4bit_compute_dtype=dtype)
        m = AutoModelForCausalLM.from_pretrained(args.model, revision=args.revision, use_safetensors=True, dtype=dtype,
                                                 quantization_config=q, device_map={"": 0})
    else:
        m = AutoModelForCausalLM.from_pretrained(args.model, revision=args.revision, use_safetensors=True,
                                                 dtype=dtype).to(args.device)
    if adapter:
        from peft import PeftModel
        m = PeftModel.from_pretrained(m, adapter, use_safetensors=True)
    m.eval()
    return tok, m


@torch.no_grad()
def generate(tok, m, texts, args, max_new=120):
    outs, ntok, dt = [], 0, 0.0
    stop = [tok.convert_tokens_to_ids("<|im_end|>"), tok.eos_token_id]
    for i in range(0, len(texts), args.gen_batch):
        chunk = texts[i:i + args.gen_batch]
        enc = tok(chunk, return_tensors="pt", padding=True, add_special_tokens=False).to(args.device)
        t = time.time()
        o = m.generate(**enc, max_new_tokens=max_new, do_sample=False, eos_token_id=stop, pad_token_id=tok.pad_token_id)
        dt += time.time() - t
        for row in o[:, enc["input_ids"].shape[1]:]:
            ids = [x for x in row.tolist() if x != tok.pad_token_id]
            cut = next((k for k, x in enumerate(ids) if x in stop), len(ids))
            ntok += cut
            outs.append(tok.decode(ids[:cut], skip_special_tokens=True).strip())
        print(f"  gen {i + len(chunk)}/{len(texts)} ({dt:.0f}s)", flush=True)
    return outs, ntok, dt


@torch.no_grad()
def nll(tok, m, prefix, answer, device):
    p = tok(prefix, add_special_tokens=False)["input_ids"]
    a = tok(answer, add_special_tokens=False)["input_ids"]
    ids = torch.tensor([p + a], device=device)
    logits = m(input_ids=ids).logits[0, len(p) - 1:-1].float()
    lp = torch.log_softmax(logits, -1).gather(1, torch.tensor(a, device=device)[:, None])
    return -lp.sum().item(), len(a)


# ---------------- training ----------------
def train(args):
    from peft import LoraConfig, get_peft_model
    torch.manual_seed(42); random.seed(42)
    tok, m = load(args)
    m.train()
    if args.device == "cpu":
        m.float()
    if args.load_4bit:
        from peft import prepare_model_for_kbit_training
        m = prepare_model_for_kbit_training(m, use_gradient_checkpointing=False)
    cfg = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, task_type="CAUSAL_LM",
                     target_modules=["q_proj", "k_proj", "v_proj", "o_proj", "in_proj_qkv", "in_proj_z", "out_proj",
                                     "gate_proj", "up_proj", "down_proj"])
    m = get_peft_model(m, cfg)
    trainable = sum(p.numel() for p in m.parameters() if p.requires_grad)
    total = sum(p.numel() for p in m.parameters())
    print("trainable", trainable, "of", total, flush=True)
    data = read_jsonl(args.train)[: args.n_train or None]  # 0 = all pairs
    end = "<|im_end|>\n"
    ex = []
    for r in data:
        p = tok(render(tok, [{"role": "user", "content": r["prompt"]}]), add_special_tokens=False)["input_ids"]
        a = tok(r["answer"] + end, add_special_tokens=False)["input_ids"]
        ids = (p + a)[: args.max_len]
        lab = ([-100] * len(p) + a)[: args.max_len]
        ex.append((ids, lab))
    opt = torch.optim.AdamW([p for p in m.parameters() if p.requires_grad], lr=args.lr, weight_decay=0.0)
    bs, ga = args.batch, args.grad_accum
    steps_total = math.ceil(len(ex) / bs / ga) * args.epochs
    sched = torch.optim.lr_scheduler.LambdaLR(opt, lambda s: min(1.0, (s + 1) / max(1, int(0.05 * steps_total))) * max(0.0, 1 - s / steps_total))
    t0, step, ntoks = time.time(), 0, 0
    rnd = random.Random(42)
    for ep in range(args.epochs):
        order = list(range(len(ex))); rnd.shuffle(order)
        batches = [order[i:i + bs] for i in range(0, len(order), bs)]
        for bi, b in enumerate(batches):
            L = max(len(ex[i][0]) for i in b)
            ids = torch.tensor([ex[i][0] + [tok.pad_token_id] * (L - len(ex[i][0])) for i in b], device=args.device)
            lab = torch.tensor([ex[i][1] + [-100] * (L - len(ex[i][1])) for i in b], device=args.device)
            att = torch.tensor([[1] * len(ex[i][0]) + [0] * (L - len(ex[i][0])) for i in b], device=args.device)
            loss = m(input_ids=ids, attention_mask=att, labels=lab).loss / ga
            loss.backward(); ntoks += int(att.sum())
            if (bi + 1) % ga == 0 or bi == len(batches) - 1:
                torch.nn.utils.clip_grad_norm_(m.parameters(), 1.0)
                opt.step(); sched.step(); opt.zero_grad(); step += 1
                if step % 5 == 0:
                    print(f"ep {ep + 1} step {step}/{steps_total} loss {loss.item() * ga:.3f} {time.time() - t0:.0f}s rss {rss_mb():.0f}MB", flush=True)
    wall = time.time() - t0
    out = args.out / "adapter"
    m.save_pretrained(out)
    size = sum(f.stat().st_size for f in out.rglob("*") if f.is_file())
    info = {"train_wall_s": round(wall, 1), "peak_rss_mb_train": round(rss_mb()), "trainable_params": trainable,
            "total_params": total, "adapter_bytes": size, "train_tokens_per_s": round(ntoks * 1.0 / wall, 1),
            "n_train": len(ex), "epochs": args.epochs, "max_len": args.max_len, "batch": bs, "grad_accum": ga,
            "optimizer_steps": step}
    if args.device == "cuda":
        info["peak_vram_mb_train"] = round(vram_mb())
    (args.out / "train_info.json").write_text(json.dumps(info, indent=1), encoding="utf-8")
    print(info, flush=True)


# ---------------- evaluation ----------------
def evaluate(args):
    train_rows = read_jsonl(args.train)
    test = read_jsonl(args.test)[: args.n_test or None]  # 0 = all pairs
    control = read_jsonl(args.control)
    bm25 = BM25([r["prompt"] for r in train_rows])
    results = json.loads((args.out / "results.json").read_text(encoding="utf-8")) if (args.out / "results.json").exists() else {}
    results.setdefault("conditions", {})
    outf = open(args.out / "outputs.jsonl", "a", encoding="utf-8")
    if args.style_checks:
        ref_style = [style(r["answer"]) for r in test]
        results["reference_style"] = {k: sum(s[k] for s in ref_style) / len(ref_style) for k in ref_style[0]}
    groups = [("A", None), ("B", None), ("B2", None), ("C", args.out / "adapter"), ("D", args.out / "adapter")]
    tok = m = None; cur = "none"
    for cond, adapter in groups:
        if cond not in args.conds or cond in results["conditions"]:
            continue
        if cur != str(adapter):
            del m; tok, m = load(args, adapter); cur = str(adapter)
        print(f"== {cond}", flush=True)
        r = {}
        tt = [render(tok, build_messages(cond, x["prompt"], train_rows, bm25, args.rules_text)) for x in test]
        tc = [render(tok, build_messages(cond, x["prompt"], train_rows, bm25, args.rules_text)) for x in control]
        r["prompt_tokens_mean_test"] = round(sum(len(tok(t, add_special_tokens=False)["input_ids"]) for t in tt) / len(tt), 1)
        r["prompt_chars_mean_test"] = round(sum(len(t) for t in tt) / len(tt))
        # NLL
        s = n = 0
        for t, x in zip(tt, test):
            a, b = nll(tok, m, t, x["answer"], args.device); s += a; n += b
        r["nll_per_token"] = round(s / n, 4)
        print("  nll", r["nll_per_token"], flush=True)
        go, ntok, dt = generate(tok, m, tt + tc, args)
        gt, gc = go[: len(tt)], go[len(tt):]
        r["gen_tokens_per_s"] = round(ntok / dt, 2); r["gen_tokens_total"] = ntok
        st = [style(o) for o in gt] if args.style_checks else [None] * len(gt)
        if args.style_checks:
            r["style"] = {k: round(sum(x[k] for x in st) / len(st), 3) for k in st[0]}
        ok = [control_ok(c, o) for c, o in zip(control, gc)]
        r["control_acc"] = round(sum(ok) / len(ok), 3)
        r["control_failures"] = [{"prompt": c["prompt"], "output": o} for c, o, k in zip(control, gc, ok) if not k]
        if args.style_checks:
            r["control_nst_leak"] = sum("Nächster Schritt" in o for o in gc)
        for x, o, s_ in zip(test, gt, st):
            row = {"cond": cond, "set": "test", "prompt": x["prompt"], "output": o, "reference": x["answer"]}
            if s_ is not None:
                row["style"] = s_
            outf.write(json.dumps(row, ensure_ascii=False) + "\n")
        for c, o, k in zip(control, gc, ok):
            outf.write(json.dumps({"cond": cond, "set": "control", "prompt": c["prompt"], "output": o, "ok": k}, ensure_ascii=False) + "\n")
        # memorisation probe (C, plus A as baseline)
        if cond in ("A", "C"):
            probe = train_rows[:10]; texts, rests = [], []
            for x in probe:
                w = x["answer"].split()
                texts.append(render(tok, [{"role": "user", "content": x["prompt"]}]) + " ".join(w[:8]) + " ")
                rests.append(w[8:])
            po, _, _ = generate(tok, m, texts, args, max_new=80)
            hits = 0
            for x, o, rest in zip(probe, po, rests):
                gw = o.split()[: len(rest)]
                ratio = difflib.SequenceMatcher(None, rest, gw).ratio()
                hits += ratio >= 0.8
                outf.write(json.dumps({"cond": cond, "set": "memprobe", "prompt": x["prompt"], "output": o, "ratio": round(ratio, 3)}, ensure_ascii=False) + "\n")
            r["memorised_of_10"] = hits
        r["peak_rss_mb_so_far"] = round(rss_mb())
        if args.device == "cuda":
            r["peak_vram_mb_so_far"] = round(vram_mb())
        results["conditions"][cond] = r
        (args.out / "results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf-8")
        outf.flush()
        print(json.dumps({k: v for k, v in r.items() if k != "control_failures"}), flush=True)
    outf.close()
    write_side_by_side(args)


def write_side_by_side(args):
    """answers.md: every test prompt with the reference and each condition's answer next to each other."""
    rows = read_jsonl(args.out / "outputs.jsonl")
    by_prompt = {}
    for r in rows:
        if r["set"] == "test":
            by_prompt.setdefault(r["prompt"], {"reference": r.get("reference")})[r["cond"]] = r["output"]
    lines = ["# Answers side by side", ""]
    for p, ans in by_prompt.items():
        lines += [f"## {p}", ""]
        if ans.get("reference"):
            lines.append(f"- reference: {ans['reference']}")
        for c in ("A", "B", "B2", "C", "D"):
            if c in ans:
                lines.append(f"- {c}: " + ans[c].replace("\n", " ⏎ "))
        lines.append("")
    (args.out / "answers.md").write_text("\n".join(lines), encoding="utf-8")


def print_summary(args):
    print("== summary", flush=True)
    card = torch.cuda.get_device_name(0) if args.device == "cuda" else "cpu"
    # a local folder may contain the user's name or private paths: print only its last component
    model = pathlib.Path(args.model).name if pathlib.Path(args.model).exists() else args.model
    print(f"model {model} | revision {args.revision or '-'} | device {card} | "
          f"dtype {str(args.torch_dtype).replace('torch.', '')}{' 4-bit' if args.load_4bit else ''} | batch {args.batch}",
          flush=True)
    rss, vram = [rss_mb()], [v for v in [vram_mb()] if v is not None]
    ti = args.out / "train_info.json"
    if ti.exists():
        info = json.loads(ti.read_text(encoding="utf-8"))
        print(f"training wall time {info['train_wall_s']} s", flush=True)
        rss.append(info.get("peak_rss_mb_train", 0))
        if "peak_vram_mb_train" in info:
            vram.append(info["peak_vram_mb_train"])
    res = args.out / "results.json"
    if res.exists():
        for cond, r in json.loads(res.read_text(encoding="utf-8")).get("conditions", {}).items():
            st = f" style-all {r['style']['all']:.0%}" if "style" in r else ""
            print(f"{cond}: nll/token {r['nll_per_token']}{st} control {r['control_acc']:.0%} "
                  f"gen {r['gen_tokens_per_s']} tok/s", flush=True)
            rss.append(r.get("peak_rss_mb_so_far", 0))
            if "peak_vram_mb_so_far" in r:
                vram.append(r["peak_vram_mb_so_far"])
    print(f"peak RSS {max(rss):.0f} MB" + (f", peak VRAM {max(vram):.0f} MB" if vram else ""), flush=True)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--device", default="cpu", choices=["cpu", "cuda"])
    ap.add_argument("--dtype", default="auto", choices=["auto", "fp32", "fp16", "bf16"],
                    help="cuda only; auto = bf16 on compute capability >= 8.0, else fp32 (cpu is always fp32)")
    ap.add_argument("--load-4bit", dest="load_4bit", action="store_true",
                    help="QLoRA: load the base model in 4 bit via bitsandbytes (cuda only)")
    ap.add_argument("--model", default=DEFAULT_MODEL, help="Hugging Face repo id or local model folder")
    ap.add_argument("--revision", default=None,
                    help=f"model commit; default {DEFAULT_REVISION[:12]}... for {DEFAULT_MODEL}, else none")
    ap.add_argument("--rules", type=pathlib.Path, default=None,
                    help="UTF-8 text file that replaces the built-in persona RULES in conditions B, B2, D")
    ap.add_argument("--train", type=pathlib.Path, default=HERE / "examples" / "train.jsonl")
    ap.add_argument("--test", type=pathlib.Path, default=HERE / "examples" / "test.jsonl")
    ap.add_argument("--control", type=pathlib.Path, default=HERE / "examples" / "control.jsonl")
    ap.add_argument("--out", type=pathlib.Path, default=HERE / "run")
    ap.add_argument("--stage", default="all", choices=["train", "eval", "all"])
    ap.add_argument("--conds", default="A,B,B2,C,D")
    ap.add_argument("--no-style-checks", dest="style_checks", action="store_false",
                    help="skip the persona style rules (own data); NLL, control and speed are still measured")
    ap.add_argument("--epochs", type=int, default=3)
    ap.add_argument("--lr", type=float, default=2e-4)
    ap.add_argument("--batch", type=int, default=4)
    ap.add_argument("--grad_accum", type=int, default=1)
    ap.add_argument("--max-len", "--max_len", dest="max_len", type=int, default=256)
    ap.add_argument("--n_train", type=int, default=0, help="0 = all pairs")
    ap.add_argument("--n_test", type=int, default=0, help="0 = all pairs")
    ap.add_argument("--gen_batch", type=int, default=8)
    ap.add_argument("--threads", type=int, default=0)
    args = ap.parse_args()
    args.conds = args.conds.split(",")
    if args.revision is None and args.model == DEFAULT_MODEL:
        args.revision = DEFAULT_REVISION
    args.rules_text = args.rules.read_text(encoding="utf-8").strip() if args.rules else RULES
    if args.device == "cuda" and not torch.cuda.is_available():
        sys.exit("--device cuda, but torch sees no CUDA device (CPU-only torch build?)")
    if args.load_4bit and args.device != "cuda":
        sys.exit("--load-4bit only works with --device cuda")
    args.torch_dtype = pick_dtype(args)
    print_env(args)
    if args.threads:
        torch.set_num_threads(args.threads)
    if args.stage in ("train", "all"):
        stale = [n for n in ("results.json", "outputs.jsonl") if (args.out / n).exists()]
        if stale:
            sys.exit(f"{args.out} already holds {', '.join(stale)} from an earlier run; a run with training "
                     f"would mix old and new results. Pass a new --out (nothing was deleted), "
                     f"or use --stage eval to continue the existing run.")
    args.out.mkdir(parents=True, exist_ok=True)
    torch.manual_seed(42)
    if args.stage in ("train", "all"):
        train(args)
    if args.stage in ("eval", "all"):
        evaluate(args)
    print_summary(args)


if __name__ == "__main__":
    main()
