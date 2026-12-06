import { useEffect, useRef, useState } from 'react';
import { PdfOpenError } from '../pdf/options';
import type { PdfDoc } from '../pdf/render';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

type State =
  | { phase: 'loading' }
  | { phase: 'ready'; doc: PdfDoc }
  | { phase: 'failed'; why: 'password' | 'broken' };

/**
 * A PDF attachment drawn page by page onto canvases by PDF.js (`pdf/render.ts`, lazy). Look only: no text or
 * link layer, so nothing in the PDF can be clicked, filled in or run. The pages scroll in their own box so the
 * dialog's „Herunterladen“ stays in view, and a page is drawn only once it comes near that box (memory).
 * Rules and threats: docs/decisions/features-mail-view.md.
 */
export function PdfPreview({ bytes }: { bytes: Uint8Array }) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  useEffect(() => {
    let gone = false;
    let doc: PdfDoc | undefined;
    const stop = new AbortController();
    import('../pdf/render')
      .then((m) => m.openPdf(bytes, stop.signal))
      .then(
        (d) => {
          doc = d;
          if (gone) d.close();
          else setState({ phase: 'ready', doc: d });
        },
        (e: unknown) => {
          if (!gone)
            setState({
              phase: 'failed',
              why: e instanceof PdfOpenError ? e.kind : 'broken',
            });
        },
      );
    return () => {
      gone = true;
      stop.abort();
      doc?.close();
    };
  }, [bytes]);
  const box = useRef<HTMLDivElement>(null);

  if (state.phase === 'loading')
    return (
      <p className={styles.meta} role="status">
        {tMail.view.pdfLoading}
      </p>
    );
  if (state.phase === 'failed')
    return (
      <p className={styles.meta} role="status">
        {state.why === 'password' ? tMail.view.pdfPassword : tMail.view.pdfBroken}
      </p>
    );
  const { doc } = state;
  return (
    <>
      <p className={styles.meta}>{tMail.view.pdfNote(doc.pages)}</p>
      <div
        ref={box}
        className={styles.pdf}
        tabIndex={0}
        role="region"
        aria-label={tMail.view.pdfPages}
      >
        {Array.from({ length: doc.shown }, (_, i) => (
          <PdfPage key={i} doc={doc} n={i + 1} box={box} />
        ))}
        {doc.shown < doc.pages ? (
          <p className={styles.meta}>{tMail.view.pdfMore(doc.shown)}</p>
        ) : null}
      </div>
    </>
  );
}

function PdfPage({
  doc,
  n,
  box,
}: {
  doc: PdfDoc;
  n: number;
  box: React.RefObject<HTMLDivElement | null>;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () =>
      void doc.draw(n, canvas, canvas.clientWidth || 600).catch(() => setFailed(true));
    if (typeof IntersectionObserver === 'undefined') return draw();
    const seen = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        seen.disconnect();
        draw();
      },
      { root: box.current, rootMargin: '400px 0px' },
    );
    seen.observe(canvas);
    return () => seen.disconnect();
  }, [doc, n, box]);
  if (failed) return <p className={styles.meta}>{tMail.view.pdfPageFailed(n)}</p>;
  return (
    <canvas
      ref={ref}
      className={styles.pdfPage}
      role="img"
      aria-label={tMail.view.pdfPage(n, doc.pages)}
    />
  );
}
