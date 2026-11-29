import type { ReactElement } from 'react';

/** The signs of this round (CONCEPT-KIT §1): a 32 px drawing at the end of a card head that reads one datum. */
export type SignId = 'weekBars' | 'arrowBand' | 'shelf' | 'ring' | 'ticks';

/** A sign's value: numbers only – never a title, a name or an amount as text. */
export type SignValue = number | readonly number[] | null;

export interface Sign {
  /** The drawing for a value in the module's hue (`currentColor`), or null: the card keeps its grey mark. */
  render(value: SignValue): ReactElement | null;
}
