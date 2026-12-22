import { isCategoryId, SETTINGS_CATEGORY_IDS, type SettingsCategoryId } from './types';

/**
 * Language-neutral URL slug of each category (`/settings/<slug>`). The category ids stay the
 * internal keys (texts, stored fold state); only the address is English. Never rename a slug:
 * bookmarks and links depend on it. The old German addresses (`/settings/<id>`) redirect.
 */
export const CATEGORY_SLUGS: Readonly<Record<SettingsCategoryId, string>> = {
  einrichtung: 'setup',
  allgemein: 'general',
  darstellung: 'appearance',
  barrierefreiheit: 'accessibility',
  module: 'modules',
  werkzeuge: 'tools',
  benachrichtigungen: 'notifications',
  sicherheit: 'security',
  sync: 'sync',
  ki: 'ai',
  verbindungen: 'connections',
  schnellerfassung: 'quick-capture',
  updates: 'updates',
  entwickler: 'developer',
  ueber: 'about',
};

const BY_SLUG: ReadonlyMap<string, SettingsCategoryId> = new Map(
  SETTINGS_CATEGORY_IDS.map((id) => [CATEGORY_SLUGS[id], id]),
);

/** The category of a current `/settings/<slug>` address, or undefined. */
export function categoryOfSlug(slug: string | undefined): SettingsCategoryId | undefined {
  return slug === undefined ? undefined : BY_SLUG.get(slug);
}

/**
 * The category of an old German address (`/settings/benachrichtigungen`) whose slug changed, or
 * undefined (also for `sync`/`updates`, which kept their address).
 */
export function legacySlugCategory(slug: string | undefined): SettingsCategoryId | undefined {
  return isCategoryId(slug) && CATEGORY_SLUGS[slug] !== slug ? slug : undefined;
}

/** A category from either its slug or its old German address (deep links accept both). */
export function categoryOfAnySlug(slug: string | undefined): SettingsCategoryId | undefined {
  return categoryOfSlug(slug) ?? (isCategoryId(slug) ? slug : undefined);
}

/** Path segment of a module's own settings page: `/settings/modules/<id>` (old: `/settings/module/<id>`). */
export const MODULE_PAGE_SEGMENT = 'modules';

/** Section ids of module settings are `module-<moduleId>`. */
export const MODULE_SECTION_PREFIX = 'module-';

/** Module id of a module section id (only for the "Module" category), else undefined. */
export function moduleIdOfSection(
  category: SettingsCategoryId,
  sectionId: string | undefined,
): string | undefined {
  return category === 'module' && sectionId?.startsWith(MODULE_SECTION_PREFIX)
    ? sectionId.slice(MODULE_SECTION_PREFIX.length)
    : undefined;
}

/** Sections that were merged into another one, so links to the old anchor still arrive (`section[--field]`). */
const MERGED_SECTIONS: Readonly<Record<string, string>> = { 'about-updates': 'updates' };
export const currentAnchor = (anchor: string): string => {
  const [id = '', ...field] = anchor.split('--');
  return [MERGED_SECTIONS[id] ?? id, ...field].join('--');
};

/** `/settings/<slug>#<section>[--<field>]` – the one way to link into the settings. */
export function settingsPath(
  category: SettingsCategoryId,
  sectionId?: string,
  fieldKey?: string,
): string {
  // A module's settings are a page of their own: `/settings/modules/<id>#module-<id>[--<field>]` (the hash highlights the head or the row).
  const moduleId = moduleIdOfSection(category, sectionId);
  if (moduleId) {
    return `/settings/${MODULE_PAGE_SEGMENT}/${moduleId}#${sectionId}${fieldKey ? `--${fieldKey}` : ''}`;
  }
  const hash = sectionId ? `#${sectionId}${fieldKey ? `--${fieldKey}` : ''}` : '';
  return `/settings/${CATEGORY_SLUGS[category]}${hash}`;
}

/** Anchors of the old single-page settings (`/settings#sync`) and where they live now. */
export const LEGACY_HASHES: Readonly<Record<string, SettingsCategoryId>> = {
  setup: 'einrichtung',
  appearance: 'darstellung',
  favourites: 'darstellung',
  reading: 'barrierefreiheit',
  focus: 'barrierefreiheit',
  notifications: 'benachrichtigungen',
  ai: 'ki',
  sync: 'sync',
  backup: 'sync',
  connectors: 'verbindungen',
  localapi: 'verbindungen',
  quickcapture: 'schnellerfassung',
  updates: 'updates',
  about: 'ueber',
  developer: 'entwickler',
  startdata: 'module',
  modules: 'module',
};

/** Target of an old `/settings#<hash>` link, or undefined. */
export function legacyTarget(hash: string): string | undefined {
  const id = hash.replace(/^#/, '');
  const category = LEGACY_HASHES[id];
  if (!category) return undefined;
  // The old start-data block now lives inside the module overview.
  return settingsPath(category, id === 'startdata' ? 'modules' : id);
}
