import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isPdfjsFile } from '../../../../scripts/lib/pdfjsAssets';
import { pageScale, PDF_MAX_PAGE_PIXELS, pdfOpenOptions } from './options';

describe('mail PDF preview: how PDF.js opens a file', () => {
  const opts = pdfOpenOptions(new Uint8Array([1]), 'tauri://localhost/');

  it('gets bytes, never a URL, and fetches nothing in chunks', () => {
    expect(opts).not.toHaveProperty('url');
    expect(opts).not.toHaveProperty('docBaseUrl');
    expect(opts).not.toHaveProperty('httpHeaders');
    expect(opts).toMatchObject({ disableRange: true, disableStream: true, disableAutoFetch: true });
  });

  it('has no forms and keeps the PDF fonts away from the system font engine', () => {
    expect(opts).toMatchObject({ enableXfa: false, disableFontFace: true, useSystemFonts: false });
  });

  it('loads fonts and decoders only from fixed URLs of the app itself and logs errors only', () => {
    expect(opts.standardFontDataUrl).toBe('tauri://localhost/pdfjs/standard_fonts/');
    expect(opts.wasmUrl).toBe('tauri://localhost/pdfjs/wasm/');
    expect(opts.verbosity).toBe(0);
    expect(opts.maxImageSize).toBeGreaterThan(0);
  });

  it('draws a page sharp, but a page with an absurd size never over the pixel budget', () => {
    // A4 at 600 CSS px, DPR 2 → clamped to 1.5×.
    expect(pageScale(595, 842, 600, 2)).toBeCloseTo((600 / 595) * 1.5);
    const tall = pageScale(100, 6000, 600, 2);
    expect(100 * tall * (6000 * tall)).toBeLessThanOrEqual(PDF_MAX_PAGE_PIXELS + 1);
    expect(14000 * pageScale(100, 14000, 600, 2)).toBeLessThanOrEqual(16_384);
    expect(pageScale(0, 842, 600, 1)).toBe(1);
    const huge = pageScale(14400, 14400, 600, 1);
    expect(14400 * huge * 14400 * huge).toBeLessThanOrEqual(PDF_MAX_PAGE_PIXELS + 1);
  });

  it('ships the fonts and image decoders, never the scripting engine or script fallbacks', () => {
    expect(isPdfjsFile('standard_fonts', 'FoxitSans.pfb')).toBe(true);
    expect(isPdfjsFile('standard_fonts', 'LiberationSans-Regular.ttf')).toBe(true);
    expect(isPdfjsFile('wasm', 'openjpeg.wasm')).toBe(true);
    expect(isPdfjsFile('wasm', 'jbig2.wasm')).toBe(true);
    expect(isPdfjsFile('wasm', 'qcms_bg.wasm')).toBe(true);
    expect(isPdfjsFile('wasm', 'LICENSE_JBIG2')).toBe(true);
    expect(isPdfjsFile('wasm', 'quickjs-eval.wasm')).toBe(false);
    expect(isPdfjsFile('wasm', 'quickjs-eval.js')).toBe(false);
    expect(isPdfjsFile('wasm', 'openjpeg_nowasm_fallback.js')).toBe(false);
    expect(isPdfjsFile('cmaps', 'UniJIS-UCS2-H.bcmap')).toBe(false);
    expect(isPdfjsFile('wasm', '../build/pdf.mjs')).toBe(false);
  });

  it('the mail module builds no PDF.js layer or viewer (links, forms, scripts stay out)', () => {
    const files = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)],
      );
    const mail = join(__dirname, '..');
    for (const f of files(mail).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f))) {
      const src = readFileSync(f, 'utf8');
      expect(src, f).not.toMatch(/AnnotationLayer|TextLayer|XfaLayer|pdf_viewer|enableScripting/);
    }
  });
});
