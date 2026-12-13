import { useLayoutEffect, useRef } from 'react';
import { isTypingTarget, singleKeyAllowed } from '@/core/keyboard/typing';
import { PLAIN_MAIL_KEYS, SHIFT_MAIL_KEYS, type MailKey } from './keys';

/**
 * Keyboard shortcuts of the mail page, close to Gmail's (module setting „Tastenkürzel“, on by default):
 *
 *  c  new mail              /  search              u  back to the list        x  select the focused row
 *  o  open the focused row  e  archive             #  trash (asks)            !  spam (asks)
 *  s  star / unstar         r  reply               a  reply all               f  forward
 *  Shift+I  mark read       Shift+U  mark unread
 *
 * The table lives in `keys.ts` (the `?` sheet lists it from there).
 *
 * J/K (next/previous row) and ? (shortcut sheet) stay the app's own. Nothing fires while typing, with
 * Ctrl/Alt/Meta, or while a dialog is open; every key does what its button does, so whatever asks first
 * still asks first.
 */
type KeyLike = Pick<
  KeyboardEvent,
  'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'target' | 'defaultPrevented'
> &
  Partial<Pick<KeyboardEvent, 'isComposing' | 'repeat'>>;

/** Which mail action a key press asks for; `undefined` for anything that is not a mail shortcut here. */
export function mailKeyOf(e: KeyLike): MailKey | undefined {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.repeat)
    return undefined;
  if (isTypingTarget(e.target)) return undefined;
  if (!singleKeyAllowed(e)) return undefined; // single-character shortcuts switched off app-wide
  if (typeof document !== 'undefined' && document.querySelector('dialog[open]')) return undefined;
  if (e.shiftKey && SHIFT_MAIL_KEYS[e.key.toLowerCase()])
    return SHIFT_MAIL_KEYS[e.key.toLowerCase()];
  // `#`, `!` and `/` need Shift on many layouts (German: Shift+7 is `/`); letters must come without it.
  if (e.key === '#' || e.key === '!' || e.key === '/') return PLAIN_MAIL_KEYS[e.key];
  if (e.shiftKey) return undefined;
  return PLAIN_MAIL_KEYS[e.key.toLowerCase()];
}

/**
 * Listens for the given mail keys while `enabled`. The listener sits in the capture phase, so a key the
 * mail page uses is handled once; the app's own E (open the focused row) steps aside while an open mail
 * carries `data-shortcut-scope="mail"` (`core/keyboard/shortcuts.ts`). Keys without a handler pass through.
 */
export function useMailKeys(
  enabled: boolean,
  handlers: Partial<Record<MailKey, () => void>>,
): void {
  const latest = useRef(handlers);
  // Layout effects, not passive ones: the listener must be in place in the same commit that shows the
  // buttons. A passive effect runs a moment after paint, and React only flushes pending ones before events
  // that pass its own root listener; this one sits on the window (capture), so the first key could be lost.
  useLayoutEffect(() => {
    latest.current = handlers;
  });
  useLayoutEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      const key = mailKeyOf(e);
      const run = key && latest.current[key];
      if (!run) return;
      e.preventDefault();
      e.stopPropagation();
      run();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [enabled]);
}

/** The list row that has keyboard focus (J/K move it), as its thread id. */
export function focusedThreadId(): string | undefined {
  const row = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-row]');
  return row?.querySelector<HTMLElement>('[data-thread-id]')?.dataset.threadId;
}
