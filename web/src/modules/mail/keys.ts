import type { ModuleShortcut, ModuleShortcuts } from '@/core/modules/types';
import { keyCaps } from '@/core/voice/keys';
import { t } from '@/strings';

/**
 * The mail page's keys in one table: `useMailKeys.ts` reads the plain keys from it, the `?` sheet lists every
 * entry (`contributions.shortcuts` in the manifest). Kept free of React so the manifest stays light.
 */
export type MailKey =
  | 'compose'
  | 'search'
  | 'back'
  | 'select'
  | 'open'
  | 'archive'
  | 'trash'
  | 'spam'
  | 'star'
  | 'reply'
  | 'replyAll'
  | 'forward'
  | 'read'
  | 'unread';

/** Keys pressed without a modifier (`#`, `!` and `/` may need Shift on the layout; letters must not). */
export const PLAIN_MAIL_KEYS: Readonly<Record<string, MailKey>> = {
  c: 'compose',
  '/': 'search',
  u: 'back',
  x: 'select',
  o: 'open',
  e: 'archive',
  '#': 'trash',
  '!': 'spam',
  s: 'star',
  r: 'reply',
  a: 'replyAll',
  f: 'forward',
};

/** Keys that need Shift + a letter. */
export const SHIFT_MAIL_KEYS: Readonly<Record<string, MailKey>> = { i: 'read', u: 'unread' };

/** Every mail key in the order the sheet lists them (what you do first, then what changes a mail). */
const ORDER: readonly MailKey[] = [
  'compose',
  'search',
  'open',
  'back',
  'select',
  'reply',
  'replyAll',
  'forward',
  'archive',
  'star',
  'read',
  'unread',
  'trash',
  'spam',
];

function caps(key: MailKey): string[] {
  const plain = Object.entries(PLAIN_MAIL_KEYS).find(([, k]) => k === key)?.[0];
  if (plain) return [/^[a-z]$/.test(plain) ? plain.toUpperCase() : plain];
  const shifted = Object.entries(SHIFT_MAIL_KEYS).find(([, k]) => k === key)?.[0];
  return shifted ? keyCaps(`Shift+${shifted.toUpperCase()}`) : [];
}

/** The sheet's rows; texts are read when called (render time). */
export function mailShortcutItems(): readonly ModuleShortcut[] {
  return ORDER.map((id) => ({ id, keys: caps(id), text: t.mail.keys[id] }));
}

export const mailShortcuts: ModuleShortcuts = {
  get title() {
    return t.mail.keys.title;
  },
  setting: 'shortcuts',
  items: mailShortcutItems,
};
