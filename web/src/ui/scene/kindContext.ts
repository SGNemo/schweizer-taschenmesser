import { createContext, useContext } from 'react';
import type { PictureKind } from './gate';

/**
 * The kind `home` gives a card (`scene | sign | none`, CONCEPT-HOME §4): `home` sets `data-picture` on the card
 * wrapper and provides the same value here; a widget outside the overview (a module page) passes its kind itself.
 */
export const PictureKindContext = createContext<PictureKind>('none');

export const usePictureKind = (): PictureKind => useContext(PictureKindContext);
