import { describe, expect, it } from 'vitest';
import { isPdfjsFile } from '../../../../scripts/lib/pdfjsAssets';
import { pdfOpenOptions } from './options';

describe('mail PDF preview: how PDF.js opens a file', () => {
  const opts = pdfOpenOptions(new Uint8Array([1]), '/');

  it('gets bytes, never a URL, and fetches nothing in chunks', () => {
    expect(opts).not.toHaveProperty('url');
    expect(opts).not.toHaveProperty('docBaseUrl');
    expect(opts).not.toHaveProperty('httpHeaders');
    expect(opts).toMatchObject({ disableRange: true, disableStream: true, disableAutoFetch: true });
  });

  it('runs no scripts or forms and keeps the PDF fonts away from the system font engine', () => {
    expect(opts).not.toHaveProperty('enableScripting');
    expect(opts).toMatchObject({ enableXfa: false, disableFontFace: true, useSystemFonts: false });
  });

  it('loads fonts and decoders only from the app itself and logs errors only', () => {
    expect(opts.standardFontDataUrl).toBe('/pdfjs/standard_fonts/');
    expect(opts.wasmUrl).toBe('/pdfjs/wasm/');
    expect(pdfOpenOptions(new Uint8Array(), './').wasmUrl).toBe('./pdfjs/wasm/');
    expect(opts.verbosity).toBe(0);
    expect(opts.maxImageSize).toBeGreaterThan(0);
  });

  it('ships the fonts and image decoders, never the scripting engine or script fallbacks', () => {
    expect(isPdfjsFile('standard_fonts', 'FoxitSans.pfb')).toBe(true);
    expect(isPdfjsFile('standard_fonts', 'LiberationSans-Regular.ttf')).toBe(true);
    expect(isPdfjsFile('wasm', 'openjpeg.wasm')).toBe(true);
    expect(isPdfjsFile('wasm', 'jbig2.wasm')).toBe(true);
    expect(isPdfjsFile('wasm', 'qcms_bg.wasm')).toBe(true);
    expect(isPdfjsFile('wasm', 'quickjs-eval.wasm')).toBe(false);
    expect(isPdfjsFile('wasm', 'quickjs-eval.js')).toBe(false);
    expect(isPdfjsFile('wasm', 'openjpeg_nowasm_fallback.js')).toBe(false);
    expect(isPdfjsFile('cmaps', 'UniJIS-UCS2-H.bcmap')).toBe(false);
    expect(isPdfjsFile('wasm', '../build/pdf.mjs')).toBe(false);
  });
});
