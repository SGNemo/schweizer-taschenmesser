/**
 * Side-effect-free checks of the content script: the popup's fill command, the origin it was
 * checked for, and whether a form submit came from the user. Kept apart from `main.ts` (which
 * wires listeners on load) so they can be tested alone.
 */
import type { ContentCommand } from '../lib/messages';

/**
 * Tiny strict check (the content script stays free of schema libraries to load fast on every page).
 * Anything that is not exactly a `do-fill` with string fields is not a command.
 */
export function asCommand(message: unknown): ContentCommand | undefined {
  if (typeof message !== 'object' || message === null) return undefined;
  const m = message as Record<string, unknown>;
  const keys = Object.keys(m).sort().join(',');
  if (
    m.type === 'do-fill' &&
    keys === 'entryId,origin,type' &&
    typeof m.origin === 'string' &&
    m.origin.length <= 2048 &&
    typeof m.entryId === 'string' &&
    m.entryId.length > 0 &&
    m.entryId.length <= 64
  ) {
    return { type: 'do-fill', origin: m.origin, entryId: m.entryId };
  }
  return undefined;
}

/**
 * True if `expected` (the origin the service worker checked) is the origin of this document.
 * Scheme, host and port must be equal; an opaque origin never matches. Case and a trailing dot
 * are ignored because the service worker's value went through `normalizeOrigin` (vault-core,
 * via `pageOriginOf`) while `location.origin` is the browser's raw serialisation.
 */
export function isThisOrigin(expected: string, here: string = location.origin): boolean {
  const host = (u: URL) => u.hostname.replace(/\.$/, '').toLowerCase();
  try {
    const a = new URL(expected);
    const b = new URL(here);
    return (
      (a.protocol === 'https:' || a.protocol === 'http:') &&
      a.protocol === b.protocol &&
      host(a) === host(b) &&
      a.port === b.port
    );
  } catch {
    return false; // 'null' (opaque origin) or garbage
  }
}

/** How long a user's click on a submit button, or Enter in a field, allows one submit. */
export const SUBMIT_GESTURE_MS = 5000;
let gesture: { form: HTMLFormElement; at: number } | undefined;

type GestureEvent = Pick<Event, 'isTrusted' | 'target' | 'type'> & {
  composedPath?: () => EventTarget[];
};

const isSubmitControl = (el: Element): boolean =>
  el instanceof HTMLButtonElement
    ? el.type === 'submit'
    : el instanceof HTMLInputElement
      ? el.type === 'submit' || el.type === 'image'
      : el.localName.includes('-') && el.getAttribute('type') === 'submit'; // e.g. `<sl-button type="submit">`

/**
 * The form a click on a submit control, or Enter in a field, submits. Walks the composed path, so
 * a native button inside a web component's shadow root (which has no form of its own) leads to
 * the component host, the element the page put into the form.
 */
function submittedForm(event: GestureEvent): HTMLFormElement | null {
  const path = event.composedPath?.() ?? [event.target];
  for (const node of path) {
    if (!(node instanceof Element)) continue;
    if (node instanceof HTMLFormElement) return null; // reached the form: no control on the way
    if (event.type === 'keydown') {
      if (node instanceof HTMLInputElement && node.form) return node.form;
      continue;
    }
    if (!isSubmitControl(node)) continue;
    const form =
      node instanceof HTMLButtonElement || node instanceof HTMLInputElement
        ? node.form
        : node.closest('form');
    if (form) return form;
  }
  return null;
}

/**
 * A real click on a submit button or Enter in a field of a form arms one submit of that form.
 * `element.click()` and dispatched events from a page script are not `isTrusted`; a click into a
 * text field arms nothing.
 */
export function noteUserInput(event: GestureEvent): void {
  if (!event.isTrusted) return;
  if (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Enter') return;
  const form = submittedForm(event);
  if (form) gesture = { form, at: performance.now() };
}

/**
 * The form of a submit the user caused, or null. A page script can dispatch `submit`, and
 * `requestSubmit()` or `button.click()` even fire a trusted one, with values of its choosing; it
 * would learn through the save card whether they match a stored entry. So a submit counts only
 * after a user gesture for that form, and one gesture allows one submit.
 */
export function userSubmitForm(event: Pick<Event, 'isTrusted' | 'target'>): HTMLFormElement | null {
  if (!event.isTrusted) return null;
  const form = event.target instanceof HTMLFormElement ? event.target : null;
  if (!form) return null;
  const g = gesture;
  gesture = undefined;
  if (!g || g.form !== form || performance.now() - g.at > SUBMIT_GESTURE_MS) return null;
  return form;
}
