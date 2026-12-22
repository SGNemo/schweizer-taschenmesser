/**
 * Global keyboard shortcuts (DESIGN-SPEC § 8). Single letters never fire while typing, with a
 * modifier held, or while a dialog is open, and not at all when single-character shortcuts are
 * switched off (Einstellungen → Tastenkürzel, WCAG 2.1.4); `Ctrl+Z` leaves text fields to the browser.
 *
 *  N                quick capture            G then H/P/G/A/W/T   go to Heute/Planen/Geld/Haushalt/Wissen/Tresor
 *  J/K or ↓/↑       next / previous row      E                    edit the focused row (`data-row-edit`, else open it)
 *  Space            tick the focused row (`data-row-tick`)         /   focus the list search (`data-list-search`)
 *  ?                shortcut sheet           Ctrl+Z               undo the last action
 *  Delete           delete the focused row; handled by the row itself in `ui/Patterns.tsx` (ItemRow), not here
 *  T then letter    open a tool (`TOOL_CHORDS` in `map.ts`; only tools that are on)
 *  F2 F3 F6–F10     top actions, rebindable (`map.ts`; defaults F2, F3, F8, F9, F10 – F6/F7 start free,
 *                   the browser uses them). An assigned key works inside text fields too (it types
 *                   nothing) and then replaces the browser's own meaning of that key in the app.
 *                   F2 on a focused row that can be renamed (`data-row-rename`) is left to the row: it edits the title
 *  F4 (settable)    voice input: hold to talk or tap, tap again to finish; Esc cancels. Works inside
 *                   text fields too and is wired in `layout/voice/useVoiceKey.ts` (it needs key up).
 */
import { now } from '@/core/time/now';
import { keyOf, keyString } from '@/core/voice/keys';
import { isSingleCharKey, isToolChordLetter, TOOL_CHORDS, type FKeyAction } from './map';
import { isTypingTarget } from './typing';

/** How long after `G` the second key may follow. */
export const CHORD_MS = 1200;

/** Second key of the `G` chord → destination. `h` is the home screen; areas are filled in by the shell. */
export const CHORD_LETTERS = {
  h: 'home',
  p: 'plan',
  g: 'money',
  a: 'household',
  w: 'knowledge',
  t: 'vault',
} as const;

export interface ShortcutContext {
  /** Path for a chord letter, or undefined when that area is not available. */
  destination(letter: keyof typeof CHORD_LETTERS): string | undefined;
  go(to: string): void;
  quickAdd(): void;
  showShortcuts(): void;
  undo(): void;
  /** Whether the tool exists and is switched on. */
  toolAvailable(toolId: string): boolean;
  openTool(toolId: string): void;
  /** Current F-key map: key (`F8`) → action. Read at key time, so a change applies at once. */
  fkeys(): Readonly<Record<string, FKeyAction>>;
  runAction(action: FKeyAction): void;
  /** Whether single-character shortcuts are on. Read at key time. Absent = on. */
  singleKeys?(): boolean;
}

type Key = Pick<
  KeyboardEvent,
  'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey' | 'target' | 'defaultPrevented'
> &
  Partial<Pick<KeyboardEvent, 'repeat'>> &
  Partial<Pick<KeyboardEvent, 'preventDefault' | 'stopPropagation'>>;

/** Rows on the page that can be seen (not inside a `hidden` or `display: none` container). */
const rows = (): HTMLElement[] =>
  [...document.querySelectorAll<HTMLElement>('main [data-row]')].filter(
    (el) => !el.closest('[hidden]') && getComputedStyle(el).display !== 'none',
  );

function moveRow(delta: 1 | -1): void {
  const list = rows();
  if (list.length === 0) return;
  const current = list.findIndex(
    (el) => el === document.activeElement || el.contains(document.activeElement),
  );
  const next =
    current < 0
      ? delta > 0
        ? 0
        : list.length - 1
      : Math.min(list.length - 1, Math.max(0, current + delta));
  const el = list[next]!;
  el.focus();
  el.scrollIntoView?.({ block: 'nearest' });
}

const focusedRowItem = (): HTMLElement | null =>
  (document.activeElement as HTMLElement | null)?.closest('[data-row]')?.closest('li') ?? null;

/** How many frames a ticked row may take to leave its list (the write, the live query, its exit). */
const LEAVE_FRAMES = 90;

/**
 * Keeps the place in a list when the focused row is ticked and leaves it: the next row (at the end the previous one)
 * gets the focus, so J/K and Space go on from here. A row that stays, or a focus that moved on, is left alone.
 */
function placeKeeper(): () => void {
  const own = document.activeElement;
  const list = rows();
  const at = list.findIndex((el) => el === own);
  return () => {
    if (!own || at < 0) return;
    const neighbours = [...list.slice(at + 1), ...list.slice(0, at).reverse()];
    let frames = 0;
    const check = () => {
      if (own.isConnected) {
        if (document.activeElement === own && ++frames < LEAVE_FRAMES) requestAnimationFrame(check);
        return;
      }
      if (document.activeElement && document.activeElement !== document.body) return;
      neighbours.find((el) => el.isConnected)?.focus();
    };
    requestAnimationFrame(check);
  };
}

/** Builds the `keydown` handler (pure of React, so it can be tested directly). */
export function createShortcutHandler(ctx: ShortcutContext): (e: Key) => void {
  let chord: { kind: 'g' | 't'; at: number } | null = null;
  return (e) => {
    if (e.defaultPrevented) return;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    const typing = isTypingTarget(e.target);

    // F-keys: bare, also in text fields and dialogs (they type nothing). A key recorder owns every
    // key while it records; a held key does not repeat the action.
    if (/^F\d{1,2}$/.test(key) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) {
      if ((e.target as Element | null)?.closest?.('[data-hotkey-recording]')) return;
      // Rename in the row (ItemRow `onRename`): the row's own key wins over the F2 top action.
      if (key === 'F2' && !typing && focusedRowItem()?.hasAttribute('data-row-rename')) return;
      const action = ctx.fkeys()[key];
      if (!action) return;
      e.preventDefault?.();
      if (!e.repeat) ctx.runAction(action);
      return;
    }

    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && key === 'z') {
      if (typing) return; // text undo belongs to the field
      e.preventDefault?.();
      ctx.undo();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || typing) return;
    if (document.querySelector('dialog[open]')) return;
    if (isSingleCharKey(e) && ctx.singleKeys?.() === false) {
      chord = null;
      return;
    }

    if (chord !== null) {
      const { kind, at } = chord;
      const fresh = now() - at <= CHORD_MS;
      chord = null;
      if (fresh && kind === 't' && isToolChordLetter(key)) {
        const id = TOOL_CHORDS[key];
        if (ctx.toolAvailable(id)) {
          e.preventDefault?.();
          e.stopPropagation?.();
          ctx.openTool(id);
        }
        return;
      }
      if (fresh && kind === 'g' && key in CHORD_LETTERS) {
        const to = ctx.destination(key as keyof typeof CHORD_LETTERS);
        if (to) {
          e.preventDefault?.();
          e.stopPropagation?.(); // module shortcuts (accounts: P, T) must not see the second key
          ctx.go(to);
        }
        return;
      }
    }

    switch (key) {
      case 'g':
        chord = { kind: 'g', at: now() };
        return;
      case 't':
        // The vault's entry view owns T (copy the code): the chord stays out of its way there.
        if (!document.querySelector('[data-shortcut-scope="entry"]'))
          chord = { kind: 't', at: now() };
        return;
      case 'n':
        e.preventDefault?.();
        ctx.quickAdd();
        return;
      case '?':
        e.preventDefault?.();
        ctx.showShortcuts();
        return;
      case 'j':
        moveRow(1);
        return;
      case 'k':
        moveRow(-1);
        return;
      case 'ArrowDown':
      case 'ArrowUp': {
        // Arrows only drive the list once a row has focus; elsewhere they scroll as usual.
        if (!(document.activeElement as HTMLElement | null)?.closest('[data-row]')) return;
        e.preventDefault?.();
        moveRow(key === 'ArrowDown' ? 1 : -1);
        return;
      }
      case 'e': {
        // An open mail with Gmail-style keys owns E (archive), like the vault's entry owns T.
        if (document.querySelector('[data-shortcut-scope="mail"]')) return;
        // The row's own edit hook, else its main button (which opens the editor).
        const item = focusedRowItem();
        (
          item?.querySelector<HTMLElement>('[data-row-edit]') ??
          item?.querySelector<HTMLElement>('button[data-row]')
        )?.click();
        return;
      }
      case ' ': {
        const tick = focusedRowItem()?.querySelector<HTMLElement>('[data-row-tick]');
        if (!tick) return;
        e.preventDefault?.();
        const keepPlace = placeKeeper();
        tick.click();
        keepPlace();
        return;
      }
      case '/': {
        const search = document.querySelector<HTMLElement>('[data-list-search]');
        if (!search) return;
        e.preventDefault?.();
        search.focus();
        return;
      }
    }
  };
}

/** Whether a key event is the configured voice key (`F4`, `Alt+M`); an empty setting never matches. */
export function matchesVoiceKey(e: Parameters<typeof keyString>[0], key: string): boolean {
  return key !== '' && keyString(e) === key;
}

/** Key up of the voice key's main key (modifiers may already be released). */
export function releasesVoiceKey(e: Parameters<typeof keyOf>[0], key: string): boolean {
  return key !== '' && keyOf(e) === key.split('+').pop();
}

/**
 * Apple keyboards (macOS, iPadOS): Option+letter types characters there (on a German Mac, Option+L
 * is „@“), so Alt+letter shortcuts stay off.
 */
export const IS_APPLE =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(
    (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      navigator.platform,
  );

/** Whether Alt+L (reading aid on/off) exists on this device. */
export const readAidKeyActive = (apple = IS_APPLE): boolean => !apple;

/** The reading-aid key in the form of `FIXED_SHORTCUTS` (`fixed.ts` takes it from here). */
export const READ_AID_COMBO = 'Alt+L';

/**
 * Whether a row of key caps (`t.shortcuts.items[].keys`) is the reading-aid key: Alt or Option
 * (any case, any catalog) plus L. Matched by meaning, not by one spelling of the caps.
 */
export function isReadAidKeys(keys: readonly string[]): boolean {
  if (keys.length !== 2) return false;
  const [mod, key] = keys.map((k) => k.trim().toLowerCase());
  return (mod === 'alt' || mod === 'option' || mod === '⌥') && key === 'l';
}

type KeyLike = Pick<
  KeyboardEvent,
  'code' | 'altKey' | 'ctrlKey' | 'metaKey' | 'shiftKey' | 'target' | 'defaultPrevented'
>;

/**
 * Alt+L switches the reading aid: layout-independent via `code`, never in a text field (Alt+L may
 * type a character there, e.g. on AltGr layouts) and never on Apple keyboards.
 */
export function isReadAidKey(e: KeyLike, apple = IS_APPLE): boolean {
  if (apple || e.defaultPrevented) return false;
  if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyL') return false;
  return !isTypingTarget(e.target);
}
