import { describe, expect, it } from 'vitest';
import { asPdf } from '../pay';

// „Öffnen“ shows the stored bytes in the app's origin: they must reach the PDF viewer, never the HTML or
// SVG renderer, even when the blob store holds something else than its note says.
describe('invoice attachment: open as PDF', () => {
  it('keeps a PDF as it is', () => {
    const pdf = new Blob(['%PDF-1.7'], { type: 'application/pdf' });
    expect(asPdf(pdf)).toBe(pdf);
  });

  it('packs HTML, SVG or an untyped file as a PDF with the same bytes', async () => {
    for (const type of ['text/html', 'image/svg+xml', '']) {
      const blob = new Blob(['<script>alert(1)</script>'], { type });
      const packed = asPdf(blob);
      expect(packed.type).toBe('application/pdf');
      expect(await packed.text()).toBe('<script>alert(1)</script>');
    }
  });
});
