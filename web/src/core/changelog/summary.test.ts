import { describe, expect, it } from 'vitest';
import { parseReleaseNotes } from './notes';
import {
  FOLD_SMALL,
  itemsFromEntries,
  itemsFromSections,
  summarize,
  topItems,
  type SummaryItem,
  type SummaryKind,
} from './summary';
import type { ChangelogEntry } from './types';

const item = (o: Partial<SummaryItem> & { text: string }): SummaryItem => ({
  kind: 'added',
  area: 'app',
  areaLabel: 'App',
  ...o,
});

describe('summarize', () => {
  it('orders the sections breaking, highlight, added, changed, removed, security, fixed, performance', () => {
    const kinds: SummaryKind[] = [
      'performance',
      'fixed',
      'security',
      'removed',
      'changed',
      'added',
      'highlight',
      'breaking',
    ];
    const s = summarize(
      kinds.map((kind) => item({ kind, text: kind })),
      { lang: 'en' },
    );
    expect(s.sections.map((x) => x.kind)).toEqual([...kinds].reverse());
    expect(s.count).toBe(8);
  });

  it('ranks active modules, then app-wide, then switched-off modules, then by label', () => {
    const s = summarize(
      [
        item({ area: 'off', areaLabel: 'Aaa', text: '1' }),
        item({ area: 'app', areaLabel: 'Zzz', text: '2' }),
        item({ area: 'notes', areaLabel: 'Notizen', text: '3' }),
        item({ area: 'calendar', areaLabel: 'Kalender', text: '4' }),
      ],
      { lang: 'de', moduleStates: { off: false, notes: true, calendar: true } },
    );
    const groups = s.sections[0]!.groups;
    expect(groups.map((g) => g.area)).toEqual(['calendar', 'notes', 'app', 'off']);
    expect(groups.map((g) => g.rank)).toEqual([0, 0, 1, 2]);
  });

  it('folds small fixes once an area has FOLD_SMALL of them; two stay rows', () => {
    expect(FOLD_SMALL).toBe(3);
    const fixes = (n: number) =>
      Array.from({ length: n }, (_, i) =>
        item({ kind: 'fixed', area: 'notes', areaLabel: 'Notizen', text: `f${i}`, build: i + 1 }),
      );
    const two = summarize(fixes(2), { lang: 'de' }).sections[0]!.groups[0]!;
    expect(two.items).toHaveLength(2);
    expect(two.small).toHaveLength(0);
    const three = summarize(fixes(3), { lang: 'de' }).sections[0]!.groups[0]!;
    expect(three.items).toHaveLength(0);
    expect(three.small).toHaveLength(3);
    // Added notes never fold.
    const added = summarize(
      fixes(4).map((i) => ({ ...i, kind: 'added' as const })),
      { lang: 'de' },
    ).sections[0]!.groups[0]!;
    expect(added.items).toHaveLength(4);
    expect(added.small).toHaveLength(0);
  });

  it('sorts items of an area newest build first', () => {
    const g = summarize([item({ text: 'old', build: 1 }), item({ text: 'new', build: 5 })], {
      lang: 'en',
    }).sections[0]!.groups[0]!;
    expect(g.items.map((i) => i.text)).toEqual(['new', 'old']);
  });

  it('lists only builds with zero notes as quiet, and gives the range', () => {
    const s = summarize([item({ text: 'a', build: 12 }), item({ text: 'b', build: 10 })], {
      lang: 'en',
      builds: [13, 12, 11, 10],
    });
    expect(s.quietBuilds).toEqual([11, 13]);
    expect(s.from).toBe(10);
    expect(s.to).toBe(13);
  });

  it('has no range without any build numbers', () => {
    const s = summarize([item({ text: 'a' })], { lang: 'en' });
    expect(s.from).toBeUndefined();
    expect(s.to).toBeUndefined();
    expect(s.quietBuilds).toEqual([]);
  });

  it('topItems takes rows in section order, active modules first, and skips folded fixes', () => {
    const s = summarize(
      [
        item({ kind: 'fixed', area: 'n', areaLabel: 'N', text: 'x1' }),
        item({ kind: 'fixed', area: 'n', areaLabel: 'N', text: 'x2' }),
        item({ kind: 'fixed', area: 'n', areaLabel: 'N', text: 'x3' }),
        item({ kind: 'added', area: 'app', areaLabel: 'App', text: 'wide' }),
        item({ kind: 'added', area: 'cal', areaLabel: 'Cal', text: 'cal' }),
        item({ kind: 'highlight', area: 'app', areaLabel: 'App', text: 'hl' }),
      ],
      { lang: 'en', moduleStates: { cal: true } },
    );
    expect(topItems(s, 3).map((i) => i.text)).toEqual(['hl', 'cal', 'wide']);
    expect(topItems(s, 10).map((i) => i.text)).toEqual(['hl', 'cal', 'wide']);
  });
});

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
