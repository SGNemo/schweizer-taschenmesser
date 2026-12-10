import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

/**
 * The modules of QA round 4, X13, and QA round 8, F1 (accounts, routines, vault, feeds): a double click on
 * "Speichern" saved twice.
 */
const MODULES = [
  'budgets',
  'finance',
  'invoices',
  'subscriptions',
  'calendar',
  'timetrack',
  'habits',
  'pantry',
  'people',
  'lists',
  'bookmarks',
  'maps',
  'notes',
  'accounts',
  'routines',
  'vault',
  'feeds',
  // QA 8 follow-up: adding a download, a torrent and a track to a playlist.
  'downloads',
  'music',
];

/** Not editors of entries: the vault's own screens (unlock, set up) stay out of this package (QA 8: nothing at the vault). */
const NOT_EDITORS = new Set([
  'accounts/components/LockScreen.tsx',
  'accounts/components/SetupScreen.tsx',
]);

/** The editors of a module: its components and its pages. */
function editorFiles(mod: string): { name: string; text: string }[] {
  const out: { name: string; text: string }[] = [];
  for (const sub of ['components', 'routes']) {
    const dir = join(__dirname, mod, sub);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.tsx') && !x.includes('.test.')))
      if (!NOT_EDITORS.has(`${mod}/${sub}/${f}`))
        out.push({ name: `${mod}/${sub}/${f}`, text: readFileSync(join(dir, f), 'utf8') });
  }
  return out;
}

it('covers every listed module', () => {
  for (const mod of MODULES) expect(editorFiles(mod).length, mod).toBeGreaterThan(0);
});

/**
 * `Form` locks while the promise of `onSubmit` runs; `() => void save()` hands it nothing to wait
 * for, so a double click saves twice again.
 */
it('editor forms hand their save promise to Form', () => {
  const found = MODULES.flatMap(editorFiles)
    .filter((f) => /<Form[^>]*\bonSubmit=\{\(\) => void /.test(f.text))
    .map((f) => f.name);
  expect(found).toEqual([]);
});

/**
 * A plain `<form>` has no lock at all (QA 8 F1: feeds added a feed twice); the editors of QA 8 use `Form`.
 */
it('the QA 8 editors use Form, not a plain <form> with an async submit', () => {
  const found = ['accounts', 'routines', 'vault', 'feeds']
    .flatMap(editorFiles)
    .filter((f) => /<form\b[^>]*onSubmit=\{\(e\) => void /.test(f.text))
    .map((f) => f.name);
  expect(found).toEqual([]);
});
