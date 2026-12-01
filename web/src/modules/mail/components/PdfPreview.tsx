import { useEffect, useRef, useState } from 'react';
import { t } from '@/strings';
import { PdfOpenError } from '../pdf/options';
import type { PdfDoc } from '../pdf/render';
import styles from './mail.module.css';

type State =
  | { phase: 'loading' }
  | { phase: 'ready'; doc: PdfDoc }
  | { phase: 'failed'; why: 'password' | 'broken' };

/**
 * A PDF attachment drawn page by page onto canvases by PDF.js (`pdf/render.ts`, lazy). Look only: no text or
 * link layer, so nothing in the PDF can be clicked, filled in or run. Rules and threats:
 * docs/decisions/features-mail.md „PDF-Vorschau“.
 */
export function PdfPreview({ bytes }: { bytes: Uint8Array }) {
  const [state, setState] = useState<State>({ phase: 'loading' });
  useEffect(() => {
    let gone = false;
    let doc: PdfDoc | undefined;
    import('../pdf/render')
      .then((m) => m.openPdf(bytes))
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
      doc?.close();
    };
  }, [bytes]);

  if (state.phase === 'loading')
    return (
      <p className={styles.meta} role="status">
        {t.mail.view.pdfLoading}
      </p>
    );
  if (state.phase === 'failed')
    return (
      <p className={styles.meta} role="status">
        {state.why === 'password' ? t.mail.view.pdfPassword : t.mail.view.pdfBroken}
      </p>
    );
  const { doc } = state;
  return (
    <div className={styles.pdf}>
      <p className={styles.meta}>{t.mail.view.pdfNote}</p>
      {Array.from({ length: doc.shown }, (_, i) => (
        <PdfPage key={i} doc={doc} n={i + 1} />
      ))}
      {doc.shown < doc.pages ? (
        <p className={styles.meta}>{t.mail.view.pdfMore(doc.shown, doc.pages)}</p>
      ) : null}
    </div>
  );
}

function PdfPage({ doc, n }: { doc: PdfDoc; n: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // A page that fails to draw stays an empty frame; the others still show.
    doc.draw(n, canvas, canvas.clientWidth || 600).catch(() => undefined);
  }, [doc, n]);
  return (
    <canvas
      ref={ref}
      className={styles.pdfPage}
      role="img"
      aria-label={t.mail.view.pdfPage(n, doc.pages)}
    />
  );
}
