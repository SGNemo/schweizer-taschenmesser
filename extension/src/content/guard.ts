/**
 * Clickjacking guard of the overlay. The page owns the DOM around the overlay host: it can hide,
 * cover, fade or move it to trick a click. A click in the overlay only counts when
 * - it is a real user event (`isTrusted`),
 * - the overlay part was shown, moved or re-shown at least `delayMs` ago (the overlay restarts
 *   the clock when the page toggles the host's popover or touches its attributes),
 * - the host is still attached, still in the top layer and still has exactly the inline style
 *   the extension gave it (a page stylesheet cannot override it, a page script can only change it),
 * - the host is rendered and not faded out (`checkVisibility`), and
 * - the topmost element at the click point (for a keyboard activation: at the centre of the
 *   activated button) is the overlay host.
 * Every check fails closed when the browser lacks the API (Chrome 116+ has them all).
 * Not covered: a decoy the page lays over the overlay with `pointer-events: none`, or a cover it
 * takes away just before the click, both in a top-layer element it opens after ours (see
 * docs/security/VAULT-EXTENSION.md).
 */

/** Inline style of the host: `!important` inline beats every page stylesheet. */
export const HOST_STYLE = [
  'all: initial !important',
  'display: block !important',
  'position: fixed !important',
  'top: 0px !important',
  'left: 0px !important',
  'width: 0px !important',
  'height: 0px !important',
  'margin: 0px !important',
  'padding: 0px !important',
  'border: 0px !important',
  'overflow: visible !important',
  'pointer-events: none !important',
].join('; ');

export interface ClickLike {
  isTrusted: boolean;
  /** 0 for a keyboard activation (Enter, Space), ≥ 1 for a pointer click. */
  detail: number;
  clientX: number;
  clientY: number;
  target: EventTarget | null;
}

export interface GuardContext {
  host: HTMLElement;
  /** The style attribute as the extension set it (read back once after setting it). */
  hostStyle: string;
  /** When the clicked part (panel or key button) was shown or last moved. */
  shownAt: number;
  now: number;
  delayMs: number;
}

export function clickAllowed(event: ClickLike, ctx: GuardContext): boolean {
  const { host } = ctx;
  if (!event.isTrusted) return false;
  if (ctx.now - ctx.shownAt < ctx.delayMs) return false;
  if (!host.isConnected) return false;
  if (host.getAttribute('style') !== ctx.hostStyle) return false;
  if (typeof host.showPopover !== 'function' || !host.matches(':popover-open')) return false;
  if (
    typeof host.checkVisibility !== 'function' ||
    // Both spellings: the older ones are what Chrome before 121 understands.
    !host.checkVisibility({
      opacityProperty: true,
      visibilityProperty: true,
      checkOpacity: true,
      checkVisibilityCSS: true,
    })
  ) {
    return false;
  }
  // Retargeted: a point on the overlay yields the host, a point on a page element that element.
  let x = event.clientX;
  let y = event.clientY;
  if (event.detail === 0) {
    if (!(event.target instanceof Element)) return false;
    const r = event.target.getBoundingClientRect();
    x = r.left + r.width / 2;
    y = r.top + r.height / 2;
  }
  if (document.elementFromPoint(x, y) !== host) return false;
  return true;
}
