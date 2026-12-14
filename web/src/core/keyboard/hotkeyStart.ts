import { useSyncExternalStore } from 'react';
import type { HotkeyError } from '@/core/platform';

/** The system-wide keys the shell registers by itself from a stored setting. */
export type StartKey = 'snip' | 'voice' | 'capture' | 'vault';

/** A stored key the shell could not register (another program owns it, or the shell refused it). */
export interface StartKeyIssue {
  accelerator: string;
  code: HotkeyError;
}

/**
 * What happened when the shell registered a stored key on its own (app start, the tool switched on,
 * the language changed): per key the last refusal, or nothing. In memory only, so it is reported
 * again on the next start if the key is still taken there; the settings field shows it as a single
 * line instead of the key silently doing nothing. Never a toast or a repeated notice.
 */
const issues = new Map<StartKey, StartKeyIssue>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Records the outcome of registering `accelerator` for `key`; success (or no key) clears it. */
export function reportStartKey(key: StartKey, accelerator: string, code: HotkeyError | null): void {
  const had = issues.get(key);
  if (accelerator && code) {
    if (had?.accelerator === accelerator && had.code === code) return;
    issues.set(key, { accelerator, code });
  } else {
    if (!had) return;
    issues.delete(key);
  }
  emit();
}

export const startKeyIssue = (key: StartKey): StartKeyIssue | null => issues.get(key) ?? null;

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The refusal for `key` while it still concerns the key that is set (`value`), else null. */
export function useStartKeyIssue(key: StartKey | undefined, value: string): StartKeyIssue | null {
  const issue = useSyncExternalStore(subscribe, () => (key ? (issues.get(key) ?? null) : null));
  return issue && issue.accelerator === value ? issue : null;
}

/** Tests only. */
export function resetStartKeys(): void {
  issues.clear();
  emit();
}
