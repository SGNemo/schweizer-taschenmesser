import type { BlockId, SizeView } from './sizeMemory';

/** The page's two forms: a wide window (`WIDE_QUERY`) or the phone form, where the blocks stand over the full width. */
export type BlockForm = 'wide' | 'phone';

/**
 * The height a block above the overview's grid reserves on a first start (P5 b, item 1: nothing noted for this view
 * and width, `memory.sizes === undefined`). A block that turns out larger or smaller swaps once, together with the
 * others (`blocksReady`, `swapHeld`); one that shows nothing gives its space back in the same step. In rem, so it
 * follows the text size. `undefined`: no default (the block is not on in this view).
 *
 * Wide windows: the smallest form that still shows something, measured on the seed (2026-12): the day lines with two
 * lines, the strip's heading with one card, the agenda's heading with one row. The cards stand beside and below the
 * blocks in several columns, so a block that grows moves little of the page.
 *
 * The phone form (P5 c): the blocks stand over the full width above every card, and the swap moves everything under
 * them by the full difference: the smallest forms moved the page by 250 px („Kurz“) and more (cold CLS 0.15–0.20 at
 * 412 px, CPU 4×). Here the defaults are the blocks' full forms on the seed at 412 px: the lines 205 px, the strip
 * 246 px in „Kurz“ (381 in „Ausführlich“), the agenda 733 px; measured, smaller ones fail (lines 10 rem / strip 14 rem
 * in „Kurz“: CLS up to 0.12). In „Ausführlich“ strip and agenda together reach below the screen's fold, so the cards
 * stand out of sight until the swap. Without data the blocks' data is read before the welcome card's answer, so no
 * default ever stands there.
 */
export function defaultBlockHeight(
  block: BlockId,
  view: SizeView,
  form: BlockForm = 'wide',
): string | undefined {
  const phone = form === 'phone';
  switch (block) {
    case 'lines':
    case 'linesZone':
      // only „Kurz“ has the day lines
      return view === 'calm' ? (phone ? '12.75rem' : '5.75rem') : undefined;
    case 'strip':
      return phone ? '15.25rem' : '6.6rem';
    case 'agenda':
      return phone ? '24rem' : '9.9rem';
  }
}
