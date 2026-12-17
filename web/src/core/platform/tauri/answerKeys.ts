/**
 * Device-local memory of which Android notification id belongs to which answerable reminder key (localStorage,
 * never synced). A button tap („Erledigt“, „+15 Min“) comes back with the notification id only (the plugin hands
 * no payload through the intent), so the key is kept here until two days after the reminder's time.
 */
import { now } from '@/core/time/now';

export const ANSWER_KEYS_KEY = 'tm-native-answer-keys';

/** How long a key stays answerable after its time: a notice left in the shade over a night still works. */
const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

type Entry = [id: number, key: string, at: number];

function read(): Entry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(ANSWER_KEYS_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is Entry =>
        Array.isArray(e) &&
        Number.isInteger(e[0]) &&
        typeof e[1] === 'string' &&
        typeof e[2] === 'number',
    );
  } catch {
    return [];
  }
}

/** Adds (or refreshes) the given ids and drops entries older than two days. */
export function rememberAnswerKeys(entries: readonly Entry[]): void {
  const cut = now() - KEEP_MS;
  const all = new Map<number, Entry>();
  for (const e of [...read(), ...entries]) if (e[2] > cut) all.set(e[0], e);
  try {
    localStorage.setItem(ANSWER_KEYS_KEY, JSON.stringify([...all.values()]));
  } catch {
    // storage full or blocked: a tap then finds no key and the reminder simply stays open
  }
}

/** The reminder key of a notification id, or `undefined` (unknown or too old). */
export function answerKeyOf(id: number): string | undefined {
  return read().find((e) => e[0] === id)?.[1];
}
