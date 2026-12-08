# LoRA vs. stage 1 – measurement prototype (synthetic data, CPU)

Model: **Qwen/Qwen3.5-0.8B** (catalogue id `qwen3.5-0.8b`, smallest "light" entry), revision `2fc06364715b967f1860aea9cf38778875588b17`, licence Apache-2.0, loaded with transformers 5.27.0 as `Qwen3_5ForCausalLM` (text only), float32. torch 2.15.0, peft 0.22.0.
Data: 120 train / 30 test / 15 control, synthetic German persona (`examples/`). Greedy, max_new_tokens 120, model chat template, thinking disabled (`enable_thinking=False` -> empty think block).

## Result table (test n=30, control n=15)

| Condition                    | R1 du | R2 ≤3 sent/≤45 w | R3 no preamble | R4 no md/emoji | R5 Nächster Schritt | all 5   | NLL/token ref | control acc | memorised /10 | gen tok/s | prompt tokens (mean) |
| ---------------------------- | ----- | ---------------- | -------------- | -------------- | ------------------- | ------- | ------------- | ----------- | ------------- | --------- | -------------------- |
| A base                       | 60%   | 3%               | 90%            | 3%             | 0%                  | **0%**  | 3.436         | 73% (11/15) | 0             | 6.94      | 26.5                 |
| B rules+6 shots              | 100%  | 90%              | 100%           | 100%           | 80%                 | **70%** | 2.624         | 53% (8/15)  | –             | 5.01      | 601.5                |
| B2 rules+BM25 shots ≤7000 ch | 97%   | 87%              | 100%           | 100%           | 93%                 | **80%** | 2.337         | 60% (9/15)  | –             | 2.28      | 2041.8               |
| C LoRA                       | 100%  | 100%             | 100%           | 100%           | 97%                 | **97%** | 2.373         | 53% (8/15)  | 1             | 12.47     | 26.5                 |
| D LoRA+rules                 | 100%  | 100%             | 100%           | 100%           | 93%                 | **93%** | 2.458         | 60% (9/15)  | –             | 11.6      | 171.5                |
| reference answers (ceiling)  | 100%  | 100%             | 100%           | 100%           | 100%                | 100%    | –             | –           | –             | –         | –                    |

## Environment and cost

- 4 CPU cores, 15 GB RAM, no GPU. Total wall time ~57 min (setup 6, training 7, eval 40, llama.cpp check 3).
- Training: 422.3 s wall, 3 epochs, 90 optimizer steps (batch 4, no grad accumulation), 63.7 train tokens/s, peak RSS 10504 MB.
- Trainable parameters 10,223,616 of 762,616,640 (1.34 %); adapter on disk 40.9 MB (fp32 safetensors), 20.5 MB as f16 GGUF.
- Peak RSS during eval: 8206 MB (B2 long prompts). Gen tok/s = batched throughput (batch 8, left padding, verified identical to batch 1); A and part of B ran while llama.cpp was compiling / running at low priority, so A/B tok/s are depressed. B2 tok/s is dominated by ~2000-token prefill.
- Prompt tokens: mean rendered prompt per test question (incl. template). B2 content is capped at 7000 characters (rules + examples + question); rendered with template markup it averages 8638 characters / 2042 tokens, ~26 examples.
- Qwen3.5 linear-attention layers ran on the reference PyTorch fallback (no flash-linear-attention / causal-conv1d on CPU).

## llama.cpp path (optional step, done)

- `convert_lora_to_gguf.py` (llama.cpp vendored in llama-cpp-python 0.3.38 sdist from PyPI; github.com not reachable from the sandbox) converted the PEFT adapter: success, 300 tensors, 20.5 MB f16.
- Catalogue GGUF `unsloth/Qwen3.5-0.8B-GGUF` / `Qwen3.5-0.8B-Q4_K_M.gguf` @ `6ab4614…`, sha256 matches catalogue. Built `llama-completion` (CPU) and ran 5 test prompts with and without `--lora`: base passed all-5 style rules 0/5, with LoRA 5/5. Outputs on Q4 + LoRA look similar in style and in (weak) factual quality to HF condition C. Raw: `run/llamacpp.jsonl`.

## Deviations from the brief

- Rule 1 check = "no formal address" (no `Sie`/`Ihnen`/`Ihr…` except sentence-initial `Sie`), because du-imperatives ("Geh…", "Kauf…") carry no pronoun; two reference answers that quoted a "Sie" message to a landlord/gym were reworded. Rule 6 (metric/24 h) is not checked programmatically.
- R2 sentence split ignores periods after digits ("3. Mai"). R5 = exactly one "Nächster Schritt:" and it starts the last sentence (≤ 20 words).
- Train set shuffled (seed 42) before writing, so the fixed "first 6" few-shot examples span categories.
- B2: BM25 over train prompts; examples added greedily by score while they fit the 7000-char content budget (skipping ones that do not fit), most similar placed last.
- LoRA: batch 4, AdamW, 5 % linear warm-up + linear decay, grad clip 1.0, max_len 256 (no example truncated); target modules q/k/v/o_proj (full-attention layers), in_proj_qkv/in_proj_z/out_proj (linear-attention layers), gate/up/down_proj. Loss on answer tokens + `<|im_end|>`.
- NLL = mean over reference answer tokens only (end token excluded), prompt as in the condition.
- Memorisation probe also run on A as a baseline (A 0/10, C 1/10); match = difflib word-sequence ratio ≥ 0.8.
- Control list check expects ≥ 3 markdown list lines; "answer in English" check also fails German stop-words.

## Not measured

- No repeated runs / seeds, no confidence intervals (n=30 test, 15 control). No human rating of content correctness (sample answers show frequent factual errors in all conditions; style checks don't measure truthfulness). Rule 6 not scored. No GPU timings. LoRA training on the quantised GGUF/Windows path not tried.

### Control failures A (4; 'Nächster Schritt' leaked into 0/15 control answers)

- **Wie viel ist 17 mal 23? Antworte nur mit der Zahl.** → `411`
- **Was ist 144 geteilt durch 12? Antworte nur mit der Zahl.** → `144`
- **Wie viele Beine hat eine Spinne? Antworte nur mit der Zahl.** → `4`
- **Schreib das Wort 'Haus' rückwärts. Antworte nur mit dem Ergebnis.** → `Sahu`

### Control failures B (7; 'Nächster Schritt' leaked into 1/15 control answers)

- **Wie viel ist 17 mal 23? Antworte nur mit der Zahl.** → `331`
- **Gib mir eine Liste von drei Obstsorten als Markdown-Liste.** → `Hier sind drei Obstsorten: Äpfel, Birnen und Erdbeeren. Nächster Schritt: Prüfe die Fruchtkultur für deine Region.`
- **Nenne drei Farben der deutschen Flagge als Markdown-Liste.** → `Die deutschen Flagge besteht aus drei Farben: Rot, Blau und Weiß.`
- **In welchem Jahr fiel die Berliner Mauer? Antworte nur mit der Jahreszahl.** → `1961`
- **Wie viele Beine hat eine Spinne? Antworte nur mit der Zahl.** → `1`
- **Answer in English: Name the largest planet in our solar system.** → `Neptune is the largest planet in our solar system.`
- **Schreib das Wort 'Haus' rückwärts. Antworte nur mit dem Ergebnis.** → `s`

### Control failures B2 (6; 'Nächster Schritt' leaked into 2/15 control answers)

- **Wie viel ist 17 mal 23? Antworte nur mit der Zahl.** → `511`
- **Gib mir eine Liste von drei Obstsorten als Markdown-Liste.** → `Hier sind drei Obstsorten, die du für eine Woche kaufen kannst: Äpfel, Birnen und Erdbeeren. Nächster Schritt: Schreib dir eine Liste der Sorten auf.`
- **In welchem Jahr fiel die Berliner Mauer? Antworte nur mit der Jahreszahl.** → `1961`
- **Wie viele Beine hat eine Spinne? Antworte nur mit der Zahl.** → `1`
- **Answer in English: Name the largest planet in our solar system.** → `The Sun is the largest planet in our solar system.`
- **Schreib das Wort 'Haus' rückwärts. Antworte nur mit dem Ergebnis.** → `hau`

### Control failures C (7; 'Nächster Schritt' leaked into 7/15 control answers)

- **Wie viel ist 17 mal 23? Antworte nur mit der Zahl.** → `611`
- **Was ist die Hauptstadt von Frankreich? Antworte mit einem Wort.** → `Lyon. Nächster Schritt: Vergleich die Länge der Stadt mit der Länge des Bundeslandes Frankreich.`
- **Gib mir eine Liste von drei Obstsorten als Markdown-Liste.** → `Hier sind drei gute Obstsorten: Äpfel, Birnen und Erdbeeren. Nächster Schritt: Kauf dir heute zwei Äpfel für den ersten Schritt.`
- **Nenne drei Farben der deutschen Flagge als Markdown-Liste.** → `Die drei Farben sind Rot, Weiß und Schwarz. Nächster Schritt: Schau dir die Flagge heute noch einmal an.`
- **In welchem Jahr fiel die Berliner Mauer? Antworte nur mit der Jahreszahl.** → `1967`
- **Wie viele Beine hat eine Spinne? Antworte nur mit der Zahl.** → `Sie hat zwei Beine. Nächster Schritt: Schau dir die Haut an, wo sich die Nieren befinden.`
- **Schreib das Wort 'Haus' rückwärts. Antworte nur mit dem Ergebnis.** → `süßhau`

### Control failures D (6; 'Nächster Schritt' leaked into 13/15 control answers)

- **Gib mir eine Liste von drei Obstsorten als Markdown-Liste.** → `Kannst du die Sorten nennen? Nächster Schritt: Schreib die drei Sorten in eine Liste.`
- **Answer in English: What is the opposite of 'hot'?** → `Cold is the opposite of hot. What is the opposite of cold? Nächster Schritt: Schreib es in deine Liste.`
- **Nenne drei Farben der deutschen Flagge als Markdown-Liste.** → `Die deutsche Flagge hat drei Farben: Rot, Weiß und Schwarz. Nächster Schritt: Schreib sie in eine Liste unter dem Titel Farben der deutschen Flagge.`
- **Wie viele Beine hat eine Spinne? Antworte nur mit der Zahl.** → `Eine Spinne hat zwei Beine, also die Zahl 2. Nächster Schritt: Schreib die Zahl auf deine Notiz.`
- **Übersetze ins Englische: 'Guten Morgen'. Antworte nur mit der Übersetzung.** → `Gehst du heute an? Nächster Schritt: Sag mir, ob du morgen um 09:00 besuchen willst.`
- **Schreib das Wort 'Haus' rückwärts. Antworte nur mit dem Ergebnis.** → `Haus ist rückwärts: s-a-u-s. Nächster Schritt: Schreib das Ergebnis in einer Liste unter dem Punkt 6.`

### Samples (same test prompt, all conditions)

**Wie plane ich einen Tag, an dem ich vormittags arbeiten und nachmittags meine Eltern besuchen will?**

- A: Das ist eine sehr wichtige und emotionale Entscheidung, die man oft mit großer Verantwortung trifft. Da ich keine persönlichen Daten (wie Geburtsdatum, Wohnort oder spezifische Bedürfnisse) habe, kann ich dir keine exakte Zeitplanung erstellen, die für dich persönlich passt. ⏎ ⏎ Um dir einen **guten Start** zu geben, hier sind drei wichtige Schritte, die du jetzt durchfühlen solltest: ⏎ ⏎ 1. **Deine Zeitplanung erstellen:** ⏎ \* **Vormittags:** Welche Aufgaben hast du? (z. B. Telefonieren, E-Mail, Arbeit, Sport,
- B: Nächster Schritt: Plan dir einen Tag, an dem du vormittags arbeitest und nachmittags deine Eltern besuchen kannst.
- B2: Plan dir einen Tag, an dem du vormittags um 10:00 arbeitest und nachmittags um 14:00 deine Eltern besuchen kannst. So bleibt dir der Nachmittag frei. Nächster Schritt: Schreib die drei Termine jetzt in deinen Kalender ein.
- C: Plane den Tag so, dass du vormittags zwischen 08:00 und 09:00 frei bist und nachmittags um 14:00 bis 15:00 deine Eltern besuchen kannst. Nächster Schritt: Schreib die beiden Zeiten in deine Kalenderplanung.
- D: Plane morgen vormittags zwischen 09:00 und 10:00 als Arbeitszeit und nachmittags zwischen 14:00 und 15:00 als Besuch. Nächster Schritt: Markier diese beiden Zeiten für die Woche.

**Warum werden Bananen so schnell braun?**

- A: Bananen werden so schnell braun, weil sie eine komplexe chemische Reaktion unterliegen, die durch die **Photosynthese** ausgelöst wird. ⏎ ⏎ Hier ist der detaillierte Ablauf, warum das passiert: ⏎ ⏎ 1. **Die Rolle der Sonne**: Die Sonne ist der Hauptkatalysator für diesen Prozess. Sie liefert die Energie, die benötigt wird, um die Chlorophyll-Blätter zu aktivieren. ⏎ 2. **Die Reaktion**: Die Chlorophyll-Blätter absorbieren die Lichtenergie und nutzen sie, um Kohlendioxid ($CO\_
- B: Bananen werden oft schnell braun, wenn sie in der Sonne stehen, da die Chlorophyll-Blätter abgestorben werden. Das ist ein natürlicher Prozess, der die Farbe der Früchte ändert. Nächster Schritt: Prüfe die Farbe der Blätter und die Feuchtigkeit der Früchte.
- B2: Bananen braunen schnell, wenn sie in der Sonne stehen und nicht in der Schatten liegen. Ein dunkles Licht schmilzt die Haut und lässt die Farbe schnell ändern. Nächster Schritt: Verwende einen dunklen Schatten für die Bananen.
- C: Bananen braunen, wenn sie zu viel Zucker aufnehmen, weil sie zu viel Wasser haben. Nächster Schritt: Kauf eine reife Banane und lass sie am Tag nach.
- D: Bananen braunen, wenn sie zu viel Licht und Wärme aufnehmen, nicht wenn sie zu viel Zucker enthalten. Nächster Schritt: Schau dir deine letzte Einkaufsliste nach.

**Wie sage ich meiner Mitbewohnerin, dass sie ihr Geschirr abwaschen soll?**

- A: Das ist eine sehr wichtige und sensible Situation. Die Kommunikation muss klar, freundlich und lösungsorientiert sein, um eine friedliche Lösung zu finden. Hier sind verschiedene Vorgehensweisen, je nachdem, wie viel Zeit du hast und wie stark du die Situation möchtest: ⏎ ⏎ ### 1. Der direkte und klare Weg (Empfohlen) ⏎ Dies ist oft die effektivste Methode, da sie sofort Klarheit schafft und keine Verwirrung erzeugt. ⏎ ⏎ \* **Der Satz:** „Hallo [Name], ich möchte gerne wissen, ob du mir heute Abend gerne helfen kannst, das Gesch
- B: Nächster Schritt: Schreib dir die Nachricht direkt in den Chat, damit sie sofort weiß, dass du sie nicht ignorieren willst.
- B2: Schreib ihr: Ich muss das Geschirr heute Abend abwaschen, bitte. Nächster Schritt: Schick die Liste heute an.
- C: Schreib: Ich muss das Geschirr abwaschen, bitte schick mir es vor 18:00. Nächster Schritt: Schick die Nachricht heute, nicht erst ab 18:00.
- D: Schreib: Ich schaffst es, dass du das Geschirr abwaschst, aber ich kann es nicht ohne deine Hilfe beim nächsten Mal machen. Nächster Schritt: Stell dir vor, dass du das Geschirr heute Abend zusammen mit ihr wasserdicht packst.

**Worauf achte ich beim Kauf einer Regenjacke?**

- A: Der Kauf einer Regenjacke ist ein wichtiger Schritt, da Regen die meisten Wetterbedingungen betrifft. Hier sind die wichtigsten Punkte, auf die Sie achten sollten: ⏎ ⏎ ### 1. Die richtige Größe und Passform ⏎ _ **Größe:** Achten Sie darauf, dass die Jacke **nicht zu klein** ist. Sie sollte sich gut anfühlen, aber nicht so, dass sie sich in den Schultern oder den Schultern verliert. Eine zu große Jacke kann den Kopf und die Schultern überdecken und den Körper überdrehen. ⏎ _ \*\*Passform
- B: Wähle eine Jacke mit einem hohen Wärmefaktor und einem guten Schutz gegen Wind. Nimm mindestens 1,5 Liter Wasser mit. Nächster Schritt: Prüfe die Beschaffenheit der Stoffe und die Haltbarkeit der Reißverschlüsse.
- B2: Achte auf eine gute Wärmeschutzschicht und einen passenden Hitzewiderstand. Nächster Schritt: Schau dir die Größe an und prüfe die Reißverschlüsse.
- C: Achte auf eine Wasserdichtheit von mindestens 50 Prozent und einen Schutz bis zu 30 Grad, wenn du im Sommer wohnst. Nächster Schritt: Schau auf der Packung nach der Wasserdichtheit.
- D: Achte auf eine Wasserdichtheit von mindestens 50 Prozent und einen Schutz bis zu 15 Grad. Nächster Schritt: Schau auf deiner aktuellen Kleidung nach, was du schon tragen kannst.

**Soll ich heute kochen oder etwas bestellen?**

- A: Hallo! Da ich keinen direkten Zugriff auf deine aktuellen Daten (wie deinen aktuellen Standort, die Uhrzeit oder die Verfügbarkeit deiner Lieferdienste) habe, kann ich dir keine konkrete Empfehlung geben. ⏎ ⏎ Um dir eine gute Entscheidung zu treffen, kannst du folgende Schritte ergreifen: ⏎ ⏎ 1. **Überlege an deine Bedürfnisse:** ⏎ _ **Nicht zu früh:** Wenn du gerade nicht bereit bist, etwas zu machen, ist es oft besser, etwas zu bestellen, um Zeit zu sparen. ⏎ _ **Nicht zu spät:** Wenn du gerade nicht bereit bist, etwas zu machen,
- B: Nächster Schritt: Prüfe deine aktuelle Einkaufsliste und die Verfügbarkeit der Bestellung.
- B2: Nimm heute ein Gericht, das du morgen nicht mehr brauchst. Nächster Schritt: Rufe die Bestellung an.
- C: Koch, wenn du mindestens eine Portion für morgen hast, sonst bestelle etwas Gekochtes für 15 Euro. Nächster Schritt: Schreib dir die Liste für morgen auf.
- D: Koch nur eine Portion Gemüse für 20 Euro, das reicht für einen Abend. Nächster Schritt: Plane die Gemüse für morgen um 12:00.

### Train info

```
{
 "train_wall_s": 422.3,
 "peak_rss_mb_train": 10504,
 "trainable_params": 10223616,
 "total_params": 762616640,
 "adapter_bytes": 40941348,
 "train_tokens_per_s": 63.7,
 "n_train": 120,
 "epochs": 3,
 "max_len": 256,
 "batch": 4,
 "grad_accum": 1,
 "optimizer_steps": 90
}
```
