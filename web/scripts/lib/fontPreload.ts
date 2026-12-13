/**
 * Preload of the main text font (Inter, Latin subset): without it the browser finds the font only after
 * the CSS, and the first text renders in the fallback face and then shifts. Only the Latin file: the
 * latin-ext subset loads on demand through its `unicode-range`. Pure logic; vite.config.ts feeds it the
 * emitted file names and adds the tag to the HTML pages that load the global CSS.
 */

/** Emitted Latin Inter file (`assets/inter-latin-wght-normal-<hash>.woff2`), if the build has one. */
export const mainFontFile = (fileNames: readonly string[]): string | undefined =>
  fileNames.find((f) => /(^|\/)inter-latin-wght-normal-[\w-]+\.woff2$/.test(f));

/** `<link rel="preload">` for a font file; `crossorigin` is required for fonts, even same-origin. */
export const fontPreloadTag = (file: string, base = '/'): string =>
  `<link rel="preload" href="${base}${file}" as="font" type="font/woff2" crossorigin />`;
