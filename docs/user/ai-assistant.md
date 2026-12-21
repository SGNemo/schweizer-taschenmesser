**English** | [Deutsch](ai-assistant.de.md)

# Search, AI assistant and AI import

## Search and AI assistant

Ctrl+K (phone: the search field at the top) opens the search: jump, search across all modules and ask questions.
Free text that is no question goes to "New entry" on Enter; put "?" at the start or the end to ask it as a question.

- **Local, free of charge:** the app understands simple questions itself, such as "What's on today?", "events tomorrow", "open invoices",
  "overdue tasks", "account balance", "What do my subscriptions cost?", "How much do I still have to pay?", "search dentist".
  Short keywords start the full-text search. (Today the app understands these questions in German.)
- **With AI (optional):** more complex questions ("How much did I spend on groceries in September?") and sentences like
  "Remind me of the rent every 1st" can be passed to AI providers. _Settings → AI_: add providers:
  **Claude**, **OpenAI**, **Google Gemini**, **Groq**, **OpenRouter** (including free models), **Mistral**, **Ollama** (local) or your
  own OpenAI-compatible server. Several providers are asked **in order** (local → free → paid, adjustable with the arrow
  keys); if one is exhausted, failing or refuses, the next one steps in. Per provider you can set limits (requests per day, cost
  per month) and prices; the settings show requests, errors, fallbacks and estimated costs. "Test connection"
  checks a provider with a minimal request. Free providers sometimes use inputs for training; the app points this out.
  In the installed app (Windows/Android) there is no CORS restriction; in the browser, reachability depends on the provider.
- **Privacy:** providers only receive your question, today's date and a short description of the active modules, **never your
  data** (and never the password vault "Passwords"). The model only picks a structured query; it is checked and run locally.
  API keys stay encrypted in this device's database (not synced, not in the backup).
- **Costs at a glance:** identical questions on the same day come from the cache (0 tokens); usage per answer and in total is shown in the answer
  and in the settings.
- **Adding only with confirmation:** if the AI suggests a new entry, the app shows it first; it is saved after "Add".

## Adding entries with AI

Simply type into the bar what you want to add, for example "Rechnung Stadtwerke 89,90 € fällig 15.10.", "Abo Netflix 12,99 monatlich ab 1.11.", "Lösche das Abo Spotify" or "Markiere die Stadtwerke-Rechnung als bezahlt" (the built-in rules currently understand German sentences). Separate several entries with a line break or a semicolon.

- **Always a preview first:** fields can be changed, for changes and deletions you see before/after, missing details are asked for in the preview. Nothing is saved until "Add" (Enter); "Undo" in the notice reverts everything.
- **Costs almost nothing:** fixed rules try to understand the sentence first (0 tokens, nothing leaves the device). Only if that is not enough and you allow it is an AI provider asked, with the sentence, the date and the field names of the modules, never with your entries. The statistics under _Settings → AI_ show where each answer came from.
- **Under your control:** under _Settings → AI → Add with AI_ it can be turned off globally and per module. Each module has "Add with AI" at the top. The password vault is never included.
- **Your Claude subscription:** Anthropic only allows subscription access in Claude Code and claude.ai, not in other apps. If you want to use your subscription, let Claude Code on your PC fill Nemo (see below).
- **Plan sentences stay in the planner:** "Donnerstag frei" or "schieb Steuer auf Freitag" are said in the field on the planner page, not in the bar (there they become a to-do). Fixed rules read them first; in the Windows app with a downloaded local model, a sentence the rules cannot read (app language German) is passed to that model, which sees only the things of your plan (title, minutes, priority, due date, planned day) and never leaves the device – the preview then says "Read by the local model – please check". Esc stops the wait; after "Discard" the same sentence does not ask the model again. Your plan never reaches the search or the assistant bar. In a chat you tick the planner yourself with the modules button under the message field, or open it via the planner menu "Plan with AI …" (the chat then sees the planner); with a cloud provider you see what was looked up before it goes there, with the local model it stays on the device. Looked-up data is not repeated with later questions; if you switch a chat from the local model to a provider, data looked up for the local model is not sent to the provider. Blocker labels and day notes are only included if you switch them on. Nothing is written until you press "Add to planner" in the preview, and it can be undone; with "Turn off AI" the rules keep working as before.

## Importing data with AI

You do not have to type in existing data: an AI (Claude Code, ChatGPT …) delivers it in the app's format and you confirm a
preview. In the Windows app this works through a local, secured interface (_Settings → Local interface_, off by default),
everywhere else via "Paste JSON" in the import assistant. Guide, examples and a ready-made prompt:
[`docs/AI-IMPORT.md`](../AI-IMPORT.md).

## Getting the local model

The built-in local model runs only on your device, offline and free. Whether you have it is shown under _Settings → AI → Local model_:

- **Windows app:** the section shows the next step – first two or three recommended models with their size and "Download …", then the progress, then "Ask a test question". The checksum is verified after the download.
- **Test version (Dev-Preview):** if it is built without the model, it says "The local model is not built into the test version" with "Get the regular version". The regular Windows app always has it.
- **Android:** on a 64-bit phone, the _Models_ page offers the light models (up to 2B) for download, after your consent as on Windows. On the phone they answer in the chat only; entries, the planner and mail use a provider there. Own GGUF files are Windows-only. A 32-bit phone has no local model.
- **Browser:** there is no local model here. For AI answers, set up a provider under _AI assistant_.

### The Models page

Under _AI chat → Models_ (open it from the model choice in the chat head, "All models …"; also in _Settings → AI → Local model_ via "Models") you see which local models suit your device: memory, graphics card and free space are compared, and one model is marked "Recommended for this device". You can filter by size, purpose and German, download with a pause and resume button, and delete models again. Pick a model for a single chat with "Use in this chat"; your default model stays as it is. Models you installed in Ollama are listed there too.

**Your own GGUF file (Windows app only):** under "Installed" → "Add your own GGUF file …" you pick a model you already have on your computer. Nemo checks the file format, copies the file into the models folder and computes its checksum on the way; your original file stays where it is. Then choose the template (for example "Llama 3" or "ChatML"); the model won't answer before that. Own models are for the chat only, not for entries or the planner, and Nemo doesn't estimate their German.

## AI chat

The **AI chat** module (enable it in the module library) is a simple chat with several conversations. Each chat answers either with the **built-in local model** (Windows only, offline, free) or with **your providers** from Settings → AI.

- By default the chat sees **no data from the app**. The outlined button under the message field says what the AI sees ("AI sees: no data", "AI sees: To-dos, Calendar", "AI sees: 5 modules"); tap it and tick the modules it may look things up in. "All" ticks every module except Documents and People, which you tick one by one. The password vault is never included.
- With a **provider**, the AI looks things up itself, at most twice per question. Every result shows up as a card under your question first ("Looked up, not sent yet"); only "Send" passes it on, "Don't send" lets the AI answer in general terms. With the **local model** the AI looks up one module per question on the device, with no card before (nothing leaves the device); the answer shows it as a folded card. Each answer keeps a folded "Looked up: …" card that says where the data went.
- The AI can **suggest changes** (create, change, delete entries) when AI writing is on: a card shows every change before → after, nothing is written before "Apply", and the toast offers "Undo". With the **local model** a clear sentence such as "Aufgabe Zahnarzt anrufen" becomes such a card by the fixed rules, without asking the model; when the rules cannot read an instruction such as "Notiere Reifenwechsel", the chat's model reads it once (on the device) and suggests the card. Only for a module you ticked and that may be written; a question never becomes a card.
- You can copy answers and have them regenerated; your own questions can be edited. Chats can be renamed, pinned, archived, exported as Markdown and deleted for good.
- Settings → Modules → AI chat: default answer route and "Delete old chats after".
