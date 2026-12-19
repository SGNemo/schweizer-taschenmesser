import { AREAS, type AreaId, type ModuleManifest } from '@/core/modules/types';
import { t } from '@/strings';

export interface LibraryGroup {
  id: string;
  area: AreaId | undefined;
  label: string;
  manifests: ModuleManifest[];
}

/**
 * The modules grouped by navigation area (same order and names as the sidebar); modules without an area come last.
 * The library and Einstellungen → Module.
 */
export function libraryGroups(catalog: readonly ModuleManifest[]): LibraryGroup[] {
  const groups: LibraryGroup[] = AREAS.map((id) => ({
    id,
    area: id,
    label: t.nav.areas[id],
    manifests: catalog.filter((m) => m.area === id),
  }));
  groups.push({
    id: 'other',
    area: undefined,
    label: t.library.other,
    manifests: catalog.filter((m) => !m.area),
  });
  return groups.filter((g) => g.manifests.length > 0);
}
