import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkModule, checkPictures, SIGN_IDS, SPOT_IDS } from './checkModules';

describe('checkPictures (living scenes, CONCEPT-KIT §4)', () => {
  const w = (pic: string, id = 'a') =>
    `{ id: '${id}', title: 'A', component: () => import('./widgets/A'), picture: ${pic} },`;
  it("keeps its id lists in step with the kit's registries", () => {
    const union = (file: string, type: string) => {
      const src = readFileSync(resolve(__dirname, '../../src/ui/scene', file), 'utf8');
      const body = new RegExp(`type ${type} =([^;]+);`).exec(src)![1]!;
      return [...body.matchAll(/'([a-zA-Z]+)'/g)].map((m) => m[1]!).sort();
    };
    expect([...SPOT_IDS].sort()).toEqual(union('spots/types.ts', 'SpotId'));
    expect([...SIGN_IDS].sort()).toEqual(union('signs/types.ts', 'SignId'));
  });
  it("accepts a full step-2 picture, a step-1 sign and the weather's own scene", () => {
    expect(
      checkPictures(
        'habits',
        w("{ step: 2, spot: 'garden', sign: 'ring', vars: () => import('./picture') }"),
      ),
    ).toEqual([]);
    expect(
      checkPictures('pantry', w("{ step: 1, sign: 'shelf', vars: () => import('./picture') }")),
    ).toEqual([]);
    expect(checkPictures('clock', w('{ step: 1 }'))).toEqual([]);
    expect(checkPictures('weather', w('{ step: 2, own: true }', 'today'))).toEqual([]);
  });
  it('wants spot, vars and a fallback sign for step 2 unless own or a named case', () => {
    const errs = checkPictures('habits', w('{ step: 2 }'));
    expect(errs.join('\n')).toMatch(/needs a `spot`/);
    expect(errs.join('\n')).toMatch(/needs `vars`/);
    expect(errs.join('\n')).toMatch(/fallback `sign`/);
    expect(
      checkPictures('todos', w("{ step: 2, spot: 'lake', vars: () => import('./p') }", 'next')),
    ).toEqual([]);
  });
  it("package 7: the four small scenes keep their mark; music's sky tile has no spot, its vars are optional", () => {
    for (const [mod, wid, spot] of [
      ['lists', 'packing', 'camp'],
      ['people', 'next', 'party'],
      ['calendar', 'today', 'wire'],
    ] as const)
      expect(
        checkPictures(mod, w(`{ step: 2, spot: '${spot}', vars: () => import('./picture') }`, wid)),
      ).toEqual([]);
    expect(checkPictures('music', w('{ step: 2 }', 'player'))).toEqual([]);
    expect(
      checkPictures('music', w("{ step: 2, vars: () => import('./pictureVars') }", 'player')),
    ).toEqual([]);
    expect(
      checkPictures('music', w("{ step: 2, spot: 'lake', vars: () => import('./p') }", 'player')),
    ).toEqual([
      'music: widget "player" picture a sky scene has no `spot` (the widget places its tile)',
    ]);
  });
  it("counts a picture's vars import as no widget", () => {
    const manifest = `export const m = { maturity: 'stable', widgets: [ { id: 'a', title: 'A', defaultSize: 's', sizes: [], component: () => import('./widgets/A'), picture: { step: 2, spot: 'camp', vars: () => import('./picture') } } ] };`;
    const errs = checkModule({ id: 'lists', manifest, fileExists: () => true });
    expect(errs.filter((e) => /every widget needs/.test(e))).toEqual([]);
    const missing = checkModule({
      id: 'lists',
      manifest,
      fileExists: (f) => !f.startsWith('picture'),
    });
    expect(missing.join('\n')).toMatch(/"picture" is missing/);
  });
  it('refuses unknown ids, a step outside 1 | 2, `own` elsewhere and any picture in accounts', () => {
    expect(
      checkPictures(
        'x',
        w("{ step: 2, spot: 'moon', sign: 'ring', vars: () => import('./p') }"),
      )[0],
    ).toMatch(/spot "moon"/);
    expect(
      checkPictures('x', w("{ step: 1, sign: 'star', vars: () => import('./p') }"))[0],
    ).toMatch(/sign "star"/);
    expect(checkPictures('x', w('{ step: 3 }'))[0]).toMatch(/step: 1 \| 2/);
    expect(checkPictures('x', w('{ step: 2, own: true }'))[0]).toMatch(/weather card/);
    expect(checkPictures('accounts', w('{ step: 1 }'))[0]).toMatch(/not allowed/);
  });
});
