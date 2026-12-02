/**
 * The PDF.js data files the mail PDF preview needs, served from the app's own origin under fixed names
 * (`/pdfjs/<dir>/<file>`), so PDF.js can ask for them by name without a CSP change (fixed
 * URLs in `pdf/options.ts`, wasm under `'wasm-unsafe-eval'`). Decision: docs/decisions/features-mail-view.md („PDF-Vorschau“).
 *
 * Shipped: the standard fonts (PDFs that name Helvetica & co. without embedding them) and the three image
 * and colour decoders. Left out on purpose: the scripting engine (`quickjs-eval`, the preview never runs a
 * PDF's scripts), the non-wasm fallbacks (they would be loaded as scripts) and the CJK CMaps (1.7 MB; such
 * text stays blank, saving still works).
 */
export const PDFJS_PUBLIC_DIR = 'pdfjs';

export const PDFJS_FILES: Readonly<Record<string, readonly RegExp[]>> = {
  standard_fonts: [
    /^Foxit[A-Za-z]+\.pfb$/,
    /^LiberationSans-[A-Za-z]+\.ttf$/,
    /^LICENSE_[A-Z0-9_]+$/,
  ],
  wasm: [
    /^jbig2\.wasm$/,
    /^openjpeg\.wasm$/,
    /^qcms_bg\.wasm$/,
    /^LICENSE_(?!PDFJS_QUICKJS|QUICKJS)[A-Z0-9_]+$/,
  ],
};

/** Whether `<dir>/<file>` of the pdfjs-dist package is one of the shipped files. */
export function isPdfjsFile(dir: string, file: string): boolean {
  return (PDFJS_FILES[dir] ?? []).some((r) => r.test(file));
}
