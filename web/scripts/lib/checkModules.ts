/**
 * Static completeness check of module manifests (`npm run check:modules`). Works on the source
 * text so it runs without a build; `src/core/modules/widgets.test.tsx` is the runtime counterpart.
 */

export interface ModuleSource {
  id: string;
  manifest: string;
  /** True when the file exists (path relative to the module folder, extension optional). */
  fileExists: (relative: string) => boolean;
}

const PLATFORMS = ['web', 'desktop', 'android'];
/** Keep in step with `PAGE_LAYOUTS` in `src/core/modules/types.ts` (pinned by `src/core/modules/layouts.test.ts`). */
export const LAYOUTS = ['narrow', 'content', 'reading', 'split', 'wide', 'full'];
/** Keep in step with the lists in `src/core/modules/types.ts` (pinned by the registry test). */
export const HUES = [
  'lime',
  'moss',
  'fern',
  'teal',
  'ocean',
  'sky',
  'cobalt',
  'indigo',
  'violet',
  'orchid',
  'slate',
];
export const HEAD_VARIANTS = ['standard', 'stage'];
export const WIDGET_VARIANTS = [
  'kennzahl',
  'zeitleiste',
  'fortschritt',
  'cover',
  'himmel',
  'kacheln',
  'status',
  'notiz',
  'fokus',
  'faellig',
  'checkliste',
];
export const TYPE_ACCENTS = ['sans', 'thin', 'mono', 'serif'];
export const CARD_SHAPES = ['soft', 'round', 'sharp'];
/** One signature library for modules and tools (identity v3.1, `@/ui/identity`). */
export const SIGNATURES = [
  // modules
  'sky',
  'coverTone',
  'bankCard',
  'ring',
  'calendarLeaf',
  'stopwatch',
  'todayCard',
  'receipt',
  'bill',
  'cycle',
  'envelope',
  'shelf',
  'avatarRing',
  'pin',
  'pinboard',
  'notePaper',
  'bubble',
  'addressBar',
  'stamp',
  'masthead',
  'folderTab',
  'vaultDoor',
  'gauges',
  'arrowProgress',
  'weekBars',
  'dumbbell',
  'dial',
  'handoff',
  // tools
  'display',
  'flow',
  'globe',
  'dice',
  'qrFrame',
  'idCard',
  'photoFrame',
  'pageStack',
  'viewfinder',
  'terminal',
  'splitPage',
  'pattern',
  'none',
];

/** The text of the `widgets: [ … ]` array (balanced brackets), or undefined. */
function widgetsBlock(src: string): string | undefined {
  const start = src.search(/\bwidgets:\s*\[/);
  if (start < 0) return undefined;
  const open = src.indexOf('[', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '[') depth++;
    else if (src[i] === ']' && --depth === 0) return src.slice(open + 1, i);
  }
  return undefined;
}

/** Keep in step with `ui/scene/spots/types.ts` and `ui/scene/signs/types.ts` (pinned by `checkModules.test.ts`). */
export const SPOT_IDS = ['way', 'lake', 'garden', 'camp', 'party', 'wire'];
export const SIGN_IDS = ['weekBars', 'arrowBand', 'shelf', 'ring', 'ticks'];
/** Step-2 widgets that keep their grey mark instead of a fallback sign (CONCEPT-KIT §4; package 7 adds its own). */
export const NO_FALLBACK_SIGN = ['todos:next', 'lists:packing', 'people:next', 'calendar:today'];
/**
 * Step-2 sky scenes: the widget places a sky tile itself (music's aurora, handoff 07), so it has no spot and hands the
 * panorama nothing (its aurora stays in the card, maintainer 2026-12-02).
 */
export const SKY_SCENES = ['music:player'];

/** The top-level `{ … }` objects of an array's text. */
function objectsOf(block: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < block.length; i++) {
    const c = block[i];
    if (c === '{' && depth++ === 0) start = i;
    else if (c === '}' && --depth === 0 && start >= 0) out.push(block.slice(start, i + 1));
  }
  return out;
}

/**
 * The picture contract (living scenes, CONCEPT-KIT §4): `picture: { step, spot?, sign?, vars?, own? }`. Step 2 needs a
 * spot, a fallback sign and the vars hook unless it is the weather's own scene; ids come from the kit's registries;
 * `own` is the weather card's alone; `accounts` never has a picture.
 */
export function checkPictures(id: string, block: string): string[] {
  const errors: string[] = [];
  for (const widget of objectsOf(block)) {
    const at = widget.search(/\bpicture:\s*\{/);
    if (at < 0) continue;
    const pic = objectsOf(widget.slice(at))[0] ?? '';
    const wid = /\bid:\s*['"]([^'"]+)['"]/.exec(widget.replace(pic, ''))?.[1] ?? '?';
    const key = `${id}:${wid}`;
    const fail = (msg: string) => errors.push(`${id}: widget "${wid}" picture ${msg}`);
    if (id === 'accounts') {
      fail('is not allowed (the vault never shows a picture)');
      continue;
    }
    const step = /\bstep:\s*(\d)/.exec(pic)?.[1];
    const spot = /\bspot:\s*['"]([^'"]+)['"]/.exec(pic)?.[1];
    const sign = /\bsign:\s*['"]([^'"]+)['"]/.exec(pic)?.[1];
    const vars = /\bvars:/.test(pic);
    const own = /\bown:\s*true/.test(pic);
    if (step !== '1' && step !== '2') fail('needs `step: 1 | 2`');
    if (spot !== undefined && !SPOT_IDS.includes(spot))
      fail(`spot "${spot}" is not one of ${SPOT_IDS.join(', ')}`);
    if (sign !== undefined && !SIGN_IDS.includes(sign))
      fail(`sign "${sign}" is not one of ${SIGN_IDS.join(', ')}`);
    if (own && key !== 'weather:today') fail("`own` is the weather card's alone");
    if (step === '2' && !own && SKY_SCENES.includes(key)) {
      if (spot) fail('a sky scene has no `spot` (the widget places its tile)');
    } else if (step === '2' && !own) {
      if (!spot) fail('step 2 needs a `spot`');
      if (!vars) fail('step 2 needs `vars`');
      if (!sign && !NO_FALLBACK_SIGN.includes(key)) fail('step 2 needs a fallback `sign`');
    }
    if (step === '1' && sign && !vars) fail('a sign needs `vars` (its value)');
  }
  return errors;
}

/**
 * A module's panorama-only picture (living scenes, package 3b): `scene: { spot, vars }` outside the widgets – a spot
 * from the kit's registry and its vars hook, never a sign (it is no card), never in `accounts`.
 */
export function checkScene(id: string, manifest: string): string[] {
  const block = widgetsBlock(manifest);
  const errors: string[] = [];
  const fail = (msg: string) => errors.push(`${id}: scene ${msg}`);
  // the key `<id>:scene` is the scene's: no widget may take the id `scene`
  if (block !== undefined && /\bid:\s*['"]scene['"]/.test(block))
    errors.push(`${id}: widget id "scene" is reserved (a module's panorama-only picture)`);
  const rest = block === undefined ? manifest : manifest.replace(block, '');
  const at = rest.search(/\bscene\s*:/);
  if (at < 0) return errors;
  if (id === 'accounts')
    return [...errors, `${id}: scene is not allowed (the vault never shows a picture)`];
  // written inline, so it can be checked: `scene: { spot: '…', vars: () => import('./…') }`
  if (!/^scene\s*:\s*\{/.test(rest.slice(at))) {
    fail('must be written inline as `scene: { spot, vars }`');
    return errors;
  }
  const scene = objectsOf(rest.slice(at))[0] ?? '';
  const keys = [...scene.slice(1, -1).matchAll(/(?:^|[,{\s])([a-zA-Z_$][\w$]*)\s*:/g)]
    .map((m) => m[1]!)
    // only the scene's own keys, not those inside its vars arrow
    .filter((k, i, all) => all.indexOf(k) === i);
  for (const k of keys)
    if (k !== 'spot' && k !== 'vars') fail(`has no \`${k}\` (only \`spot\` and \`vars\`)`);
  const spot = /\bspot:\s*['"]([^'"]+)['"]/.exec(scene)?.[1];
  if (!spot) fail('needs a `spot`');
  else if (!SPOT_IDS.includes(spot)) fail(`spot "${spot}" is not one of ${SPOT_IDS.join(', ')}`);
  if (!/\bvars:/.test(scene)) fail('needs `vars`');
  return errors;
}

const MATURITIES = ['stable', 'preview'];

/**
 * Every module and tool manifest names its maturity (`maturity: 'stable' | 'preview'`); a missing
 * or unknown value is a build error on purpose, so nothing ships without the decision.
 */
export function checkMaturity(id: string, manifest: string): string[] {
  const value = /\bmaturity:\s*['"]([a-z]+)['"]/.exec(manifest)?.[1];
  if (value === undefined)
    return [`${id}: manifest has no \`maturity\` ('stable' or 'preview' is mandatory)`];
  return MATURITIES.includes(value) ? [] : [`${id}: unknown maturity "${value}"`];
}

export function checkModule({ id, manifest, fileExists }: ModuleSource): string[] {
  const errors: string[] = [];
  const fail = (msg: string) => errors.push(`${id}: ${msg}`);
  errors.push(...checkMaturity(id, manifest));

  // Retired modules keep only schema/repo/manifest: no widgets, layout or seed data.
  if (/\bretired:\s*true/.test(manifest)) {
    if (!/\bnone:\s*['"]retired['"]/.test(manifest))
      fail("retired needs `seed: { none: 'retired' }`");
    if (fileExists('seed.ts')) fail('retired modules must not ship seed.ts');
    if (/\bwidgets:\s*\[\s*\{/.test(manifest)) fail('retired modules must not have widgets');
    return errors;
  }

  const block = widgetsBlock(manifest);
  if (block === undefined) fail('manifest has no `widgets` array');
  else {
    // a widget's own file (`component: () => import(…)`); a picture's `vars` hook is imported too but is no widget
    const imports = [...block.matchAll(/import\(\s*['"]\.\/([^'"]+)['"]\s*\)/g)].map((m) => m[1]!);
    const components = [
      ...block.matchAll(/\bcomponent:\s*\(\)\s*=>\s*import\(\s*['"]\.\/([^'"]+)['"]\s*\)/g),
    ].map((m) => m[1]!);
    if (components.length === 0) fail('no widget declared (every module needs at least one)');
    for (const c of imports) {
      if (!fileExists(`${c}.tsx`) && !fileExists(`${c}.ts`)) fail(`widget file "${c}" is missing`);
    }
    const count = (re: RegExp) => [...block.matchAll(re)].length;
    for (const key of ['id', 'title', 'defaultSize', 'sizes'] as const) {
      // A text field may be a getter (`get title() { return t.… }`) so it follows the UI language.
      if (count(new RegExp(`\\b${key}:|\\bget\\s+${key}\\s*\\(`, 'g')) < components.length)
        fail(`every widget needs \`${key}\``);
    }
    errors.push(...checkPictures(id, block));
  }
  errors.push(...checkScene(id, manifest));

  const devOnly = /\bdevOnly:\s*true/.test(manifest);
  const layout = /\blayout:\s*['"]([a-z]+)['"]/.exec(manifest)?.[1];
  if (!layout && !devOnly) fail('manifest has no `layout`');
  if (layout && !LAYOUTS.includes(layout)) fail(`unknown layout "${layout}"`);

  // Identity v3.1: `identity: { hue, widget, head, signature }` from the fixed lists (docs/decisions/ui-shell.md).
  const identity = /\bidentity:\s*\{([^}]*)\}/.exec(manifest)?.[1];
  if (identity === undefined) fail('manifest has no `identity: { hue, widget, head, signature }`');
  else {
    const pick = (key: string) =>
      new RegExp(`\\b${key}:\\s*['"]([a-zA-Z0-9]+)['"]`).exec(identity)?.[1];
    const hue = pick('hue');
    if (!hue || !HUES.includes(hue))
      fail(`identity.hue "${hue ?? ''}" is not in the module palette`);
    const hue2 = pick('hue2');
    if (hue2 !== undefined && !HUES.includes(hue2))
      fail(`identity.hue2 "${hue2}" is not in the module palette`);
    if (hue2 !== undefined && hue2 === hue) fail('identity.hue2 must differ from identity.hue');
    const required: [string, string[]][] = [
      ['widget', WIDGET_VARIANTS],
      ['head', HEAD_VARIANTS],
      ['signature', SIGNATURES],
    ];
    for (const [key, list] of required) {
      const v = pick(key);
      if (!v || !list.includes(v))
        fail(`identity.${key} "${v ?? ''}" must be one of ${list.join(', ')}`);
    }
    const optional: [string, string[]][] = [
      ['type', TYPE_ACCENTS],
      ['shape', CARD_SHAPES],
    ];
    for (const [key, list] of optional) {
      const v = pick(key);
      if (v !== undefined && !list.includes(v))
        fail(`identity.${key} "${v}" must be one of ${list.join(', ')}`);
    }
    for (const key of ['widgetType', 'feedback'])
      if (new RegExp(`\\b${key}:`).test(identity))
        fail(`identity.${key} was dropped in identity v3.1 (remove it)`);
  }

  const platforms = /\bplatforms:\s*\[([^\]]*)\]/.exec(manifest)?.[1];
  if (platforms !== undefined) {
    const list = [...platforms.matchAll(/['"]([a-z]+)['"]/g)].map((m) => m[1]!);
    if (list.length === 0) fail('`platforms` must not be empty (omit it for all)');
    for (const p of list) if (!PLATFORMS.includes(p)) fail(`unknown platform "${p}"`);
  }

  // Seed contract: `seed: { version, dependsOn }` plus a `seed.ts` (docs/HOW-TO.md "Seed bauen").
  const seed = /\bseed:\s*\{([^}]*)\}/.exec(manifest)?.[1];
  if (seed === undefined)
    fail('manifest has no `seed: { version, dependsOn }` (test data is mandatory)');
  else {
    if (!/\bversion:\s*\d+/.test(seed)) fail('`seed.version` must be a number');
    if (!/\bdependsOn:\s*\[/.test(seed)) fail('`seed.dependsOn` is missing (use [] for none)');
    const none = /\bnone:\s*['"]live-data['"]/.test(seed);
    if (!none && !fileExists('seed.ts')) fail('seed.ts is missing (every module ships test data)');
    if (none && fileExists('seed.ts')) fail('`seed.none` is set but seed.ts exists');
  }

  return errors;
}

/** Widget source must offer a next step when empty (an action link or an empty state). */
export function checkWidgetSource(id: string, file: string, src: string): string[] {
  return /emptyAction|EmptyState|<Link\b|\bempty=|<Status(Widget|Card)\b/.test(src)
    ? []
    : [`${id}: widget "${file}" shows no empty state / link to the module`];
}

/**
 * Settings of a module (`settings.ts`, or the `settings:` block of the manifest): a `category`, if
 * given, must be a known settings category (`core/settings/registry/types.ts`); without one the
 * module's section lands in "Module". `categories` are the valid route ids.
 */
/**
 * Comfort contract: a delete in a module screen (`components/`, `routes/`) must go through
 * `deleteWithUndo` / `undoableWithToast` / `undoable`, so it can be undone from the toast or Ctrl+Z.
 * Only direct repo removals are detected; helpers in `repo.ts`/`services.ts` are the caller's job.
 */
export function checkDeleteSource(id: string, file: string, src: string): string[] {
  const direct = /\b\w+Repo\.remove(Many)?\(/.test(src);
  if (!direct || /comfort-allow-delete/.test(src)) return []; // marker: automatic clean-up, not a user delete
  return /\b(deleteWithUndo|undoableWithToast|undoable)\b/.test(src)
    ? []
    : [`${id}: "${file}" deletes without undo (use deleteWithUndo from @/core/undo/withToast)`];
}

/**
 * Comfort contract: a list screen (`routes/`) whose hand-made rows (`<li>` / `Card as="li"`) open an
 * editor on click must be built from `ItemRow`, so swipe, the "⋯" menu, the keys and undo come for
 * free. A deliberately different row (progress cards, a conversation list) says why with a
 * `comfort-custom-row:` comment in the file.
 */
export function checkRowSource(id: string, file: string, src: string): string[] {
  const handMade = /<li\b|as=["']li["']/.test(src);
  const opensEditor = /onClick=\{\(\)\s*=>\s*set\w*(Target|For)\(/.test(src);
  if (!handMade || !opensEditor || /\bItemRow\b/.test(src) || /comfort-custom-row:/.test(src))
    return [];
  return [
    `${id}: "${file}" builds its own list rows (use ItemRow from @/ui, or explain with a "comfort-custom-row:" comment)`,
  ];
}

export function checkSettingsSource(
  id: string,
  source: string,
  categories: readonly string[],
): string[] {
  const match = /\bcategory:\s*['"]([^'"]*)['"]/.exec(source);
  if (!match || categories.includes(match[1]!)) return [];
  return [
    `${id}: settings.category "${match[1]}" is not a settings category (${categories.join(', ')})`,
  ];
}

/**
 * Optional placement of a module setting (`group` on a field = block of the module's settings page,
 * `level` = Basis or Erweitert): unknown values would silently fall back, so they fail here.
 */
export function checkSettingsFieldMeta(
  id: string,
  source: string,
  groups: readonly string[],
  levels: readonly string[],
): string[] {
  const errors: string[] = [];
  for (const value of fieldMetaValues(source, 'group'))
    if (!groups.includes(value))
      errors.push(`${id}: settings field group "${value}" is not one of ${groups.join(', ')}`);
  for (const value of fieldMetaValues(source, 'level'))
    if (!levels.includes(value))
      errors.push(`${id}: settings field level "${value}" is not one of ${levels.join(', ')}`);
  return errors;
}

/**
 * String values of `prop` only where it sits in a settings field object (a sibling of the field's
 * `key:`), so a setting that is itself named `group` or `level` (in the schema or the defaults) is
 * not misread as field placement.
 */
function fieldMetaValues(source: string, prop: string): string[] {
  const values: string[] = [];
  for (const m of source.matchAll(new RegExp(`\\b${prop}:\\s*['"]([^'"]*)['"]`, 'g'))) {
    let depth = 0;
    let start = -1;
    for (let i = m.index - 1; i >= 0; i--) {
      const c = source[i];
      if (c === '}' || c === ']') depth++;
      else if (c === '{' || c === '[') {
        if (depth === 0) {
          if (c === '{') start = i;
          break;
        }
        depth--;
      }
    }
    if (start < 0) continue;
    depth = 0;
    let own = '';
    for (let i = start + 1; i < source.length; i++) {
      const c = source[i];
      if (c === '{' || c === '[') depth++;
      else if (c === '}' || c === ']') {
        if (depth === 0) break;
        depth--;
      } else if (depth === 0) own += c;
    }
    if (/\bkey:\s*['"]/.test(own)) values.push(m[1]!);
  }
  return values;
}

/**
 * `automation.ts` (rules): text-level checks that plain node can run (the file imports repos). The
 * listed `actions` must be keys of `aiSchema.actions` in `ai.ts` and never a delete; the full check
 * (`validateAutomation`) runs in `core/automation/modules.test.ts`.
 */
export function checkAutomationSource(id: string, source: string, aiSource?: string): string[] {
  const errors: string[] = [];
  const list = /\bactions:\s*\[([^\]]*)\]/.exec(source)?.[1];
  const ids = [...(list ?? '').matchAll(/['"]([\w.-]+)['"]/g)].map((m) => m[1]!);
  if (ids.length > 0 && !aiSource) {
    errors.push(`${id}: automation.actions needs an ai.ts with aiSchema.actions`);
    return errors;
  }
  for (const action of ids) {
    const block = new RegExp(`^\\s+${action}:\\s*\\{([\\s\\S]*?)\\n\\s{4}\\},`, 'm').exec(
      aiSource ?? '',
    );
    if (!new RegExp(`^\\s+${action}:\\s*\\{`, 'm').test(aiSource ?? ''))
      errors.push(`${id}: automation.actions "${action}" is not in ai.ts`);
    else if (block && /kind:\s*'delete'/.test(block[1]!))
      errors.push(`${id}: automation.actions "${action}" deletes, which rules never do`);
  }
  if (!/export\s+(const\s+automation|default)/.test(source))
    errors.push(`${id}: automation.ts must export \`automation\` and a default`);
  return errors;
}
