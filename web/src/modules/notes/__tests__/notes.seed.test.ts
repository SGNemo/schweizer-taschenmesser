import { describe, expect, it } from 'vitest';
import { createSeedContext } from '@/core/seed/context';
import manifest from '../manifest';
import seedModule from '../seed';

/** QA 8 X1: every example page carries the text that belongs to its title (they were drawn apart before). */
const GOOD: Record<string, RegExp> = {
  'Ideen für den Balkon': /Kräuter|Tomaten/,
  'Wochenplan Meal-Prep': /Nudeln/,
  'Urlaub Ostsee: Packliste & Tipps': /Strandkorb/,
  'Bücher, die ich lesen will': /Bücher/,
  'Renovierung Bad – Fragen an den Installateur': /Fliesen/,
  'Geschenkideen Weihnachten': /Buch|Spiel/,
  'Rezept: Linseneintopf': /Linsen/,
  Fahrradwartung: /Kette|Reifen/,
  'Notizen vom Elternabend': /Klassen|Kuchen/,
  'Lernplan Spanisch': /Vokabeln/,
};

describe('notes seed', () => {
  it.each(['small', 'medium', 'large'] as const)('matches text to title (%s)', (scale) => {
    const rows = seedModule.seed(
      createSeedContext({ moduleId: manifest.id, today: '2026-11-03', scale }),
    );
    const pages = rows.note!.map((r) => r.data as { title: string; body: string });
    const titled = pages.filter((p) => Object.keys(GOOD).some((k) => p.title.startsWith(k)));
    expect(titled.length).toBeGreaterThan(0);
    for (const p of titled) {
      const key = Object.keys(GOOD).find((k) => p.title.startsWith(k))!;
      expect(p.body, p.title).toMatch(GOOD[key]!);
    }
  });
});
