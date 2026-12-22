import { describe, expect, it } from 'vitest';
import { SETTINGS_CATEGORIES } from './categories';
import { CATEGORY_GROUPS, groupOf, groupSections } from './groups';
import { currentAnchor, legacyTarget, moduleIdOfSection, settingsPath } from './paths';
import { sectionsOf, validateSections, visibleCategoryIds, visibleSections } from './registry';
import { searchSettings } from './search';
import { SETTINGS_CATEGORY_IDS, type SettingsContext, type SettingsSectionDef } from './types';

const ctx = (over: Partial<SettingsContext> = {}): SettingsContext => ({
  platform: 'web',
  isDev: false,
  isModuleEnabled: () => true,
  showPreview: false,
  ...over,
});
const sec = (over: Partial<SettingsSectionDef> & { id: string }): SettingsSectionDef => ({
  category: 'allgemein',
  order: 10,
  title: over.id,
  maturity: 'stable',
  render: () => null,
  ...over,
});

describe('settings registry', () => {
  it('has a definition with text for every category', () => {
    expect(SETTINGS_CATEGORIES.map((c) => c.id)).toEqual([...SETTINGS_CATEGORY_IDS]);
    for (const c of SETTINGS_CATEGORIES) {
      expect(c.title).not.toBe('');
      expect(c.description).not.toBe('');
    }
  });

  it('sorts by category order, then order, then title', () => {
    const all = [
      sec({ id: 'b', category: 'ki', order: 10 }),
      sec({ id: 'z', category: 'allgemein', order: 20, title: 'Zeta' }),
      sec({ id: 'a', category: 'allgemein', order: 20, title: 'Alpha' }),
      sec({ id: 'first', category: 'allgemein', order: 1 }),
    ];
    expect(visibleSections(all, ctx()).map((s) => s.id)).toEqual(['first', 'a', 'z', 'b']);
  });

  it('keeps the groups of a category together, in the order of its tabs', () => {
    const all = [
      sec({ id: 'net', category: 'verbindungen', group: 'network', order: 10 }),
      sec({ id: 'late', category: 'verbindungen', group: 'services', order: 90 }),
      sec({ id: 'ungrouped', category: 'verbindungen', order: 99 }),
    ];
    expect(visibleSections(all, ctx()).map((s) => s.id)).toEqual(['ungrouped', 'late', 'net']);
  });

  it('hides sections by visibleWhen (dev build, platform, module state)', () => {
    const all = [
      sec({ id: 'dev', category: 'entwickler', visibleWhen: (c) => c.isDev }),
      sec({ id: 'desk', visibleWhen: (c) => c.platform === 'desktop' }),
      sec({ id: 'mod', visibleWhen: (c) => c.isModuleEnabled('todos') }),
    ];
    expect(visibleSections(all, ctx()).map((s) => s.id)).toEqual(['mod']);
    expect(visibleSections(all, ctx({ isDev: true })).map((s) => s.id)).toContain('dev');
    expect(visibleSections(all, ctx({ platform: 'desktop' })).map((s) => s.id)).toContain('desk');
    expect(
      visibleSections(all, ctx({ isModuleEnabled: () => false })).map((s) => s.id),
    ).not.toContain('mod');
  });

  it('hides preview sections until "In Arbeit anzeigen", unless what they control is in use', () => {
    const all = [
      sec({ id: 'done' }),
      sec({ id: 'wip', maturity: 'preview' }),
      sec({ id: 'wipOn', maturity: 'preview', previewInUse: (c) => c.isModuleEnabled('x') }),
      sec({ id: 'wipDev', maturity: 'preview', visibleWhen: (c) => c.isDev }),
    ];
    const ids = (c: SettingsContext) => visibleSections(all, c).map((s) => s.id);
    expect(ids(ctx({ isModuleEnabled: () => false }))).toEqual(['done']);
    expect(ids(ctx())).toEqual(['done', 'wipOn']);
    expect(ids(ctx({ showPreview: true }))).toEqual(['done', 'wip', 'wipOn']);
    // visibleWhen still applies with the switch on.
    expect(ids(ctx({ showPreview: true, isDev: true }))).toEqual([
      'done',
      'wip',
      'wipDev',
      'wipOn',
    ]);
  });

  it('a preview section in use (inUse map) stays listed with the switch off', () => {
    const all = [
      sec({ id: 'wip', maturity: 'preview' }),
      sec({ id: 'other', maturity: 'preview' }),
    ];
    expect(visibleSections(all, ctx()).map((s) => s.id)).toEqual([]);
    expect(
      visibleSections(all, ctx({ inUse: { wip: true, other: false } })).map((s) => s.id),
    ).toEqual(['wip']);
  });

  it('rejects a section without a maturity', () => {
    const bad = { ...sec({ id: 'a' }), maturity: undefined as unknown as 'stable' };
    expect(validateSections([bad]).join()).toContain("maturity 'stable' or 'preview'");
    expect(validateSections([sec({ id: 'a', maturity: 'preview' })])).toEqual([]);
  });

  it('only lists categories that have a visible section', () => {
    const visible = visibleSections([sec({ id: 'a', category: 'ki' })], ctx());
    expect(visibleCategoryIds(visible)).toEqual(['ki']);
    expect(sectionsOf(visible, 'ki')).toHaveLength(1);
    expect(sectionsOf(visible, 'sync')).toHaveLength(0);
  });

  it('rejects a missing category, duplicate ids and a missing title', () => {
    expect(validateSections([sec({ id: 'a' })])).toEqual([]);
    expect(validateSections([sec({ id: 'a' }), sec({ id: 'a' })])).toHaveLength(1);
    expect(validateSections([sec({ id: 'a', category: undefined as never })]).join()).toContain(
      'no valid category',
    );
    expect(validateSections([sec({ id: 'a', category: 'nope' as never })])).toHaveLength(1);
    expect(validateSections([sec({ id: 'a', title: '' })])).toHaveLength(1);
  });
});

describe('settings search', () => {
  const sections = [
    sec({
      id: 'quickcapture',
      category: 'schnellerfassung',
      title: 'Schnellerfassung',
      keywords: ['Hotkey'],
      fields: [{ key: 'hotkey', label: 'Tastenkürzel', description: 'Öffnet das Eingabefenster' }],
    }),
    sec({ id: 'ai', category: 'ki', title: 'KI-Assistent', description: 'Anbieter und Limits' }),
  ];

  it('finds by title, keyword, field label and description, ignoring case and diacritics', () => {
    const find = (q: string) => searchSettings(sections, SETTINGS_CATEGORIES, q);
    expect(find('hotkey')[0]?.sectionId).toBe('quickcapture');
    expect(find('TASTENKURZEL')[0]?.fieldKey).toBe('hotkey');
    expect(find('eingabefenster').some((r) => r.fieldKey === 'hotkey')).toBe(true);
    expect(find('anbieter')[0]?.sectionId).toBe('ai');
    expect(find('anbieter limits')).toHaveLength(1);
    expect(find('')).toEqual([]);
    expect(find('gibtesnicht')).toEqual([]);
  });

  it('shows the category path and also matches the category name', () => {
    const r = searchSettings(sections, SETTINGS_CATEGORIES, 'tastenkürzel')[0]!;
    expect(r.path).toBe('Schnellerfassung › Schnellerfassung');
    expect(searchSettings(sections, SETTINGS_CATEGORIES, 'ki assistent').length).toBeGreaterThan(0);
  });
});

describe('settings paths', () => {
  it('builds deep links', () => {
    expect(settingsPath('sync')).toBe('/settings/sync');
    expect(settingsPath('sync', 'sync')).toBe('/settings/sync#sync');
    expect(settingsPath('ki', 'ai', 'model')).toBe('/settings/ai#ai--model');
  });

  it('maps the anchors of the old single page', () => {
    expect(legacyTarget('#sync')).toBe('/settings/sync#sync');
    expect(legacyTarget('#developer')).toBe('/settings/developer#developer');
    expect(legacyTarget('#startdata')).toBe('/settings/modules#modules');
    expect(legacyTarget('#unknown')).toBeUndefined();
    expect(legacyTarget('')).toBeUndefined();
  });
});

describe('module pages and groups', () => {
  it('links a module section to the module page, other sections to their category', () => {
    expect(settingsPath('module', 'module-todos')).toBe('/settings/modules/todos#module-todos');
    expect(settingsPath('module', 'module-todos', 'showDone')).toBe(
      '/settings/modules/todos#module-todos--showDone',
    );
    expect(settingsPath('sicherheit', 'module-accounts')).toBe(
      '/settings/security#module-accounts',
    );
    expect(moduleIdOfSection('module', 'modules')).toBeUndefined();
    expect(moduleIdOfSection('module', 'module-notes')).toBe('notes');
  });

  it('sends the anchor of a merged section to the one it lives in now', () => {
    expect(currentAnchor('about-updates--hint')).toBe('updates--hint');
    expect(currentAnchor('about--version')).toBe('about--version');
  });

  it('places core sections in the declared groups of their category only', () => {
    expect(groupOf(sec({ id: 'shortcuts', category: 'allgemein' }))).toBe('input');
    // A group of another category does not apply.
    expect(groupOf(sec({ id: 'shortcuts', category: 'ki' }))).toBeUndefined();
    expect(groupOf(sec({ id: 'x', category: 'ki', group: 'usage' }))).toBe('usage');
    expect(groupOf(sec({ id: 'x', category: 'ki', group: 'nope' }))).toBeUndefined();
    for (const groups of Object.values(CATEGORY_GROUPS)) {
      expect(new Set(groups).size).toBe(groups!.length);
    }
  });

  it('splits a category into ungrouped sections first, then groups in declared order', () => {
    const all = [
      sec({ id: 'shortcuts' }),
      sec({ id: 'general' }),
      sec({ id: 'free' }),
      sec({ id: 'profiles' }),
    ];
    expect(
      groupSections('allgemein', all).map((g) => [g.group, g.sections.map((s) => s.id)]),
    ).toEqual([
      [undefined, ['free']],
      ['profile', ['general']],
      ['manage', ['profiles']],
      ['input', ['shortcuts']],
    ]);
  });
});
