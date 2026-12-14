import type { PlatformKind } from '@/core/platform/types';
import { validateAiActions } from './aiActions';
import {
  ALL_WIDGET_SIZES,
  AREAS,
  MODULE_HUES,
  HEAD_VARIANTS,
  SIGNATURES,
  TYPE_ACCENTS,
  CARD_SHAPES,
  PAGE_LAYOUTS,
  WIDGET_VARIANTS,
  settingsExtras,
  type ModuleAiSchema,
  type ModuleManifest,
  type SettingField,
} from './types';

// Manifests are eager (small); heavy parts (routes, widgets) are lazy inside each manifest.
const found = import.meta.glob<{ default: ModuleManifest }>('../../modules/*/manifest.ts', {
  eager: true,
});

/** Every discovered manifest, sorted by id. Used to derive the database schema. */
export const allManifests: readonly ModuleManifest[] = Object.values(found)
  .map((m) => m.default)
  .sort((a, b) => a.id.localeCompare(b.id));

const PLATFORM_KINDS: readonly string[] = ['web', 'desktop', 'android'];
export const MATURITIES: readonly string[] = ['stable', 'preview'];

const byOrder = (a: ModuleManifest, b: ModuleManifest) =>
  (a.order ?? 100) - (b.order ?? 100) || a.id.localeCompare(b.id);

const includeDevOnly = import.meta.env.DEV || import.meta.env.VITE_INCLUDE_EXAMPLE === 'true';

/** Build-time part of the filter: retired modules never, dev-only ones only when the build includes them. */
export const passesBuild = (m: ModuleManifest, devOnlyIncluded = includeDevOnly): boolean =>
  !m.retired && (!m.devOnly || devOnlyIncluded);

/**
 * Manifests shown in the library and used by every runtime path (dev-only modules are hidden in
 * normal production builds, retired modules always). `allManifests` still has the retired ones:
 * their collections stay in the database schema, sync and backup. Maturity is not applied here:
 * `./available` `isVisible` does that for catalogues only, so routes and data of an enabled
 * preview module keep working.
 */
export const visibleManifests: readonly ModuleManifest[] = allManifests
  .filter((m) => passesBuild(m))
  .sort(byOrder);

export const isAvailableOn = (m: ModuleManifest, kind: PlatformKind): boolean =>
  !m.platforms || m.platforms.includes(kind);

let cached: { kind: PlatformKind; list: readonly ModuleManifest[] } | undefined;

/**
 * `visibleManifests` restricted to a platform (`manifest.platforms`). Runtime code uses the
 * no-argument variant in `./available` (it asks `getPlatform()`; kept apart because importing the
 * platform layer here would create an import cycle through the database).
 */
export function availableManifestsFor(kind: PlatformKind): readonly ModuleManifest[] {
  if (cached?.kind !== kind)
    cached = { kind, list: visibleManifests.filter((m) => isAvailableOn(m, kind)) };
  return cached.list;
}

/** One manifest by id (also dev-only ones). */
export function getManifest(id: string): ModuleManifest | undefined {
  return allManifests.find((m) => m.id === id);
}

/** What a retired module must not have any more (see `ModuleManifest.retired`). */
function validateRetired(m: ModuleManifest): string[] {
  const errors: string[] = [];
  if (m.routes.length > 0) errors.push('retired: routes must be empty');
  if (m.widgets.length > 0) errors.push('retired: widgets must be empty');
  if (m.aiSchema) errors.push('retired: no aiSchema');
  if (m.area) errors.push('retired: no area');
  if (m.contributions) errors.push('retired: no contributions');
  if (m.seed.none !== 'retired') errors.push("retired: seed must be { none: 'retired' }");
  if (m.defaultEnabled) errors.push('retired: defaultEnabled must be false');
  return errors;
}

/** Checks a loaded `aiSchema` against its manifest (collections, title fields, personal data, actions). */
export function validateAiSchema(m: ModuleManifest, schema: ModuleAiSchema): string[] {
  const errors: string[] = [];
  for (const [name, c] of Object.entries(schema.collections)) {
    if (!(name in m.dataSchema.collections))
      errors.push(`aiSchema collection "${name}" has no dataSchema`);
    if (!(c.titleField in c.fields)) errors.push(`aiSchema "${name}".titleField is not a field`);
    if (m.dataSchema.collections[name]?.personal)
      errors.push(`aiSchema collection "${name}" is personal: never offered to an assistant`);
  }
  errors.push(...validateAiActions(schema));
  return errors;
}

/** Checks loaded settings rows against their manifest (`settings.extra.after` names a row). */
export function validateSettingFields(
  m: ModuleManifest,
  fields: readonly SettingField[],
): string[] {
  return settingsExtras(m.settings)
    .filter(({ after }) => !fields.some((f) => f.key === after))
    .map(({ after }) => `settings.extra.after "${after}" is not a settings field`);
}

/** Structural checks shared by the registry unit test and the generator docs. */
export function validateManifest(m: ModuleManifest): string[] {
  const errors: string[] = [];
  if (!/^[a-z][a-z0-9]*$/.test(m.id)) errors.push(`id "${m.id}" must be lowercase alphanumeric`);
  if (!Number.isInteger(m.version) || m.version < 1)
    errors.push('version must be a positive integer');
  for (const p of m.platforms ?? [])
    if (!PLATFORM_KINDS.includes(p)) errors.push(`platform "${p}" is unknown`);
  if (m.platforms?.length === 0) errors.push('platforms must not be empty (omit it for all)');
  if (!MATURITIES.includes(m.maturity as string))
    errors.push(`maturity "${String(m.maturity)}" must be 'stable' or 'preview'`);
  if (m.retired) errors.push(...validateRetired(m));
  else if (!m.area || !AREAS.includes(m.area))
    errors.push(`area "${String(m.area)}" is unknown (every module needs one)`);
  if (m.layout && !PAGE_LAYOUTS.includes(m.layout)) errors.push(`layout "${m.layout}" is unknown`);
  if (!m.identity) errors.push('identity is required ({ hue, widget, head, signature })');
  else {
    if (!MODULE_HUES.includes(m.identity.hue))
      errors.push(`identity.hue "${String(m.identity.hue)}" is not in the module palette`);
    const id = m.identity;
    if (id.hue2 !== undefined && !MODULE_HUES.includes(id.hue2))
      errors.push(`identity.hue2 "${String(id.hue2)}" is not in the module palette`);
    if (id.hue2 !== undefined && id.hue2 === id.hue)
      errors.push('identity.hue2 must differ from identity.hue');
    if (!WIDGET_VARIANTS.includes(id.widget))
      errors.push(
        `identity.widget "${String(id.widget)}" must be one of ${WIDGET_VARIANTS.join(', ')}`,
      );
    if (!HEAD_VARIANTS.includes(id.head))
      errors.push(`identity.head "${String(id.head)}" must be one of ${HEAD_VARIANTS.join(', ')}`);
    if (!SIGNATURES.includes(id.signature))
      errors.push(`identity.signature "${String(id.signature)}" is not a known signature`);
    if (id.type !== undefined && !TYPE_ACCENTS.includes(id.type))
      errors.push(`identity.type "${String(id.type)}" must be one of ${TYPE_ACCENTS.join(', ')}`);
    if (id.shape !== undefined && !CARD_SHAPES.includes(id.shape))
      errors.push(`identity.shape "${String(id.shape)}" must be one of ${CARD_SHAPES.join(', ')}`);
    for (const key of ['widgetType', 'feedback'])
      if (key in id) errors.push(`identity.${key} was dropped in identity v3.1 (remove it)`);
    for (const key of ['tabs', 'firstRead'] as const)
      if (id[key] !== undefined && typeof id[key] !== 'boolean')
        errors.push(`identity.${key} must be true or false`);
  }
  for (const r of m.routes) {
    if (r.layout && !PAGE_LAYOUTS.includes(r.layout))
      errors.push(`route "${r.path}" has unknown layout "${r.layout}"`);
    if (r.path !== `/${m.id}` && !r.path.startsWith(`/${m.id}/`)) {
      errors.push(`route "${r.path}" must start with "/${m.id}"`);
    }
  }
  if (m.widgets.length === 0 && !m.retired)
    errors.push('widgets: every module needs at least one home-screen widget');
  const widgetIds = new Set<string>();
  for (const w of m.widgets) {
    if (!/^[a-z][a-zA-Z0-9-]*$/.test(w.id)) errors.push(`widget id "${w.id}" is invalid`);
    if (widgetIds.has(w.id)) errors.push(`widget id "${w.id}" is used twice`);
    widgetIds.add(w.id);
    if (!w.title.trim()) errors.push(`widget "${w.id}" needs a title`);
    if (w.sizes.length === 0 || w.sizes.some((z) => !ALL_WIDGET_SIZES.includes(z)))
      errors.push(`widget "${w.id}" has invalid sizes`);
    if (!w.sizes.includes(w.defaultSize))
      errors.push(`widget "${w.id}": defaultSize must be one of sizes`);
    if (w.variant !== undefined && !WIDGET_VARIANTS.includes(w.variant))
      errors.push(`widget "${w.id}": variant must be one of ${WIDGET_VARIANTS.join(', ')}`);
    if (w.maturity !== undefined && w.maturity !== 'preview')
      errors.push(`widget "${w.id}": maturity can only tighten to 'preview'`);
  }
  for (const v of Object.keys(m.migrations).map(Number)) {
    if (v > m.version) errors.push(`migration ${v} is newer than manifest version ${m.version}`);
  }
  // Literal rows (tests, `[]`) are checked here; a module's loader in `core/settings/fields.test.ts`.
  if (Array.isArray(m.settings.fields)) errors.push(...validateSettingFields(m, m.settings.fields));
  // A literal schema (tests) is checked here; a module's loader in `core/ai/aiSchemaLoad.test.ts`.
  if (typeof m.aiSchema === 'object') errors.push(...validateAiSchema(m, m.aiSchema));
  const onboarding = m.contributions?.onboarding;
  if (m.retired) return errors;
  if (!onboarding) {
    errors.push(
      'contributions.onboarding is required (use noOnboarding when there is nothing to import)',
    );
  } else {
    const ids = new Set<string>();
    for (const imp of onboarding.importers) {
      if (ids.has(imp.id)) errors.push(`onboarding importer id "${imp.id}" is used twice`);
      ids.add(imp.id);
      if (imp.kind === 'template' && !imp.templates?.length)
        errors.push(`onboarding importer "${imp.id}" (template) needs templates`);
      if (imp.kind === 'form' && !imp.fields?.length)
        errors.push(`onboarding importer "${imp.id}" (form) needs fields`);
      if (imp.kind === 'file' && !imp.accept)
        errors.push(`onboarding importer "${imp.id}" (file) needs accept`);
      if (imp.kind === 'connector' && !imp.connectorId)
        errors.push(`onboarding importer "${imp.id}" (connector) needs connectorId`);
    }
    if (onboarding.importers.length > 0 && !onboarding.load)
      errors.push('onboarding.load is required when importers are declared');
  }
  return errors;
}
