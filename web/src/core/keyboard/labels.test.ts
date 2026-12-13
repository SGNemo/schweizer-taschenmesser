import { describe, expect, it } from 'vitest';
import { paletteKeys } from './labels';
import { DEFAULT_SHORTCUT_PREFS, withSingleKeys } from './map';

describe('palette key hints', () => {
  it('show "?" at the shortcut overview only while single-key shortcuts are on', () => {
    expect(paletteKeys(DEFAULT_SHORTCUT_PREFS, '', []).shortcuts).toEqual(['?']);
    const off = withSingleKeys(DEFAULT_SHORTCUT_PREFS, false);
    expect(paletteKeys(off, '', []).shortcuts).toBeUndefined();
  });
});
