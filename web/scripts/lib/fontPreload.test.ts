import { describe, expect, it } from 'vitest';
import { fontPreloadTag, mainFontFile } from './fontPreload';

describe('font preload', () => {
  it('picks the Latin Inter file, not latin-ext', () => {
    const files = [
      'assets/inter-latin-ext-wght-normal-DO1Apj_S.woff2',
      'assets/inter-latin-wght-normal-Dx4kXJAl.woff2',
      'assets/main-CZRNAGox.js',
    ];
    expect(mainFontFile(files)).toBe('assets/inter-latin-wght-normal-Dx4kXJAl.woff2');
    expect(mainFontFile(['assets/main.js'])).toBeUndefined();
  });

  it('builds a crossorigin font preload', () => {
    expect(fontPreloadTag('assets/inter.woff2')).toBe(
      '<link rel="preload" href="/assets/inter.woff2" as="font" type="font/woff2" crossorigin />',
    );
  });
});
