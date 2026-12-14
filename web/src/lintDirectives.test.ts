import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Ratchet: an ESLint switch-off carries its reason on the same comment, after ` -- `
 * (`// eslint-disable-next-line react-hooks/exhaustive-deps -- the id says what changed`). A bare switch-off hides
 * whether the rule or the code is wrong; the reason is what a later reader (and a review) checks. New switch-offs
 * without one fail here; the rule itself stays on in `eslint.config.js`.
 */
const WEB = resolve(__dirname, '..');
const ROOTS = ['src', 'e2e', 'scripts'];
const SKIP_DIRS = new Set(['node_modules', 'baselines']);
const MIN_REASON = 8;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP_DIRS.has(name)) return [];
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(?:[cm]?[jt]sx?)$/.test(name) ? [path] : [];
  });
}

// Built from pieces so this file does not trip on its own pattern.
const WORD = ['eslint', 'disable'].join('-');
// A comment that starts with the switch-off, not prose that mentions one (back-ticked, or after text in a block).
const DIRECTIVE = new RegExp(
  `(?<![\\w:'"\`])(?://|/\\*)\\s*${WORD}(?:-next-line|-line)?(?=\\s|\\*/|$)(.*)$`,
);

/** The switch-offs in a source text that have no reason (line number and text). */
function bareDirectives(text: string): { line: number; text: string }[] {
  const out: { line: number; text: string }[] = [];
  text.split('\n').forEach((raw, i) => {
    const m = DIRECTIVE.exec(raw);
    if (!m) return;
    const rest = m[1]!.replace(/\*\/\s*$/, '');
    const reason = /\s--\s+(\S.*)$/.exec(rest)?.[1]?.trim() ?? '';
    if (reason.length < MIN_REASON) out.push({ line: i + 1, text: raw.trim() });
  });
  return out;
}

describe('eslint switch-offs state their reason', () => {
  it('flags a bare directive, accepts one with a reason', () => {
    expect(bareDirectives(`// ${WORD}-next-line no-control-regex`)).toHaveLength(1);
    expect(bareDirectives(`  }, [id]); // ${WORD}-line react-hooks/exhaustive-deps`)).toHaveLength(
      1,
    );
    expect(bareDirectives(`/* ${WORD} no-control-regex */`)).toHaveLength(1);
    expect(bareDirectives(`{/* ${WORD}-next-line a */}`)).toHaveLength(1);
    expect(bareDirectives(`foo();// ${WORD}-line a`)).toHaveLength(1);
    expect(bareDirectives(`// ${WORD}-next-line a -- x`)).toHaveLength(1); // too short to say anything
    expect(bareDirectives(`// ${WORD}-next-line a -- the id says what changed`)).toHaveLength(0);
    expect(bareDirectives(`/* ${WORD} a -- the hidden characters are the point */`)).toHaveLength(
      0,
    );
    expect(bareDirectives(`const note = 'see \`// ${WORD}-next-line\` in the docs';`)).toHaveLength(
      0,
    );
  });

  it('no file in src, e2e or scripts has a switch-off without " -- reason"', () => {
    const bare: string[] = [];
    for (const root of ROOTS)
      for (const file of sourceFiles(join(WEB, root)))
        for (const hit of bareDirectives(readFileSync(file, 'utf8')))
          bare.push(`${relative(WEB, file)}:${hit.line}  ${hit.text}`);
    expect(bare).toEqual([]);
  });
});
