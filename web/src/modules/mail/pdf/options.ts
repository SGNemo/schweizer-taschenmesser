/**
 * How the mail PDF preview opens a document (decision: docs/decisions/features-mail-view.md „PDF-Vorschau“).
 * Pure, so the security switches are pinned by a test (`pdf/options.test.ts`):
 *
 * - bytes in, never a URL: PDF.js has nothing to fetch and no base for relative links;
 * - no XFA forms, and the preview builds no annotation or text layer (`render.ts`): a PDF's scripts never run
 *   and its links are not clickable, so nothing opens without asking;
 * - glyphs drawn as paths (`disableFontFace`): the PDF's own fonts never reach the system font engine;
 * - fonts and decoders only from fixed URLs on the app's own origin (`/pdfjs/…`). These options are the only
 *   guard here: the desktop CSP allows `connect-src https: http:` (sync servers, feeds);
 * - errors only (`verbosity: 0`), so PDF.js puts no file detail into the console a bug report might read.
 */
export const PDF_PREVIEW_MAX_PAGES = 30;
/** Pixels per image inside the PDF (width × height); bigger images are skipped instead of decoded. */
export const PDF_MAX_IMAGE_PIXELS = 16_000_000; // a 300-dpi A3 scan fits
/** Pixels of one drawn page; a page with an absurd size is drawn smaller instead of filling the memory. */
export const PDF_MAX_PAGE_PIXELS = 8_000_000;
/** Pixels of all drawn pages of one file together (drawn canvases stay while the dialog is open). */
export const PDF_MAX_FILE_PIXELS = 64_000_000;
/** Longest side of a drawn page (browsers refuse bigger canvases). */
const MAX_SIDE = 16_384;
const MAX_DPR = 1.5;

export interface PdfOpenOptions {
  data: Uint8Array;
  enableXfa: false;
  disableFontFace: true;
  useSystemFonts: false;
  disableRange: true;
  disableStream: true;
  disableAutoFetch: true;
  useWorkerFetch: true;
  standardFontDataUrl: string;
  wasmUrl: string;
  maxImageSize: number;
  verbosity: 0;
}

/** `base` = the app's base as an absolute URL with a trailing slash (`render.ts`). */
export function pdfOpenOptions(data: Uint8Array, base: string): PdfOpenOptions {
  const root = `${base.endsWith('/') ? base : `${base}/`}pdfjs/`;
  return {
    data,
    enableXfa: false,
    disableFontFace: true,
    useSystemFonts: false,
    disableRange: true,
    disableStream: true,
    disableAutoFetch: true,
    useWorkerFetch: true,
    standardFontDataUrl: `${root}standard_fonts/`,
    wasmUrl: `${root}wasm/`,
    maxImageSize: PDF_MAX_IMAGE_PIXELS,
    verbosity: 0,
  };
}

/** Scale for a page of `w`×`h` points shown `cssWidth` wide: sharp up to 1.5× DPR, never over the pixel budget. */
export function pageScale(w: number, h: number, cssWidth: number, dpr: number): number {
  if (!(w > 0 && h > 0)) return 1;
  const want = (cssWidth / w) * Math.min(Math.max(dpr, 1), MAX_DPR);
  const area = Math.sqrt(PDF_MAX_PAGE_PIXELS / (w * h));
  return Math.min(want, area, MAX_SIDE / Math.max(w, h));
}

/** Why a PDF did not open: protected by a password, or not readable. Carries no file detail. */
export class PdfOpenError extends Error {
  constructor(readonly kind: 'password' | 'broken') {
    super(kind);
    this.name = 'PdfOpenError';
  }
}
