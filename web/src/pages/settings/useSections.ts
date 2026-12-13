import { useRemoteHost } from '@/core/remote/host';
import { useAutomationSettings } from '@/core/automation/settings';
import { useEffect, useMemo } from 'react';
import { useAiOn } from '@/core/ai/switch';
import { useModuleStates, type ModuleStates } from '@/core/modules/activation';
import { useSharedLiveQuery } from '@/core/modules/sharedQuery';
import { availableManifests } from '@/core/modules/available';
import { getPlatform } from '@/core/platform';
import { validateSections, visibleSections } from '@/core/settings/registry/registry';
import type { SettingsContext, SettingsSectionDef } from '@/core/settings/registry/types';
import { useLocalApiConfig } from '@/core/localapi/config';
import { useNetLog } from '@/core/net/netlog';
import { loadPairs } from '@/core/share/pairs';
import { isDevBuild } from '@/core/update/buildInfo';
import { useVoicePrefs } from '@/core/voice/settings';
import { useUiStore } from '@/stores/ui';
import { createElement } from 'react';
import { settingFieldsOf } from '@/core/settings/fields';
import { useSettingFields } from '@/core/settings/loadFields';
import { blockOf } from '@/core/settings/moduleBlocks';
import { ModuleSection } from './sectionChunks';
import { CORE_SECTIONS } from './sections';
import { hasSection, moduleSettingsPath } from './modulePath';

const MODULE_ORDER = 100;

export { moduleSettingsPath };

/** Sections contributed by module manifests: one per module with settings or start data. */
export function moduleSections(
  manifests: ReturnType<typeof availableManifests>,
): SettingsSectionDef[] {
  return manifests.filter(hasSection).map((m) => ({
    id: `module-${m.id}`,
    category: m.settings.category ?? 'module',
    order: m.settings.order ?? MODULE_ORDER,
    title: m.name,
    description: m.description,
    keywords: m.settings.keywords,
    fields: settingFieldsOf(m).map((f) => ({
      key: f.key,
      label: f.label,
      description: f.help,
      block: blockOf(f),
    })),
    visibleWhen: (ctx: SettingsContext) => ctx.isModuleEnabled(m.id),
    // Inherits the module's maturity; an enabled preview module keeps its settings reachable.
    maturity: m.maturity,
    previewInUse: (ctx: SettingsContext) => ctx.isModuleEnabled(m.id),
    render: () => createElement(ModuleSection, { manifest: m }),
  }));
}

/** All registered sections (core + modules); throws on an invalid registration (tested). */
export function allSettingsSections(
  manifests: ReturnType<typeof availableManifests> = availableManifests(),
): SettingsSectionDef[] {
  const all = [...CORE_SECTIONS, ...moduleSections(manifests)];
  const errors = validateSections(all);
  if (errors.length > 0) throw new Error(`Invalid settings registry: ${errors.join('; ')}`);
  return all;
}

/**
 * The module states last read. The command palette remounts its body on every open, so a fresh
 * live query would be empty for a moment and the settings commands would be missing exactly when the
 * first key is typed.
 */
let lastStates: ModuleStates | undefined;

/** Sections visible right now (platform, dev build, enabled modules), in navigation order. */
/**
 * Which preview sections are in use right now (`SettingsContext.inUse`): they stay listed with
 * "In Arbeit anzeigen" off, so nothing the user switched on can vanish from the settings.
 */
export function useSectionsInUse(): Readonly<Record<string, boolean>> {
  const localApi = useLocalApiConfig();
  const readAid = useUiStore((s) => s.readAid);
  const voice = useVoicePrefs();
  const networkBlocked = useNetLog((s) => s.blocked);
  const pairs = useSharedLiveQuery('sharePairs', () => loadPairs());
  const [automation] = useAutomationSettings();
  // Remote control switched on at this PC (read by the top-bar chip's watch; desktop hub only).
  const remoteOn = useRemoteHost((s) => s.status?.enabled === true);
  return useMemo(
    () => ({
      localapi: localApi?.enabled === true,
      reading: readAid,
      voice: voice.enabled,
      network: networkBlocked,
      share: (pairs?.length ?? 0) > 0,
      automation: automation?.enabled === true,
      remote: remoteOn,
    }),
    [
      localApi?.enabled,
      readAid,
      voice.enabled,
      networkBlocked,
      pairs?.length,
      automation?.enabled,
      remoteOn,
    ],
  );
}

export function useSettingsSections(): SettingsSectionDef[] {
  const aiOn = useAiOn();
  const showPreview = useUiStore((s) => s.showPreview);
  const inUse = useSectionsInUse();
  // The shared module-state query (every settings part and the shell read it; one query for all).
  const read = useModuleStates();
  useEffect(() => {
    if (read) lastStates = read;
  }, [read]);
  const states = read ?? lastStates;
  // The rows are a lazy chunk (core/settings/fields.ts): the section search learns their labels once loaded.
  const fields = useSettingFields();
  return useMemo(() => {
    if (!states) return [];
    const ctx: SettingsContext = {
      platform: getPlatform().kind,
      isDev: isDevBuild(),
      isModuleEnabled: (id) => Boolean(states[id]),
      aiOn,
      showPreview,
      inUse,
    };
    return visibleSections(allSettingsSections(), ctx);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `fields`: the lazy rows arrived
  }, [states, aiOn, showPreview, inUse, fields]);
}
