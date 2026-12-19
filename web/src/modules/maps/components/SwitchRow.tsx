import { tMaps } from '@/strings.maps';
import { RowMenu, Tabs } from '@/ui';
import type { PlaceSort } from '../placesView';
import type { ListTab } from '../pageShared';
import styles from '../routes/maps.module.css';

const LISTS = ['places', 'routes'] as const;

/** "Orte · Routen" inside the list, with the sort of the places in its "⋯". */
export function SwitchRow({
  list,
  onList,
  canSort,
  sort,
  onSort,
  sortOpen,
  onSortOpen,
}: {
  list: ListTab;
  onList: (next: ListTab) => void;
  /** More than one place: the sort is offered. */
  canSort: boolean;
  sort: PlaceSort;
  onSort: (next: PlaceSort) => void;
  sortOpen: boolean;
  onSortOpen: (open: boolean) => void;
}) {
  return (
    <div className={styles.switchRow}>
      <Tabs
        label={tMaps.tabs.label}
        value={list}
        options={LISTS.map((v) => ({ value: v, label: tMaps.tabs[v] }))}
        onChange={onList}
      />
      {list === 'places' && canSort ? (
        <RowMenu
          label={tMaps.placesBar.sortLabel}
          open={sortOpen}
          onOpenChange={onSortOpen}
          items={(['recent', 'name'] as const).map((k) => ({
            id: `sort-${k}`,
            group: tMaps.placesBar.sortLabel,
            label: tMaps.placesBar[k],
            checked: sort === k,
            onSelect: () => onSort(k),
          }))}
        />
      ) : null}
    </div>
  );
}
