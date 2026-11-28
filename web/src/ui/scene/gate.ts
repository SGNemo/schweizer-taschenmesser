import type { PicturesChoice } from '@/stores/ui';

/** How loud a card's picture is (`home` decides it per card, `data-picture` on the card wrapper; CONCEPT-HOME §4). */
export type PictureKind = 'scene' | 'sign' | 'none';

export interface PictureGate {
  scene: boolean;
  sign: boolean;
  tile: boolean;
  panorama: boolean;
}

const NONE: PictureGate = { scene: false, sign: false, tile: false, panorama: false };

/**
 * What may show (CONCEPT-KIT §5): "Aufgeräumt" nothing; "Dezent" signs and sky tiles (scenes show their sign);
 * "Verspielt" everything. A module with "Bild zeigen" off shows nothing (its cards as under "Aufgeräumt").
 */
export function pictureGate(pictures: PicturesChoice, shown = true): PictureGate {
  if (!shown || pictures === 'tidy') return NONE;
  if (pictures === 'subtle') return { scene: false, sign: true, tile: true, panorama: false };
  return { scene: true, sign: true, tile: true, panorama: true };
}

/** The kind a card asked for, narrowed by the gate: a scene the gate does not allow falls back to its sign. */
export function kindFor(asked: PictureKind, gate: PictureGate): PictureKind {
  if (asked === 'scene' && gate.scene) return 'scene';
  if ((asked === 'scene' || asked === 'sign') && gate.sign) return 'sign';
  return 'none';
}
