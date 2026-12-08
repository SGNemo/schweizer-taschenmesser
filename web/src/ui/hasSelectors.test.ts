import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * No `:has()` that stands alone in a compound and has more selector after it (`:has(> .a) > b`, `x > :has(.a) b`):
 * once its sheet was loaded, Chromium restyled nearly the whole document on DOM changes anywhere (resize phase 2
 * package 4: 1100–1900 elements per sidebar toggle on every page, docs/perf/FEEL-2026-12.md). A `:has()` as the
 * subject (`:has(> .a)`, `.card:has(.a)`) or with a class, id, type or attribute in its compound (`.a:has(.b) .c`) is
 * fine.
 */
const SRC = resolve(__dirname, '..');

function cssFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return cssFiles(path);
    return name.endsWith('.css') ? [path] : [];
  });
}

/** The selectors of a sheet, comma lists split at their top level, whitespace collapsed. */
function selectors(css: string): string[] {
  const out: string[] = [];
  for (const m of css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{};]+)\{/g)) {
    const text = m[1]!.trim().replace(/\s+/g, ' ');
    if (text.startsWith('@')) continue;
    let depth = 0;
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (c === ',' && depth === 0) {
        out.push(text.slice(start, i).trim());
        start = i + 1;
      }
    }
    out.push(text.slice(start).trim());
  }
  return out;
}

/** Whether `selector` has a bare `:has()` compound with more selector after it. */
export function bareHasBeforeCombinator(selector: string): boolean {
  for (let i = selector.indexOf(':has('); i >= 0; i = selector.indexOf(':has(', i + 1)) {
    const before = selector.slice(0, i).trimEnd();
    if (before && !/[>+~]$/.test(before) && !/\s$/.test(selector.slice(0, i))) continue;
    // the end of the compound: past the parentheses and any pseudo-classes that follow
    let j = i + 4;
    let depth = 0;
    for (; j < selector.length; j++) {
      const c = selector[j];
      if (c === '(') depth++;
      else if (c === ')') depth--;
      else if (depth === 0 && (c === ' ' || c === '>' || c === '+' || c === '~')) break;
    }
    if (selector.slice(j).trim()) return true;
  }
  return false;
}

describe(':has() selectors', () => {
  it('finds the bare form', () => {
    expect(bareHasBeforeCombinator(':has(> .a) > :not(.a)')).toBe(true);
    expect(bareHasBeforeCombinator('.x > :has(.a) .b')).toBe(true);
    expect(bareHasBeforeCombinator(':has(> .a[data-ink="light"])')).toBe(false);
    expect(bareHasBeforeCombinator(':has(~ .a):not(.a)')).toBe(false);
    expect(bareHasBeforeCombinator('li.row > :has(> [data-row])')).toBe(false);
    expect(bareHasBeforeCombinator('.a:has(> .b) .c')).toBe(false);
    expect(bareHasBeforeCombinator('.a:not(:has(.b)) + .c')).toBe(false);
  });

  it('no sheet has a bare :has() with more selector after it', () => {
    const hits = cssFiles(SRC).flatMap((file) =>
      selectors(readFileSync(file, 'utf8'))
        .filter(bareHasBeforeCombinator)
        .map((s) => `${relative(SRC, file)}: ${s}`),
    );
    expect(hits).toEqual([]);
  });
});
