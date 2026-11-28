import { describe, expect, it } from 'vitest';
import {
  checkAutomationSource,
  checkDeleteSource,
  checkMaturity,
  checkPictures,
  checkModule,
  checkRowSource,
  checkSettingsFieldMeta,
  checkSettingsSource,
  checkWidgetSource,
  SIGN_IDS,
  SPOT_IDS,
} from './checkModules';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const good = `
const manifest = {
  id: 'x',
  widgets: [
    { id: 'a', title: 'A', defaultSize: 's', sizes: ALL_WIDGET_SIZES, component: () => import('./widgets/AWidget') },
  ],
  layout: 'wide',
  identity: { hue: 'teal', widget: 'kennzahl', head: 'standard', signature: 'bankCard' },
  platforms: ['desktop'],
  maturity: 'stable',
  seed: { version: 1, dependsOn: [] },
};`;
const has =
  (...files: string[]) =>
  (rel: string) =>
    files.includes(rel);

describe('checkMaturity', () => {
  it('wants maturity in every module and tool manifest (build error on purpose)', () => {
    expect(checkMaturity('x', good)).toEqual([]);
    expect(checkMaturity('x', good.replace("maturity: 'stable',", ''))).toEqual([
      "x: manifest has no `maturity` ('stable' or 'preview' is mandatory)",
    ]);
    expect(checkMaturity('x', good.replace("'stable'", "'preview'"))).toEqual([]);
    expect(checkMaturity('tool y', good.replace("'stable'", "'beta'")).join()).toContain(
      'unknown maturity "beta"',
    );
    // checkModule reports it too, for modules.
    expect(
      checkModule({
        id: 'x',
        manifest: good.replace("maturity: 'stable',", ''),
        fileExists: () => true,
      }).join(),
    ).toContain('no `maturity`');
  });
});

describe('checkModule', () => {
  it('accepts a complete manifest', () => {
    expect(
      checkModule({ id: 'x', manifest: good, fileExists: has('widgets/AWidget.tsx', 'seed.ts') }),
    ).toEqual([]);
  });

  it('requires an identity from the fixed hue and widget-type lists', () => {
    const files = has('widgets/AWidget.tsx', 'seed.ts');
    const without = good.replace(/\n {2}identity: \{[^}]*\},/, '');
    expect(checkModule({ id: 'x', manifest: without, fileExists: files }).join()).toContain(
      'identity',
    );
    const badHue = good.replace("hue: 'teal'", "hue: 'mauve'");
    expect(checkModule({ id: 'x', manifest: badHue, fileExists: files }).join()).toContain(
      'identity.hue "mauve"',
    );
    // Dropped in identity v3.1: the checker says so instead of ignoring the field.
    const dropped = good.replace("hue: 'teal',", "hue: 'teal', widgetType: 'kpi',");
    expect(checkModule({ id: 'x', manifest: dropped, fileExists: files }).join()).toContain(
      'identity.widgetType was dropped',
    );
  });

  it('requires the identity v3 fields (widget, head, signature) from their lists', () => {
    const files = has('widgets/AWidget.tsx', 'seed.ts');
    for (const [from, to, expected] of [
      ["head: 'standard'", "head: 'banner'", 'identity.head "banner"'],
      ["head: 'standard'", "head: 'figure'", 'identity.head "figure"'],
      // Identity 4.0: a silhouette of identity v3 is no head variant any more; the stage is one.
      ["head: 'standard'", "head: 'kennzahl'", 'identity.head "kennzahl"'],
      ["widget: 'kennzahl'", "widget: 'chart'", 'identity.widget "chart"'],
      ["signature: 'bankCard'", "signature: 'spaceship'", 'identity.signature "spaceship"'],
      ["signature: 'bankCard'", "signature: 'bankCard', shape: 'blob'", 'identity.shape "blob"'],
      ["signature: 'bankCard'", "signature: 'bankCard', hue2: 'pink'", 'identity.hue2 "pink"'],
      ["signature: 'bankCard'", "signature: 'bankCard', hue2: 'teal'", 'identity.hue2 must differ'],
    ] as const)
      expect(
        checkModule({ id: 'x', manifest: good.replace(from, to), fileExists: files }).join(),
      ).toContain(expected);
    expect(
      checkModule({
        id: 'x',
        manifest: good.replace("head: 'standard'", "head: 'stage'"),
        fileExists: files,
      }),
    ).toEqual(checkModule({ id: 'x', manifest: good, fileExists: files }));
    for (const key of ['head', 'widget']) {
      const missing = good.replace(new RegExp(`, ${key}: '[a-z]+'`), '');
      expect(checkModule({ id: 'x', manifest: missing, fileExists: files }).join()).toContain(
        `identity.${key} ""`,
      );
    }
    // The retired v2 surface and the retired hues are no longer accepted.
    expect(
      checkModule({
        id: 'x',
        manifest: good.replace("hue: 'teal'", "hue: 'plum'"),
        fileExists: files,
      }).join(),
    ).toContain('identity.hue "plum"');
  });

  it('fails without a widget (error, not a warning)', () => {
    const m = good.replace(/widgets: \[[\s\S]*?\],\n {2}layout/, 'widgets: [],\n  layout');
    expect(checkModule({ id: 'x', manifest: m, fileExists: has() }).join()).toContain('no widget');
  });

  it('accepts a widget title given as a getter (read in the current language)', () => {
    const m = good.replace("title: 'A',", 'get title() { return t.x.title; },');
    expect(
      checkModule({ id: 'x', manifest: m, fileExists: has('widgets/AWidget.tsx', 'seed.ts') }),
    ).toEqual([]);
    const without = good.replace("title: 'A', ", '');
    expect(
      checkModule({
        id: 'x',
        manifest: without,
        fileExists: has('widgets/AWidget.tsx', 'seed.ts'),
      }).join(),
    ).toContain('`title`');
  });

  it('fails when the widget file is missing or the sizes are not declared', () => {
    expect(checkModule({ id: 'x', manifest: good, fileExists: has() }).join()).toContain('missing');
    const m = good.replace('sizes: ALL_WIDGET_SIZES, ', '');
    expect(
      checkModule({
        id: 'x',
        manifest: m,
        fileExists: has('widgets/AWidget.tsx', 'seed.ts'),
      }).join(),
    ).toContain('`sizes`');
  });

  it('requires a layout (except dev-only modules) and valid platforms', () => {
    const f = has('widgets/AWidget.tsx', 'seed.ts');
    expect(
      checkModule({ id: 'x', manifest: good.replace("layout: 'wide',", ''), fileExists: f }),
    ).toHaveLength(1);
    expect(
      checkModule({
        id: 'x',
        manifest: good.replace("layout: 'wide',", 'devOnly: true,'),
        fileExists: f,
      }),
    ).toEqual([]);
    expect(
      checkModule({ id: 'x', manifest: good.replace('desktop', 'ios'), fileExists: f }),
    ).toHaveLength(1);
    expect(
      checkModule({ id: 'x', manifest: good.replace("['desktop']", '[]'), fileExists: f }),
    ).toHaveLength(1);
  });
});

describe('checkModule: seed contract', () => {
  const f = has('widgets/AWidget.tsx', 'seed.ts');

  it('requires the manifest field and seed.ts', () => {
    const noField = good.replace('  seed: { version: 1, dependsOn: [] },\n', '');
    expect(checkModule({ id: 'x', manifest: noField, fileExists: f }).join()).toContain('no `seed');
    expect(
      checkModule({ id: 'x', manifest: good, fileExists: has('widgets/AWidget.tsx') }).join(),
    ).toContain('seed.ts is missing');
  });

  it('accepts live-data modules without seed.ts but not with one', () => {
    const live = good.replace('dependsOn: []', "dependsOn: [], none: 'live-data'");
    expect(
      checkModule({ id: 'x', manifest: live, fileExists: has('widgets/AWidget.tsx') }),
    ).toEqual([]);
    expect(checkModule({ id: 'x', manifest: live, fileExists: f }).join()).toContain('exists');
  });

  it('wants a numeric version and dependsOn', () => {
    const bad = good.replace('{ version: 1, dependsOn: [] }', '{ }');
    expect(checkModule({ id: 'x', manifest: bad, fileExists: f })).toHaveLength(2);
  });
});

describe('checkModule: retired modules', () => {
  const retired = `const manifest = { id: 'x', retired: true, maturity: 'stable', widgets: [], seed: { version: 1, dependsOn: [], none: 'retired' } };`;

  it('need no widget, layout or seed.ts', () => {
    expect(checkModule({ id: 'x', manifest: retired, fileExists: has() })).toEqual([]);
  });

  it('must say so in the seed and must not ship seed.ts or widgets', () => {
    const plain = retired.replace(", none: 'retired'", '');
    expect(checkModule({ id: 'x', manifest: plain, fileExists: has() }).join()).toContain('none');
    expect(
      checkModule({ id: 'x', manifest: retired, fileExists: has('seed.ts') }).join(),
    ).toContain('seed.ts');
  });
});

describe('checkWidgetSource', () => {
  it('wants an empty state or a link', () => {
    expect(checkWidgetSource('x', 'w', 'return <p>hi</p>')).toHaveLength(1);
    expect(checkWidgetSource('x', 'w', 'emptyAction={{}}')).toEqual([]);
    // the catalogue types bring their own empty state; the status card carries its action
    expect(checkWidgetSource('x', 'w', '<GaugeList empty="Leer" entries={[]} />')).toEqual([]);
    expect(checkWidgetSource('x', 'w', '<StatusCard icon="lock" state="x" />')).toEqual([]);
  });
});

describe('checkSettingsSource', () => {
  const categories = ['module', 'sicherheit'];
  it('accepts a known category and a missing one', () => {
    expect(
      checkSettingsSource('x', "export const settings = { category: 'sicherheit' }", categories),
    ).toEqual([]);
    expect(checkSettingsSource('x', 'export const settings = { fields: [] }', categories)).toEqual(
      [],
    );
  });
  it('rejects an unknown category', () => {
    expect(checkSettingsSource('x', "{ category: 'misc' }", categories)).toHaveLength(1);
  });
});

describe('checkSettingsFieldMeta', () => {
  const groups = ['general', 'display'];
  const levels = ['basic', 'advanced'];
  it('accepts known groups and levels and sources without them', () => {
    expect(
      checkSettingsFieldMeta(
        'x',
        "fields: [{ key: 'a', group: 'display', level: 'advanced' }]",
        groups,
        levels,
      ),
    ).toEqual([]);
    expect(checkSettingsFieldMeta('x', '{ fields: [] }', groups, levels)).toEqual([]);
  });
  it('rejects an unknown group or level', () => {
    const field = (meta: string) => `fields: [{ key: 'a', type: 'text', ${meta} }]`;
    expect(checkSettingsFieldMeta('x', field("group: 'misc'"), groups, levels)).toHaveLength(1);
    expect(checkSettingsFieldMeta('x', field("level: 'pro'"), groups, levels)).toHaveLength(1);
  });
  it('ignores a setting that is itself named group or level', () => {
    const source = [
      "defaults: { group: 'family', level: 'pro' },",
      'fields: [',
      "  { key: 'group', type: 'select', options: [{ value: 'family', label: 'F' }] },",
      "  { key: 'level', type: 'text', group: 'display' },",
      '],',
    ].join('\n');
    expect(checkSettingsFieldMeta('x', source, groups, levels)).toEqual([]);
  });
});

describe('checkDeleteSource', () => {
  it('flags a direct repo removal without undo', () => {
    expect(checkDeleteSource('x', 'components/E.tsx', 'await itemRepo.remove(id);')).toHaveLength(
      1,
    );
    expect(checkDeleteSource('x', 'routes/P.tsx', 'void itemRepo.removeMany(ids);')).toHaveLength(
      1,
    );
  });
  it('accepts removals wrapped in the undo helpers', () => {
    expect(
      checkDeleteSource(
        'x',
        'components/E.tsx',
        'await deleteWithUndo(() => itemRepo.remove(id));',
      ),
    ).toEqual([]);
    expect(
      checkDeleteSource(
        'x',
        'routes/P.tsx',
        'undoableWithToast(a, b, () => itemRepo.removeMany(ids));',
      ),
    ).toEqual([]);
  });
  it('ignores files without a repo removal', () => {
    expect(checkDeleteSource('x', 'routes/P.tsx', 'await deletePerson(id);')).toEqual([]);
  });
});

describe('checkRowSource', () => {
  const own = '<Card as="li"><button onClick={() => setTarget(s)}>x</button></Card>';
  it('flags hand-made rows that open an editor', () => {
    expect(checkRowSource('x', 'routes/P.tsx', own)).toHaveLength(1);
  });
  it('accepts ItemRow, or a stated reason', () => {
    expect(checkRowSource('x', 'routes/P.tsx', `${own} <ItemRow />`)).toEqual([]);
    expect(
      checkRowSource('x', 'routes/P.tsx', `// comfort-custom-row: progress cards\n${own}`),
    ).toEqual([]);
  });
  it('ignores lists that open nothing', () => {
    expect(checkRowSource('x', 'routes/P.tsx', '<li>step</li>')).toEqual([]);
  });
});

describe('checkAutomationSource', () => {
  const ai = `export const aiSchema = {
  actions: {
    create: {
      kind: 'create',
      collection: 'task',
    },
    delete: {
      kind: 'delete',
      collection: 'task',
    },
  },
};`;
  const ok = `export const automation = { actions: ['create'] }; export default automation;`;

  it('accepts a create action that exists', () => {
    expect(checkAutomationSource('todos', ok, ai)).toEqual([]);
  });
  it('refuses delete, unknown ids and actions without ai.ts', () => {
    expect(checkAutomationSource('todos', ok.replace('create', 'delete'), ai)).toEqual([
      'todos: automation.actions "delete" deletes, which rules never do',
    ]);
    expect(checkAutomationSource('todos', ok.replace('create', 'ghost'), ai)).toEqual([
      'todos: automation.actions "ghost" is not in ai.ts',
    ]);
    expect(checkAutomationSource('mail', ok, undefined)).toEqual([
      'mail: automation.actions needs an ai.ts with aiSchema.actions',
    ]);
  });
  it('allows reporting-only modules and wants both exports', () => {
    expect(
      checkAutomationSource('habits', `export const automation = {}; export default automation;`),
    ).toEqual([]);
    expect(checkAutomationSource('habits', `const automation = {};`)).toEqual([
      'habits: automation.ts must export `automation` and a default',
    ]);
  });
});

it('module package S-b: the manifest of `device` holds no data and opts out of the data API and the assistant', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(
    new URL('../../src/modules/device/manifest.ts', import.meta.url),
    'utf8',
  );
  expect(src).toMatch(/dataSchema: \{ collections: \{\} \}/);
  expect(src).toMatch(/dataApi: false/);
  expect(src).not.toMatch(/aiSchema[,:]/);
  expect(src).not.toMatch(/searchable|platforms:/);
  expect(src).toMatch(/seed: \{ version: 1, dependsOn: \[\], none: 'live-data' \}/);
  expect(checkMaturity('device', src)).toEqual([]);
});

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
