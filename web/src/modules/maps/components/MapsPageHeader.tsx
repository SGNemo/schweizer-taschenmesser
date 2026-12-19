import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import { tMaps } from '@/strings.maps';
import { Icon, PageAction, PageHeader } from '@/ui';
import type { ListTab } from '../pageShared';

/** The page's head: the primary follows the list (U14), the other way to add and the import in its "⋯". */
export function MapsPageHeader({
  list,
  primary,
  onAddPlace,
  onAddRoute,
}: {
  list: ListTab;
  /** False while a picked point waits to be saved: its card has the one primary then. */
  primary: boolean;
  onAddPlace: () => void;
  onAddRoute: () => void;
}) {
  return (
    <PageHeader title={t.maps.meta.name}>
      {/* The primary follows the list (U14): places are added on the map, routes in their form. */}
      {/* One primary on the page: while a picked point waits to be saved, its card has it. */}
      {list === 'places' ? (
        <PageAction
          short={t.nav.plusThings.place}
          variant={primary ? 'primary' : 'secondary'}
          onClick={onAddPlace}
        >
          <Icon name="plus" size={18} />
          {tMaps.add.place}
        </PageAction>
      ) : (
        <PageAction
          short={t.nav.plusThings.route}
          variant={primary ? 'primary' : 'secondary'}
          onClick={onAddRoute}
        >
          <Icon name="route" size={18} />
          {tMaps.add.route}
        </PageAction>
      )}
      {/* QA 7 (HD3): the other way to add, and the import, in the head's ⋯ beside the gear. */}
      <StartDataMenu
        moduleId="maps"
        items={
          list === 'places'
            ? [
                {
                  id: 'route',
                  label: tMaps.add.route,
                  onSelect: onAddRoute,
                },
              ]
            : [{ id: 'place', label: tMaps.add.place, onSelect: onAddPlace }]
        }
      />
    </PageHeader>
  );
}
