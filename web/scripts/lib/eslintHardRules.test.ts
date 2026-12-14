import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

/**
 * The guards for three hard rules through the real `eslint.config.js` (CLAUDE.md, Formats and UI rules):
 * time through `now()` / `today()`, sorting through the shared i18n collator, no colour literal on a canvas.
 * The last two share `no-restricted-syntax` with the other selector rules, so every block must carry them.
 */
const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const eslint = new ESLint({ cwd: WEB });

async function hits(file: string, code: string, ruleId: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath: resolve(WEB, file) });
  return result!.messages.filter((m) => m.ruleId === ruleId).map((m) => m.message);
}

describe('eslint: time through now()', () => {
  const clock = 'clock/no-wall-clock';
  it('flags Date.now() and a bare new Date()', async () => {
    const code = 'export const a = Date.now();\nexport const b = new Date();\n';
    expect(await hits('src/modules/todos/logic.ts', code, clock)).toHaveLength(2);
    expect(await hits('src/core/backup/x.ts', code, clock)).toHaveLength(2);
    expect(await hits('src/home/Widget.tsx', code, clock)).toHaveLength(2);
  });
  it('a conversion with an argument and now() itself are fine', async () => {
    const code =
      'export const c = new Date(0);\nexport const d = new Date(now());\nexport const e = Date.parse("x");\n';
    expect(await hits('src/modules/todos/logic.ts', code, clock)).toEqual([]);
  });
  it('the clock, tests, fakes and animation timing may read the real clock', async () => {
    const code = 'export const a = Date.now();\nexport const b = new Date();\n';
    for (const file of [
      'src/core/time/now.ts',
      'src/modules/todos/logic.test.ts',
      'src/modules/todos/__tests__/x.ts',
      'src/core/platform/fakeExchange.ts',
      'src/core/sync/testing.ts',
      'src/test-utils.ts',
      'src/ui/scene/useSceneMotion.ts',
    ])
      expect(await hits(file, code, clock), file).toEqual([]);
  });
});

describe('eslint: sorting follows the language', () => {
  const rule = 'no-restricted-syntax';
  const de =
    "export const a = (x: string, y: string) => x.localeCompare(y, 'de');\nexport const b = new Intl.Collator('de');\n";
  it("flags a fixed 'de' collator wherever the fixed-locale block applies", async () => {
    for (const file of ['src/modules/budgets/x.ts', 'src/core/platform/web/x.ts', 'src/ui/X.tsx'])
      expect(await hits(file, de, rule), file).toHaveLength(2);
  });
  it('the shared collator and a language variable are fine', async () => {
    const code =
      'export const a = (x: string, y: string) => compareText(x, y);\nexport const b = (x: string, y: string, l: string) => x.localeCompare(y, l);\nexport const c = new Intl.Collator(getLang());\n';
    expect(await hits('src/modules/budgets/x.ts', code, rule)).toEqual([]);
  });
  it('core/i18n maps the language itself', async () => {
    expect(await hits('src/core/i18n/x.ts', de, rule)).toEqual([]);
  });
});

describe('eslint: no colour literal on a canvas', () => {
  const rule = 'no-restricted-syntax';
  const code =
    "declare const ctx: CanvasRenderingContext2D;\nctx.fillStyle = '#fff';\nctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';\nctx.createLinearGradient(0, 0, 1, 1).addColorStop(0, 'rgb(1 1 1)');\nexport {};\n";
  it('flags hex, rgb() and hsl() literals in every block', async () => {
    for (const file of [
      'src/modules/disk/components/X.tsx',
      'src/core/platform/web/x.ts',
      'src/core/i18n/x.ts',
      'src/ui/x.ts',
    ])
      expect(await hits(file, code, rule), file).toHaveLength(3);
  });
  it('a value from a token or a variable is fine', async () => {
    const ok =
      'declare const ctx: CanvasRenderingContext2D;\ndeclare const p: { text: string };\nctx.fillStyle = p.text;\nctx.strokeStyle = withAlpha(p.text, 0.2);\nexport {};\n';
    expect(await hits('src/modules/disk/components/X.tsx', ok, rule)).toEqual([]);
  });
});
