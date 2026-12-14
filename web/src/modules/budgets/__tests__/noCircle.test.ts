import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// CONCEPT §9: the providers of `reserves` and `moneyRows` never read what calls them back (the free number).
describe('budgets money providers', () => {
  it.each(['reserves.ts', 'moneyRows.ts', 'saving.ts', 'proposal.ts'])(
    '%s never reads freeToSpend',
    (file) => {
      const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
      expect(src.replace(/^\s*(\/\/|\*|\/\*).*$/gm, '')).not.toMatch(/freeToSpend/);
    },
  );
});
