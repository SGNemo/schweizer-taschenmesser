import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { t } from '@/strings';
import { tMaps } from '@/strings.maps';
import { Icon, PageAction, PageHeader } from '@/ui';
import { addItems, type ListTab } from '../pageShared';

/** The page's head: the primary follows the list (U14), the other way to add and the import in its "⋯". */
export function MapsPageHeader({
  list,
  primary,
  phone,
  onAddPlace,
  onAddRoute,
}: {
  list: ListTab;
  /** False while a picked point waits to be saved: its card has the one primary then. */
  primary: boolean;
  phone: boolean;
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
      {/* QA 7 (HD3): the other way to add, and the import, in the head's ⋯ beside the gear. On the phone the map's own
          controls stand at the right edge, so they are in the one ⋯ of the sheet (`SwitchRow`). */}
      {phone ? null : (
        <StartDataMenu moduleId="maps" items={addItems(list, onAddPlace, onAddRoute)} />
      )}
    </PageHeader>
  );
}
