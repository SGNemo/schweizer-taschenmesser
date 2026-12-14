// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { pageToHtml, printDocument, printPages } from '../editor/print';
import { tNotes } from '@/strings.notes';

// Q2 (launch review 2026-11), council round 1: printing a note must not load a picture from the net
// either (the print frame of a PWA served without the CSP would fetch it).
describe('printing a note', () => {
  it('drops remote picture addresses and keeps inline ones', async () => {
    const html = await pageToHtml(
      {
        id: 'n1',
        title: 'Notiz',
        body: '![a](https://tracker.example/pixel.png)\n\n![b](data:image/png;base64,iVBORw0KGgo=)',
      },
      'Scratchpad',
    );
    expect(html).not.toContain('tracker.example');
    expect(html).toContain(tNotes.imageRemote);
    expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
  });

  it('the print document carries a CSP that lets nothing load or run', () => {
    const doc = printDocument('<p>x</p>', 'A "title" <b>');
    expect(doc).toContain(
      `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">`,
    );
    expect(doc).toContain('<title>A &quot;title&quot; &lt;b&gt;</title>');
  });

  it('prints from a sandboxed frame without scripts', async () => {
    let frame: HTMLIFrameElement | undefined;
    let print: ReturnType<typeof vi.fn> | undefined;
    const observer = new MutationObserver(() => {
      const f = document.querySelector('iframe');
      if (f && !frame) {
        frame = f;
        print = vi.fn();
        Object.defineProperty(f, 'contentWindow', {
          get: () => ({ focus: () => undefined, print }),
        });
        f.dispatchEvent(new Event('load'));
      }
    });
    observer.observe(document.body, { childList: true });
    await printPages([{ id: 'n1', title: 'Notiz', body: 'Hallo' }], 'Scratchpad', 'Notiz');
    observer.disconnect();
    expect(frame?.getAttribute('sandbox')).toBe('allow-same-origin allow-modals');
    expect(frame?.srcdoc).toContain('Content-Security-Policy');
    expect(frame?.srcdoc).toContain('Hallo');
    expect(print).toHaveBeenCalledOnce();
    frame?.remove();
  });
});
