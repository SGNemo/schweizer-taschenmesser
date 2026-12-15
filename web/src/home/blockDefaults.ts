import type { BlockId, SizeView } from './sizeMemory';

/**
 * The height a block above the overview's grid reserves on a first start (P5 b, item 1: nothing noted for this view
 * and width, `memory.sizes === undefined`): its smallest form that still shows something, measured on the seed
 * (2026-12): the day lines with two lines, the strip's heading with one card, the agenda's heading with one row. A block
 * that turns out larger grows once, together with the others (`blocksReady`); one that shows nothing gives its space
 * back in the same step. In rem, so it follows the text size. Wide windows only: in the phone form the blocks stand over
 * the full width above every card and fixed defaults fit only data like the seed (412 px, CPU 4×, „Kurz“: cold CLS 0.03
 * with the seed's heights as defaults, 0.28 when the strip has nothing to show, 0.17 with one entry), so there the grid
 * waits for the blocks' data instead (`Home.tsx`, `COLD_SWAP_CAP_MS`). `undefined`: no default (the block is not on in
 * this view).
 */
export function defaultBlockHeight(block: BlockId, view: SizeView): string | undefined {
  switch (block) {
    case 'lines':
    case 'linesZone':
      // only „Kurz“ has the day lines
      return view === 'calm' ? '5.75rem' : undefined;
    case 'strip':
      return '6.6rem';
    case 'agenda':
      return '9.9rem';
  }
}
