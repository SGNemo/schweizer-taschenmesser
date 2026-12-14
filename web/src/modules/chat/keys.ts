/**
 * The chat's keys in one place: `chatKeyAction` decides (pure, tested), the pages act (`ChatView.tsx`: new chat,
 * `ThreadView.tsx`: stop and edit), and `chatShortcuts` lists them in the global `?` sheet.
 */
import type { ModuleShortcut, ModuleShortcuts } from '@/core/modules/types';
import { keyCaps } from '@/core/voice/keys';
import { t } from '@/strings';

export type ChatKey = 'newChat' | 'stop' | 'editLast';

export interface ChatKeyEvent {
  key: string;
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
}

export interface ChatKeyState {
  /** An answer is being written (Esc stops it). */
  busy: boolean;
  /** A dialog is open: it owns Esc and the keys. */
  dialogOpen: boolean;
  /** Focus is in the composer and it is empty (↑ edits the last question, like a shell). */
  composerEmpty: boolean;
  /** There is a question to edit and nothing is being written. */
  canEditLast: boolean;
  /** A new chat can be started (not while the set-up hint is the next step). */
  canCreate: boolean;
}

export function chatKeyAction(e: ChatKeyEvent, s: ChatKeyState): ChatKey | undefined {
  if (e.defaultPrevented || e.isComposing || s.dialogOpen) return undefined;
  // Ctrl+N or Alt+N (browsers keep Ctrl+N for a new window; the installed and desktop app deliver it), like notes.
  if (e.code === 'KeyN' && !e.shiftKey && !e.metaKey && e.ctrlKey !== e.altKey) {
    return s.canCreate ? 'newChat' : undefined;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return undefined;
  if (e.key === 'Escape') return s.busy ? 'stop' : undefined;
  if (e.key === 'ArrowUp' && !e.shiftKey && s.composerEmpty && s.canEditLast && !s.busy) {
    return 'editLast';
  }
  return undefined;
}

const KEYS: Readonly<Record<ChatKey, () => readonly string[]>> = {
  newChat: () => [...keyCaps('Ctrl+N'), '/', ...keyCaps('Alt+N')],
  stop: () => ['Esc'],
  editLast: () => ['↑'],
};

/** The sheet's rows; texts are read when called (render time). */
export function chatShortcutItems(): readonly ModuleShortcut[] {
  return (Object.keys(KEYS) as ChatKey[]).map((id) => ({
    id,
    keys: KEYS[id](),
    text: t.chat.keys[id],
  }));
}

export const chatShortcuts: ModuleShortcuts = {
  get title() {
    return t.chat.keys.title;
  },
  items: chatShortcutItems,
};
