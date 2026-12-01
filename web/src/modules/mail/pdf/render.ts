import {
  PdfOpenError,
  pdfOpenOptions,
  pageScale,
  PDF_MAX_FILE_PIXELS,
  PDF_PREVIEW_MAX_PAGES,
} from './options';

/**
 * Opens PDF bytes with PDF.js in its own worker (bundled, `worker-src 'self'`) and hands out pages to draw onto
 * a canvas. Loaded only when a PDF preview opens (`PdfPreview` imports it lazily; an online root in
 * `scripts/lib/precacheSplit.ts`, so the PWA precache never carries PDF.js). Only `getDocument` and
 * `page.render` are used: no annotation, text or XFA layer (pinned by `pdf/options.test.ts`).
 */
export interface PdfDoc {
  /** All pages of the file. */
  pages: number;
  /** Pages the preview draws (at most `PDF_PREVIEW_MAX_PAGES`). */
  shown: number;
  /** Draws page `n` (1-based) to fit `cssWidth`; resolves when done, rejects on a broken page or `close()`. */
  draw(n: number, canvas: HTMLCanvasElement, cssWidth: number): Promise<void>;
  close(): void;
}

/** `signal`: aborting it while the file still loads ends the worker (a file that keeps the parser busy). */
export async function openPdf(bytes: Uint8Array, signal?: AbortSignal): Promise<PdfDoc> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?worker&url'),
  ]);
  signal?.throwIfAborted();
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  // Absolute: the worker resolves relative URLs against its own script, not the page.
  const base = new URL(import.meta.env.BASE_URL, document.baseURI).href;
  // The worker takes ownership of the buffer; a copy keeps the caller's bytes (e.g. for „Herunterladen“).
  const task = pdfjs.getDocument(pdfOpenOptions(bytes.slice(), base));
  const abort = () => void task.destroy();
  signal?.addEventListener('abort', abort, { once: true });
  let doc: Awaited<typeof task.promise>;
  try {
    doc = await task.promise;
  } catch (e) {
    void task.destroy();
    throw new PdfOpenError(
      (e as { name?: string } | null)?.name === 'PasswordException' ? 'password' : 'broken',
    );
  } finally {
    signal?.removeEventListener('abort', abort);
  }
  const running = new Set<{ cancel(): void }>();
  let closed = false;
  // Drawn canvases stay while the dialog is open: one budget for the whole file, past it a page is not drawn.
  let spent = 0;
  async function drawNow(n: number, canvas: HTMLCanvasElement, cssWidth: number) {
    if (closed) throw new Error('closed');
    const page = await doc.getPage(n);
    let job: { promise: Promise<void>; cancel(): void } | undefined;
    try {
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({
        scale: pageScale(base.width, base.height, cssWidth, window.devicePixelRatio || 1),
      });
      const pixels = Math.floor(viewport.width) * Math.floor(viewport.height);
      // Charged before drawing on purpose: a cancelled page still counts (the budget ends with the file).
      if (spent + pixels > PDF_MAX_FILE_PIXELS) throw new Error('budget');
      spent += pixels;
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.style.aspectRatio = `${base.width} / ${base.height}`;
      job = page.render({ canvas, viewport });
      running.add(job);
      await job.promise;
    } finally {
      if (job) running.delete(job);
      page.cleanup();
    }
  }
  // One page at a time: a long file never decodes many pages at once.
  let queue: Promise<unknown> = Promise.resolve();
  return {
    pages: doc.numPages,
    shown: Math.min(doc.numPages, PDF_PREVIEW_MAX_PAGES),
    draw(n, canvas, cssWidth) {
      const next = queue.then(
        () => drawNow(n, canvas, cssWidth),
        () => drawNow(n, canvas, cssWidth),
      );
      queue = next.catch(() => undefined);
      return next;
    },
    close() {
      closed = true;
      for (const job of running) job.cancel();
      void task.destroy();
    },
  };
}
