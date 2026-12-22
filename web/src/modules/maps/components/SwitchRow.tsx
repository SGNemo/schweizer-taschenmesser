import { tMaps } from '@/strings.maps';
import { tOnboarding } from '@/strings.onboarding';
import { useStartDataItems } from '@/core/importer/StartDataMenu';
import { RowMenu, Tabs, type RowMenuItem } from '@/ui';
import type { PlaceSort } from '../placesView';
import { addItems, type ListTab } from '../pageShared';
import styles from '../routes/maps.module.css';

const LISTS = ['places', 'routes'] as const;

/** "Orte · Routen" inside the list, with the sort of the places in its "⋯"; on the phone the page's entries too. */
export function SwitchRow({
  list,
  onList,
  canSort,
  sort,
  onSort,
  sortOpen,
  onSortOpen,
  withPageMenu,
  onAddPlace,
  onAddRoute,
}: {
  list: ListTab;
  onList: (next: ListTab) => void;
  /** More than one place: the sort is offered. */
  canSort: boolean;
  sort: PlaceSort;
  onSort: (next: PlaceSort) => void;
  sortOpen: boolean;
  onSortOpen: (open: boolean) => void;
  /** Phone: the page's own entries (add, import); the sheet then has the page's one "⋯". */
  withPageMenu: boolean;
  onAddPlace: () => void;
  onAddRoute: () => void;
}) {
  const startItems = useStartDataItems('maps');
  const sortItems: RowMenuItem[] =
    list === 'places' && canSort
      ? (['recent', 'name'] as const).map((k) => ({
          id: `sort-${k}`,
          group: tMaps.placesBar.sortLabel,
          label: tMaps.placesBar[k],
          checked: sort === k,
          onSelect: () => onSort(k),
        }))
      : [];
  const items = withPageMenu
    ? [...addItems(list, onAddPlace, onAddRoute), ...startItems, ...sortItems]
    : sortItems;
  return (
    <div className={styles.switchRow}>
      <Tabs
        label={tMaps.tabs.label}
        value={list}
        options={LISTS.map((v) => ({ value: v, label: tMaps.tabs[v] }))}
        onChange={onList}
      />
      {items.length > 0 ? (
        <RowMenu
          label={withPageMenu ? tOnboarding.pageMenu : tMaps.placesBar.sortLabel}
          open={sortOpen}
          onOpenChange={onSortOpen}
          items={items}
        />
      ) : null}
    </div>
  );
}
