import { expect, it } from 'vitest';
import { pictureWidget, scenePictures } from '@/ui/scene/usePictureVars';
import manifest from '../manifest';

/** Living scenes: the vault never shows a picture (root rule "accounts"; CONCEPT-KIT §4). */
it('the vault never shows a picture: no scene, sign, sky tile or place in the panorama (living scenes)', () => {
  for (const w of manifest.widgets) expect(w).not.toHaveProperty('picture');
  // and the kit refuses it at runtime, even if a manifest said otherwise
  const pictured = {
    ...manifest,
    widgets: manifest.widgets.map((w) => ({
      ...w,
      picture: { step: 2 as const, spot: 'lake' as const },
    })),
  };
  expect(scenePictures([pictured])).toEqual([]);
  expect(pictureWidget(`accounts:${manifest.widgets[0]!.id}`, [pictured])).toBeUndefined();
});
