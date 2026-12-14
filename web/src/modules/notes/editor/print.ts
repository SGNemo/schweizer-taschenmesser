import { Editor } from '@tiptap/core';
import { noteExtensions } from './extensions';
import { loadImage } from './images';
import { pageToMarkdown } from '../exchange';
import type { Note } from '../schema';
import { tNotes } from '@/strings.notes';

type Page = Pick<Note, 'title' | 'body'> & { id: string };

const readAsDataUrl = (blob: Blob): Promise<string> =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** The editor's words for a picture from the net, with its alt text as there. */
function remoteText(tag: string): string {
  const alt = /\salt="([^"]*)"/i.exec(tag)?.[1];
  return alt ? `${tNotes.imageRemote} (${alt})` : tNotes.imageRemote;
}

/** The page as HTML (rendered by an editor that is never shown); pictures of this device are inlined. */
export async function pageToHtml(page: Page, scratchName: string): Promise<string> {
  const editor = new Editor({
    extensions: noteExtensions(),
    content: pageToMarkdown(page, scratchName),
    contentType: 'markdown',
  });
  let html = editor.getHTML();
  editor.destroy();
  // Q2: like the editor, print loads no picture from the net – only this device's and inline ones
  html = html.replace(/<img\b[^>]*>/gi, (tag) =>
    /\ssrc="(nemo-img:|data:image\/)/i.test(tag)
      ? tag
      : `<span>${escapeHtml(remoteText(tag))}</span>`,
  );
  const sources = [...new Set([...html.matchAll(/src="(nemo-img:[^"]+)"/g)].map((m) => m[1]!))];
  for (const src of sources) {
    const blob = await loadImage(src);
    html = html.split(`src="${src}"`).join(blob ? `src="${await readAsDataUrl(blob)}"` : 'alt=""');
  }
  return html;
}

const PRINT_CSS = `
  @page { margin: 18mm; }
  body { font: 11pt/1.55 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: #000; }
  h1 { font-size: 20pt; margin: 0 0 8pt; } h2 { font-size: 15pt; } h3 { font-size: 12.5pt; }
  p, ul, ol, pre, table, blockquote { margin: 0 0 8pt; }
  pre { background: #f2f2f2; padding: 8pt; white-space: pre-wrap; font: 9.5pt/1.4 ui-monospace, Consolas, monospace; }
  code { font-family: ui-monospace, Consolas, monospace; }
  blockquote { border-left: 3pt solid #888; padding-left: 8pt; color: #333; }
  table { border-collapse: collapse; width: 100%; } th, td { border: 1pt solid #666; padding: 3pt 6pt; text-align: left; }
  mark { background: #eee; } img { max-width: 100%; }
  ul[data-type='taskList'] { list-style: none; padding-left: 0; }
  ul[data-type='taskList'] li { display: flex; gap: 6pt; }
  .page + .page { break-before: page; }
`;

/**
 * The print document carries its own CSP: like the mail frame, nothing in it may load or run – only its
 * inline style and the pictures already inlined as `data:` addresses.
 */
const PRINT_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'";

/** The complete document of the print frame (exported for tests). */
export function printDocument(sectionsHtml: string, title: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${PRINT_CSP}"><title>${escapeHtml(title)}</title><style>${PRINT_CSS}</style></head><body>${sectionsHtml}</body></html>`;
}

/**
 * Opens the print dialog for the pages (each on its own sheet); "Save as PDF" there gives the PDF.
 * The frame is sandboxed: no scripts run in it (no `allow-scripts`); `allow-same-origin` lets the app call
 * its `print()`, `allow-modals` lets that call open the dialog.
 */
export async function printPages(
  pages: readonly Page[],
  scratchName: string,
  title: string,
): Promise<void> {
  const parts: string[] = [];
  for (const p of pages)
    parts.push(`<section class="page">${await pageToHtml(p, scratchName)}</section>`);
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('sandbox', 'allow-same-origin allow-modals');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
  // a frame that never reports its load is taken away instead of printing an empty page
  const loaded = new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => resolve(false), 10_000);
    frame.addEventListener(
      'load',
      () => {
        clearTimeout(timer);
        resolve(true);
      },
      { once: true },
    );
  });
  frame.srcdoc = printDocument(parts.join(''), title);
  document.body.append(frame);
  const win = (await loaded) ? frame.contentWindow : null;
  if (!win) {
    frame.remove();
    return;
  }
  // pictures are inlined `data:` addresses: give them a moment to decode before the dialog takes its snapshot
  await new Promise((r) => setTimeout(r, 150));
  win.focus();
  win.print();
  setTimeout(() => frame.remove(), 120_000);
}
