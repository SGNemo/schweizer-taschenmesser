/**
 * Copy check (hand-off 03 "Tests"): every string of the saving package is COPY §6 / §10 word for word, German and
 * English, and none uses the wording COPY lists under "Not to write" (no guilt, no alarm).
 */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { loadCatalog } from '@/core/i18n/catalogs';
import { setLang } from '@/core/i18n/lang';
import { t } from '@/strings';

const copy = readFileSync(
  path.resolve(__dirname, '../../../../../docs/design/finance-saving/COPY.md'),
  'utf8',
);

/** Rows of one COPY section: key, German, English. */
function rows(section: string): { key: string; de: string; en: string }[] {
  const start = copy.indexOf(`## ${section}`);
  const end = copy.indexOf('\n## ', start + 4);
  return copy
    .slice(start, end)
    .split('\n')
    .filter((l) => l.startsWith('| `'))
    .map((l) => l.split(' | ').map((c) => c.replace(/^\| /, '').trim()))
    .map(([key, de, en]) => ({ key: key!.replace(/`/g, ''), de: de!, en: en! }));
}

type Fn = string | ((...a: string[]) => string);
/** The built key for a COPY key, and the placeholders it takes in order. */
function resolve(key: string): { fn: Fn; args: string[] } | undefined {
  const m = /^([\w.]+)(?:\(([^)]*)\))?$/.exec(key);
  if (!m) return undefined;
  const [, dotted, params] = m;
  const args = params ? params.split(',').map((p) => p.trim()) : [];
  const settings: Record<string, string> = {
    'finance.settings.propose': 'propose',
    'finance.settings.proposeHint': 'proposeHint',
    'finance.settings.rest': 'rest',
    'finance.settings.restHint': 'restHint',
  };
  const path = settings[dotted!]
    ? ['settings', settings[dotted!]!]
    : dotted!.startsWith('budgets.')
      ? dotted!.slice('budgets.'.length).split('.')
      : undefined;
  if (!path) return undefined;
  let node: unknown = t.budgets.saving;
  for (const p of path) node = (node as Record<string, unknown> | undefined)?.[p];
  return node === undefined ? undefined : { fn: node as Fn, args };
}

function render(fn: Fn, args: string[], text: string): string {
  if (typeof fn === 'string') return fn;
  // `{income}` is the first parameter wherever the COPY string carries it.
  const all = text.includes('{income}') && !args.includes('income') ? ['income', ...args] : args;
  return fn(...all.map((a) => `{${a}}`));
}

const BUILT = [...rows('6. Sparen'), ...rows('10. Settings')].filter((r) => resolve(r.key));

beforeAll(() => loadCatalog('en'));
afterEach(() => setLang('de'));

describe('COPY §6, §10 word for word', () => {
  it('covers the package keys', () => {
    expect(BUILT.length).toBeGreaterThanOrEqual(30);
  });

  it.each(BUILT.map((r) => [r.key, r] as const))('%s', (_key, r) => {
    setLang('de');
    const de = resolve(r.key)!;
    expect(render(de.fn, de.args, r.de)).toBe(r.de);
    setLang('en');
    const en = resolve(r.key)!;
    expect(render(en.fn, en.args, r.en)).toBe(r.en.replace(/^"|"$/g, ''));
  });
});

describe('no guilt wording', () => {
  const words = [
    /überspring/i,
    /leider/i,
    /zu viel/i,
    /achtung/i,
    /!/,
    /verpasst/i,
    /schon wieder/i,
  ];
  it('no string of the package uses it', () => {
    setLang('de');
    const all: string[] = [];
    const walk = (n: unknown): void => {
      if (typeof n === 'string') all.push(n);
      else if (typeof n === 'function') all.push((n as (...a: string[]) => string)('a', 'b', 'c'));
      else if (n && typeof n === 'object') Object.values(n).forEach(walk);
    };
    walk(t.budgets.saving);
    for (const s of all) for (const w of words) expect(s).not.toMatch(w);
  });
});
