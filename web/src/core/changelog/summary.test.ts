import { describe, expect, it } from 'vitest';
import { parseReleaseNotes } from './notes';
import { itemsFromEntries, itemsFromSections } from './summary';
import type { ChangelogEntry } from './types';

describe('itemsFromEntries', () => {
  const entry: ChangelogEntry = {
    type: 'fixed',
    area: 'calendar',
    breaking: false,
    highlight: false,
    de: 'de-Text',
    en: 'en-Text',
    build: 7,
  };
  const areas = { calendar: { de: 'Kalender', en: 'Calendar' } };
  it('picks the language and derives the kind', () => {
    expect(itemsFromEntries([entry], areas, 'de')[0]).toEqual({
      kind: 'fixed',
      area: 'calendar',
      areaLabel: 'Kalender',
      text: 'de-Text',
      build: 7,
    });
    expect(itemsFromEntries([entry], areas, 'fr')[0]).toMatchObject({
      areaLabel: 'Calendar',
      text: 'en-Text',
    });
    expect(itemsFromEntries([{ ...entry, highlight: true }], areas, 'en')[0]!.kind).toBe(
      'highlight',
    );
    expect(
      itemsFromEntries([{ ...entry, highlight: true, breaking: true }], areas, 'en')[0]!.kind,
    ).toBe('breaking');
  });
  it('keeps the area id as label when the area is unknown', () => {
    expect(itemsFromEntries([{ ...entry, area: 'zzz' }], areas, 'en')[0]!.areaLabel).toBe('zzz');
  });
});

describe('itemsFromSections', () => {
  const areas = { calendar: { de: 'Kalender', en: 'Calendar' } };
  const de = (md: string) => parseReleaseNotes(md, 'de').sections;
  it('maps German headings and area labels back to ids, with the build', () => {
    const items = itemsFromSections(
      de(
        [
          '## Build 5',
          '### Neu',
          '- **Kalender:** Feiertage.',
          '### Behoben',
          '- **Kalender:** Ein Fehler.',
          '### Geschwindigkeit',
          '- **Kalender:** Schneller.',
        ].join('\n'),
      ),
      areas,
    );
    expect(items.map((i) => [i.kind, i.area, i.build])).toEqual([
      ['added', 'calendar', 5],
      ['fixed', 'calendar', 5],
      ['performance', 'calendar', 5],
    ]);
    expect(items[0]!.text).toBe('Feiertage.');
  });
  it('maps English headings and English area labels', () => {
    const items = itemsFromSections(
      parseReleaseNotes(
        [
          '## Build 6',
          '### Highlights',
          '- **Calendar:** Big.',
          '### Removed',
          '- **Calendar:** Gone.',
        ].join('\n'),
        'en',
      ).sections,
      areas,
    );
    expect(items.map((i) => [i.kind, i.area])).toEqual([
      ['highlight', 'calendar'],
      ['removed', 'calendar'],
    ]);
  });
  it('treats the warning block as breaking', () => {
    const items = itemsFromSections(
      de(
        ['## Build 7', '### Wichtig vor dem Update', '- **App:** Datenbank wird umgestellt.'].join(
          '\n',
        ),
      ),
      areas,
    );
    expect(items[0]!.kind).toBe('breaking');
  });
  it('keeps an unknown label as the label and an unknown heading as changed', () => {
    const items = itemsFromSections(
      de(['## Build 8', '### Sonstiges', '- **Mystery:** Etwas.'].join('\n')),
      areas,
    );
    expect(items[0]).toMatchObject({ kind: 'changed', area: 'Mystery', areaLabel: 'Mystery' });
  });
});
