import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkModule, checkPictures, checkScene, SIGN_IDS, SPOT_IDS } from './checkModules';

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

describe('checkScene (package 3b: the panorama-only picture of a module)', () => {
  const m = (scene: string, id = 'planner') =>
    `export const m = { id: '${id}', widgets: [ { id: 'week', component: () => import('./widgets/W') } ], ${scene} };`;
  it('accepts a spot of the registry with its vars hook, and a manifest without one', () => {
    expect(
      checkScene('planner', m("scene: { spot: 'way', vars: () => import('./wayScene') }")),
    ).toEqual([]);
    expect(checkScene('planner', m(''))).toEqual([]);
  });
  it('rejects a bad spot, missing vars, a sign, and any scene in accounts', () => {
    expect(
      checkScene('planner', m("scene: { spot: 'moon', vars: () => import('./p') }"))[0],
    ).toMatch(/spot "moon"/);
    expect(checkScene('planner', m("scene: { spot: 'way' }"))[0]).toMatch(/needs `vars`/);
    expect(checkScene('planner', m("scene: { vars: () => import('./p') }"))[0]).toMatch(
      /needs a `spot`/,
    );
    expect(
      checkScene(
        'planner',
        m("scene: { spot: 'way', sign: 'ring', vars: () => import('./p') }"),
      )[0],
    ).toMatch(/no `sign`/);
    expect(
      checkScene('accounts', m("scene: { spot: 'way', vars: () => import('./p') }", 'accounts'))[0],
    ).toMatch(/not allowed/);
  });
  it('accepts only `spot` and `vars`, written inline', () => {
    for (const key of ['step: 2', 'own: true'])
      expect(
        checkScene('planner', m(`scene: { spot: 'way', ${key}, vars: () => import('./p') }`)).join(
          '\n',
        ),
      ).toMatch(/has no `(step|own)`/);
    expect(checkScene('planner', m('scene: wayScene'))[0]).toMatch(/inline/);
  });
  it('reserves the widget id `scene` for it', () => {
    const own = `export const m = { widgets: [ { id: 'scene', component: () => import('./widgets/S') } ] };`;
    expect(checkScene('demo', own)[0]).toMatch(/widget id "scene" is reserved/);
  });
  it('the planner names its way here (no widget is counted for it)', () => {
    const src = readFileSync(resolve(__dirname, '../../src/modules/planner/manifest.ts'), 'utf8');
    expect(checkScene('planner', src)).toEqual([]);
    expect(src).toMatch(/\bscene:\s*\{\s*spot:\s*'way'/);
  });
});
