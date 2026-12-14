import { isSingleCharKey, singleKeysOn } from './map';
import { currentShortcutPrefs } from './prefs';

/** `<input>` types where a key press edits the value; checkboxes, buttons, sliders etc. do not. */
const NON_TEXT_INPUTS = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'reset',
  'range',
  'color',
  'file',
  'image',
]);

/** True for fields where a letter key is text, not a shortcut (text inputs, selects, textareas, editable content). */
export function isTypingTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el.tagName === 'INPUT') return !NON_TEXT_INPUTS.has((el as HTMLInputElement).type);
  return ['TEXTAREA', 'SELECT'].includes(el.tagName);
}

/**
 * For key handlers of modules and the shell: false when the press is a single-character shortcut
 * and those are switched off (Einstellungen → Tastenkürzel). Keys that act only on the focused
 * control (a row's M, the stage's S/P) need not ask (WCAG 2.1.4 exempts them).
 */
export const singleKeyAllowed = (
  e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey'>,
): boolean => !isSingleCharKey(e) || singleKeysOn(currentShortcutPrefs());
