import { describe, expect, it } from 'vitest';
import type { ExchangeFile } from '@/core/platform/types';
import { queuedLines } from '@/core/exchange/lines';
import {
  folderProblem,
  fileLine,
  finished,
  hasGuard,
  percentOf,
  pickProblem,
  shown,
  splitName,
} from '../files';
import { tExchange } from '@/strings.exchange';

const file = (over: Partial<ExchangeFile>): ExchangeFile => ({
  token: 't'.repeat(32),
  peer: 'ab'.repeat(32),
  id: 'cd'.repeat(16),
  direction: 'in',
  name: 'Bild.jpg',
  size: 1000,
  mime: 'image/jpeg',
  risk: 'plain',
  state: 'done',
  reason: null,
  done: 0,
  at: 0,
  ...over,
});

describe('file cards (package 2c)', () => {
  it('cuts a name in the middle and always keeps the extension', () => {
    const { start, end } = splitName('Quartalsbericht-2026-final-wirklich.pdf');
    expect(start + end).toBe('Quartalsbericht-2026-final-wirklich.pdf');
    expect(end.endsWith('.pdf')).toBe(true);
    expect(end.length).toBeGreaterThanOrEqual(8);
    expect(splitName('a.txt')).toEqual({ start: '', end: 'a.txt' });
    // a long extension still shows whole
    expect(splitName('archiv-mit-langem-namen.searchconnector-ms_').end).toContain(
      '.searchconnector-ms_',
    );
  });

  it('names states calmly, the other device by side, and promises no time', () => {
    expect(fileLine(file({ state: 'paused' }), 'pc')).toBe(
      'Pausiert – geht weiter, sobald dein Handy wieder da ist.',
    );
    expect(fileLine(file({ state: 'paused' }), 'phone')).toBe(
      'Pausiert – geht weiter, sobald dein PC wieder da ist.',
    );
    expect(fileLine(file({ state: 'asking', reason: 'large' }), 'pc')).toBe(
      'Größer als 100 MB. Annehmen?',
    );
    expect(fileLine(file({ state: 'asking', reason: 'daily' }), 'pc')).toContain('mehr als 1 GB');
    // a yes while another file streams: it starts next; without one nothing is promised
    expect(fileLine(file({ state: 'asking', reason: 'large' }), 'pc', true, true)).toBe(
      'Startet, sobald die laufende Datei da ist.',
    );
    expect(fileLine(file({ state: 'asking', reason: 'large' }), 'pc', true, false)).toBe(
      'Angenommen.',
    );
    // one wording per outcome
    expect(fileLine(file({ direction: 'in', state: 'full' }), 'pc')).toBe(
      'Kein Platz auf deinem PC.',
    );
    expect(fileLine(file({ direction: 'out', state: 'full' }), 'pc')).toBe(
      'Kein Platz auf deinem Handy.',
    );
    expect(fileLine(file({ direction: 'out', state: 'refused', reason: 'full' }), 'pc')).toBe(
      'Kein Platz auf deinem Handy.',
    );
    expect(fileLine(file({ state: 'declined' }), 'pc')).toBe('Nicht angenommen.');
    expect(fileLine(file({ direction: 'out', state: 'refused', reason: 'declined' }), 'pc')).toBe(
      'Nicht angenommen.',
    );
    expect(
      fileLine(file({ direction: 'out', state: 'refused', reason: 'not-granted' }), 'phone'),
    ).toContain('Am PC: Austausch → Einschalten');
    expect(fileLine(file({ direction: 'out', state: 'waiting' }), 'pc')).toBe(
      'Wartet auf dein Handy.',
    );
    expect(
      fileLine(file({ direction: 'out', state: 'failed', reason: 'changed' }), 'pc'),
    ).toContain('geändert');
    expect(fileLine(file({ state: 'failed', reason: 'expired' }), 'pc')).toContain(
      'startet sie neu',
    );
    expect(fileLine(file({ state: 'receiving', done: 500 }), 'pc')).toBe('Kommt an … 50 %');
    for (const state of ['paused', 'asking', 'waiting', 'queued', 'failed'] as const) {
      expect(fileLine(file({ state, reason: 'expired' }), 'pc') ?? '').not.toMatch(
        /\d{1,2}:\d{2}|Uhr|Stunden/,
      );
    }
  });

  it('withdrawn cards never show; finished ones can go', () => {
    expect(shown(file({ state: 'withdrawn' }))).toBe(false);
    expect(shown(file({ state: 'asking' }))).toBe(true);
    expect(finished(file({ state: 'done' }))).toBe(true);
    expect(finished(file({ state: 'paused' }))).toBe(false);
    expect(finished(file({ state: 'waiting' }))).toBe(false);
  });

  it('explains a trailing underscore, bounds the progress and words a pick calmly', () => {
    expect(hasGuard('Startseite.url_')).toBe(true);
    expect(hasGuard('Bild.jpg')).toBe(false);
    // the sender's own name without an extension is not explained as Nemo's
    expect(hasGuard('notes_')).toBe(false);
    expect(percentOf({ done: 2000, size: 1000 })).toBe(100);
    expect(percentOf({ done: 5, size: 0 })).toBe(0);
    // on the page a single file's card says enough; two or more get one group line (package 4)
    expect(queuedLines({ tokens: ['a'], tooLarge: 0, unreadable: 0 }, { to: 'phone' })).toEqual([]);
    expect(
      queuedLines({ tokens: ['a', 'b', 'c'], tooLarge: 0, unreadable: 0 }, { to: 'pc' }),
    ).toEqual(['3 Dateien gehen an deinen PC.']);
    expect(queuedLines({ tokens: [], tooLarge: 2, unreadable: 1 }, { to: 'phone' })).toEqual([
      '3 Dateien gehen nicht mit: 2 zu groß, 1 nicht lesbar.',
    ]);
    expect(
      queuedLines({ tokens: ['a', 'b'], tooLarge: 1, unreadable: 0 }, { to: 'phone' }),
    ).toEqual(['2 Dateien gehen an dein Handy.', tExchange.files.tooLarge(1)]);
    // a dropped folder: said once with the way out, not as an unreadable file
    expect(
      queuedLines({ tokens: ['a', 'b'], tooLarge: 0, unreadable: 1 }, { to: 'phone', folders: 1 }),
    ).toEqual(['2 Dateien gehen an dein Handy.', tExchange.files.group.folder(1)]);
    expect(pickProblem('cancelled')).toBeNull();
    expect(pickProblem('busy-controlled')).toContain('steuert ein Handy');
    expect(folderProblem(new Error('busy'))).toContain('sobald keine Datei mehr ankommt');
    expect(folderProblem(new Error('busy-controlled'))).toContain('steuert ein Handy');
    expect(folderProblem(new Error('no-folder'))).toContain('Kein Ordner');
  });
});
