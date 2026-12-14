import { describe, expect, it } from 'vitest';
import { BANK_EXTENSIONS, MAX_BANK_BYTES } from '@/modules/finance/intake/checkFile';
import { SHARE_EXTENSIONS, SHARE_MAX_BYTES, checkShared, createShareTarget } from './shareTarget';

const CSV = 'Buchungstag;Betrag;Empfänger\n01.11.2026;-12,90;Bäckerei Beispiel\n';

function post(form: FormData, site?: string): Request {
  const headers = new Headers();
  if (site) headers.set('Sec-Fetch-Site', site);
  return new Request('https://app.example/share', { method: 'POST', body: form, headers });
}

const withFile = (name: string, body: BlobPart = CSV) => {
  const form = new FormData();
  form.append('file', new File([body], name, { type: 'text/csv' }));
  return form;
};

let n = 0;
const target = () => createShareTarget({ token: () => `token${String(++n).padStart(4, '0')}` });

describe('PWA share target (finance package 4b)', () => {
  it('keeps the same limits as the import line', () => {
    expect([...SHARE_EXTENSIONS]).toEqual([...BANK_EXTENSIONS]);
    expect(SHARE_MAX_BYTES).toBe(MAX_BANK_BYTES);
  });

  it('refuses a cross-site (forged) POST: 403, nothing kept', async () => {
    const t = target();
    for (const site of ['cross-site', 'same-site']) {
      const res = await t.post(post(withFile('umsaetze.csv'), site));
      expect(res.status).toBe(403);
    }
    expect(t.size()).toBe(0);
  });

  it('keeps a fitting file for one GET and sends the page to Buchungen', async () => {
    for (const site of ['none', 'same-origin', undefined]) {
      const t = target();
      const res = await t.post(post(withFile('umsaetze.csv'), site));
      expect(res.status).toBe(303);
      const to = res.headers.get('Location')!;
      expect(to).toMatch(/^\/finance\?tab=transactions&intake=token\d{4}$/);
      const token = new URL(to, 'https://app.example').searchParams.get('intake')!;
      const first = t.take(token);
      expect(first.status).toBe(200);
      expect(decodeURIComponent(first.headers.get('X-File-Name')!)).toBe('umsaetze.csv');
      expect(await first.text()).toBe(CSV);
      // One-shot: the second GET finds nothing.
      expect(t.take(token).status).toBe(404);
    }
  });

  it('a wrong or too large file is only the sentence; nothing is kept', async () => {
    const t = target();
    const pdf = await t.post(post(withFile('auszug.pdf'), 'none'));
    expect(pdf.headers.get('Location')).toBe('/finance?tab=transactions&intakeRefused=unknown');
    const big = await t.post(
      post(withFile('gross.csv', new Uint8Array(SHARE_MAX_BYTES + 1)), 'none'),
    );
    expect(big.headers.get('Location')).toBe('/finance?tab=transactions&intakeRefused=tooLarge');
    expect(t.size()).toBe(0);
  });

  it('two files give two tokens, oldest first', async () => {
    const t = target();
    const form = withFile('a.csv');
    form.append('file', new File([CSV], 'b.ofx'));
    const to = (await t.post(post(form, 'none'))).headers.get('Location')!;
    const tokens = new URL(to, 'https://app.example').searchParams.get('intake')!.split(',');
    expect(tokens).toHaveLength(2);
    expect(decodeURIComponent(t.take(tokens[0]!).headers.get('X-File-Name')!)).toBe('a.csv');
  });

  it('shared text still lands on the /share page (bookmarks and the rest)', async () => {
    const t = target();
    const form = new FormData();
    form.append('title', 'Weg');
    form.append('text', 'Ein Wanderweg');
    form.append('url', 'https://wandern.example/weg');
    const res = await t.post(post(form, 'none'));
    expect(res.status).toBe(303);
    expect(res.headers.get('Location')).toBe(
      '/share?title=Weg&text=Ein+Wanderweg&url=https%3A%2F%2Fwandern.example%2Fweg',
    );
  });

  it('checks by extension and size alone', () => {
    expect(checkShared({ name: 'A.CSV', size: 1 })).toBe('ok');
    expect(checkShared({ name: '.csv', size: 1 })).toBe('unknown');
    expect(checkShared({ name: 'a.csv', size: SHARE_MAX_BYTES + 1 })).toBe('tooLarge');
  });
});
