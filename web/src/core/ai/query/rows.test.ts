import { describe, expect, it } from 'vitest';
import financeManifest from '@/modules/finance/manifest';
import notesManifest from '@/modules/notes/manifest';
import { tAi } from '@/strings.ai';
import { loadAiSchemas } from '../scope';
import { toResultRow } from './rows';

await loadAiSchemas([financeManifest, notesManifest]);

describe('result rows: a row without a title (QA 8 N6)', () => {
  it('an imported booking without payee is named by its booking text', () => {
    const row = toResultRow(financeManifest, 'transaction', {
      id: 't1',
      kind: 'expense',
      amountMinor: 1299,
      date: '2026-11-03',
      payee: '',
      note: 'Händler 199\nKartenzahlung',
    });
    expect(row.title).toBe('Händler 199');
  });

  it('a note without title is named by the first line of its text, shortened', () => {
    const long = 'x'.repeat(200);
    expect(
      toResultRow(notesManifest, 'note', {
        id: 'n1',
        title: '  ',
        body: '\n\nEinkauf Samstag\nmehr',
      }).title,
    ).toBe('Einkauf Samstag');
    const title = toResultRow(notesManifest, 'note', { id: 'n2', body: long }).title;
    expect(title.length).toBeLessThanOrEqual(80);
    expect(title.endsWith('…')).toBe(true);
  });

  it('keeps the title when there is one, and „(ohne Titel)“ only without any text', () => {
    expect(
      toResultRow(notesManifest, 'note', { id: 'n3', title: 'Idee', body: 'Garten' }).title,
    ).toBe('Idee');
    expect(toResultRow(notesManifest, 'note', { id: 'n4', title: '', body: '' }).title).toBe(
      tAi.untitled,
    );
  });
});
