import type { BlockId, SizeView } from './sizeMemory';

/**
 * The height a block above the overview's grid reserves on a first start (P5 b, item 1: nothing noted for this view
 * and width, `memory.sizes === undefined`): its smallest form that still shows something, measured on the seed
 * (2026-12): the day lines with two lines, the strip's heading with one card, the agenda's heading with one row. A block
 * that turns out larger grows once, together with the others (`blocksReady`); one that shows nothing gives its space
 * back in the same step. In rem, so it follows the text size. `narrow`: the phone form (`WIDE_QUERY` does not match);
 * the overview takes the defaults on wide windows only for now (`Home.tsx`: the phone form failed the CLS gate).
 * `undefined`: no default (the block is not on in this view).
 */
export function defaultBlockHeight(
  block: BlockId,
  view: SizeView,
  narrow: boolean,
): string | undefined {
  switch (block) {
    case 'lines':
    case 'linesZone':
      // only „Kurz“ has the day lines
      return view === 'calm' ? (narrow ? '9.6rem' : '5.75rem') : undefined;
    case 'strip':
      return '6.6rem';
    case 'agenda':
      return narrow ? '9.4rem' : '9.9rem';
  }
}
