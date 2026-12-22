/** Pure helpers of the chat module: turns for the engines, titles, export, clean-up. */
import type { Stored } from '@/core/db/types';
import type { Turn } from '@/core/ai/local/prompts/chat';
import { EFFORTS } from '@/core/ai/providers/types';
import { numberFormat } from '@/core/i18n/format';
import { formatDay, toDateString } from '@/core/time/dates';
import type { ChatEngine, InputChars, Message, Thread } from './schema';
import { tChat } from '@/strings.chat';

/** Oldest first; a question comes before its answer when both carry the same millisecond. */
export const byTime = (
  a: Pick<Stored<Message>, 'createdAt' | 'role'>,
  b: Pick<Stored<Message>, 'createdAt' | 'role'>,
): number => a.createdAt - b.createdAt || Number(b.role === 'user') - Number(a.role === 'user');

/** What an earlier question carries instead of its attachment (English like the system prompt; no data). */
export const CONTEXT_NOT_REPEATED =
  '[Data from the app was attached to this question and is not repeated.]';

/**
 * What the user's text looks like to the model: attached data first, then the question. Only the last question of a
 * request carries its attachment (`withContext`): it is the one the user just saw in the preview for this engine. An
 * earlier one keeps a fixed marker, so data shown once is never sent again to another engine without a new preview.
 */
export function userContent(
  message: Pick<Message, 'content' | 'context'>,
  withContext = true,
): string {
  if (!message.context) return message.content;
  return withContext
    ? `Daten aus der App (nur lesen, nicht erfinden):\n${message.context}\n\nFrage: ${message.content}`
    : `${message.content}\n\n${CONTEXT_NOT_REPEATED}`;
}

/**
 * Whether a question's attached data may go to `engine`: only to the engine its preview was shown for. A question
 * without `contextEngine` (older, synced) counts as `local`, so its data never goes to the cloud without a new preview.
 */
export function contextGoesTo(
  message: Pick<Message, 'context' | 'contextEngine'>,
  engine: ChatEngine | null,
): boolean {
  return !!engine && !!message.context && (message.contextEngine ?? 'local') === engine;
}

/** The last question in `byTime` order (the one a request answers). */
function lastQuestionOf<T extends Pick<Stored<Message>, 'createdAt' | 'role'>>(
  messages: readonly T[],
): T | undefined {
  return [...messages]
    .sort(byTime)
    .filter((m) => m.role === 'user')
    .at(-1);
}

/** What an earlier answer built on app data carries when the history goes to another engine (English, no data). */
export const ANSWER_NOT_REPEATED = '[An answer built on data from the app is not repeated.]';

/**
 * An answer as the model sees it in the history: the fixed marker when it was built on app data for another engine
 * than `target` (or no target is known), and one line for a confirmed or cancelled proposal (never its entry or
 * target).
 */
export function assistantContent(
  message: Pick<Message, 'content' | 'dataEngine' | 'proposal'>,
  target: ChatEngine | null,
): string {
  const text =
    message.dataEngine && message.dataEngine !== target ? ANSWER_NOT_REPEATED : message.content;
  const p = message.proposal;
  const line =
    p?.state === 'confirmed'
      ? `[propose_actions: confirmed ${p.confirmed ?? 0}]`
      : p?.state === 'cancelled'
        ? '[propose_actions: cancelled]'
        : '';
  return [text.trim() ? text : '', line].filter(Boolean).join('\n');
}

/**
 * The stored messages as strictly alternating turns that start and end with the user (providers
 * reject anything else): neighbours of the same role are joined, a leading answer is dropped. Only
 * the last question carries its attached data (`userContent`), and only when `engine` (the one the request goes to)
 * is the engine it was previewed for (`contextGoesTo`); otherwise it keeps the fixed marker. `null`: no question
 * carries its data (a summary for a new chat, or a router request: the access layer looks data up itself).
 * `target`: the engine the request goes to, for the answers (default `engine`): an answer built on app data for
 * another engine keeps a fixed marker (`assistantContent`).
 */
export function toTurns(
  messages: readonly Stored<Message>[],
  engine: ChatEngine | null,
  target: ChatEngine | null = engine,
): Turn[] {
  const sorted = [...messages].sort(byTime);
  const lastQuestion = lastQuestionOf(sorted);
  const turns: Turn[] = [];
  for (const m of sorted) {
    const content =
      m.role === 'user'
        ? userContent(m, m === lastQuestion && contextGoesTo(m, engine))
        : assistantContent(m, target);
    const last = turns[turns.length - 1];
    if (last && last.role === m.role) last.content += `\n\n${content}`;
    else turns.push({ role: m.role, content });
  }
  while (turns.length > 0 && turns[0]!.role !== 'user') turns.shift();
  while (turns.length > 0 && turns[turns.length - 1]!.role !== 'user') turns.pop();
  return turns;
}

/**
 * Character counts of what one answer was asked with: `system` is the system prompt, `attachments`
 * the attached data sent (the last question's only and only to its own engine, see `toTurns`), `question` the last question's own text, `history` the
 * rest of the turns (earlier turns plus the fixed wrapper text). The four add up to the system
 * prompt plus all turn contents.
 */
export function inputCharsOf(
  system: string,
  messages: readonly Pick<
    Stored<Message>,
    'role' | 'content' | 'context' | 'contextEngine' | 'createdAt'
  >[],
  turns: readonly Pick<Turn, 'content'>[],
  engine: ChatEngine | null,
  /** Result characters of the lookups sent for this answer (router: they count as attachments). */
  lookupChars = 0,
): InputChars {
  // The same last question as `toTurns`; its data counts only when it was sent (`contextGoesTo`).
  const lastQuestion = lastQuestionOf(messages);
  const attachments =
    (lastQuestion && contextGoesTo(lastQuestion, engine)
      ? (lastQuestion.context?.length ?? 0)
      : 0) + lookupChars;
  const question = lastQuestion?.content.length ?? 0;
  const total = turns.reduce((n, turn) => n + turn.content.length, 0) + lookupChars;
  return {
    system: system.length,
    history: Math.max(0, total - attachments - question),
    attachments,
    question,
  };
}

/** First words of the first message, as the automatic title. */
export function autoTitle(text: string, max = 40): string {
  const line = text.trim().split('\n')[0]!.replace(/\s+/g, ' ');
  if (!line) return 'Neuer Chat';
  if (line.length <= max) return line;
  const cut = line.slice(0, max);
  const space = cut.lastIndexOf(' ');
  return `${(space > 15 ? cut.slice(0, space) : cut).trimEnd()} …`;
}

export function sortThreads<T extends Pick<Thread, 'pinned'> & { updatedAt: number }>(
  threads: readonly T[],
): T[] {
  return [...threads].sort(
    (a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt,
  );
}

export function searchThreads(
  threads: readonly Stored<Thread>[],
  messages: readonly Stored<Message>[],
  query: string,
): Stored<Thread>[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...threads];
  const hits = new Set(
    messages.filter((m) => m.content.toLowerCase().includes(q)).map((m) => m.threadId),
  );
  return threads.filter((t) => t.title.toLowerCase().includes(q) || hits.has(t.id));
}

/** Markdown of one chat for "Exportieren" (what the user sees, without attached data). */
export function exportMarkdown(
  thread: Pick<Thread, 'title'>,
  messages: readonly Stored<Message>[],
  names: { user: string; assistant: string; thinking?: string } = {
    user: 'Du',
    assistant: 'Assistent',
  },
  /** Thinking summaries only when the user chose to include them. */
  withThinking = false,
): string {
  const sorted = [...messages].sort(byTime);
  const parts = sorted.map((m) => {
    const day = formatDay(toDateString(new Date(m.createdAt)), 'dd.MM.yyyy');
    const thought =
      withThinking && m.thinking
        ? `> **${names.thinking ?? 'Nachdenken'}**\n>\n${m.thinking
            .split('\n')
            .map((l) => `> ${l}`.trimEnd())
            .join('\n')}\n\n`
        : '';
    return `**${names[m.role]}** · ${day}\n\n${thought}${m.content}`;
  });
  return `# ${thread.title}\n\n${parts.join('\n\n---\n\n')}\n`;
}

/** Threads whose last activity is older than `days` (0 = keep forever); pinned ones stay. */
export function expiredThreads(
  threads: readonly Stored<Thread>[],
  days: number,
  at: number,
): Stored<Thread>[] {
  if (days <= 0) return [];
  const limit = at - days * 86_400_000;
  return threads.filter((t) => !t.pinned && t.updatedAt < limit);
}

/** Agent options a new chat starts with, from the module settings ('' = provider default). */
export function agentDefaults(prefs: unknown): Pick<Thread, 'effort' | 'maxTokens'> {
  const p = (prefs ?? {}) as { defaultEffort?: string; defaultLength?: string };
  const effort = EFFORTS.find((e) => e === p.defaultEffort);
  const maxTokens = Number(p.defaultLength) || undefined;
  return { ...(effort ? { effort } : {}), ...(maxTokens ? { maxTokens } : {}) };
}

/** "1.234 Token · ca. 0,0123 $" of a chat in the list; nothing before its first answer. */
export function threadUsage(x: {
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
}): string | undefined {
  const tokens = x.tokensIn + x.tokensOut;
  if (tokens === 0) return undefined;
  const int = numberFormat({ maximumFractionDigits: 0 });
  const usd =
    x.costUsd > 0
      ? numberFormat({ minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(x.costUsd)
      : undefined;
  return tChat.listUsage(int.format(tokens), usd);
}
