import type { Stored } from '@/core/db/types';
import { deleteWithUndo } from '@/core/undo/withToast';
import { t } from '@/strings';
import { tMaps } from '@/strings.maps';
import { Button, EmptyState, Icon, ItemList, ItemRow, type RowMenuItem } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import { MODE_ICON } from '../icons';
import { distanceMeters, roughSeconds, routeLink } from '../logic';
import { apps, formatTime, openUrl, type Measured } from '../pageShared';
import { routeRepo } from '../repo';
import { isDrivingMode } from '../routing';
import type { Route } from '../schema';
import styles from '../routes/maps.module.css';
import { distanceText } from './TransitCard';

const removeRoute = (r: Stored<Route>) => void deleteWithUndo(() => routeRepo.remove(r.id));

/** The saved routes, each with its figures: measured this visit, else rough (straight line, average speed). */
export function RoutesList({
  routes,
  measured,
  onAdd,
  onEdit,
  onCalculate,
  onConnections,
}: {
  routes: Stored<Route>[] | undefined;
  measured: Measured;
  onAdd: () => void;
  onEdit: (r: Stored<Route>) => void;
  onCalculate: (r: Stored<Route>) => void;
  onConnections: (r: Stored<Route>) => void;
}) {
  const routeMenu = (r: Stored<Route>): RowMenuItem[] => [
    ...(isDrivingMode(r.mode)
      ? [{ id: 'calculate', label: tMaps.plan.show, onSelect: () => onCalculate(r) }]
      : [
          {
            id: 'connections',
            label: tMaps.transit.show,
            onSelect: () => onConnections(r),
          },
        ]),
    ...apps().flatMap((a) => {
      const url = routeLink(a, r.mode, r.from, r.to, r.via);
      return url
        ? [
            {
              id: `open-${a}`,
              group: tMaps.route.openIn,
              label: tMaps.apps[a],
              onSelect: () => openUrl(url),
            },
          ]
        : [];
    }),
    { id: 'edit', label: t.actions.edit, onSelect: () => onEdit(r) },
    {
      id: 'delete',
      label: t.actions.delete,
      danger: true,
      onSelect: () => removeRoute(r),
    },
  ];

  if (routes && routes.length === 0)
    return (
      <EmptyState title={tMaps.empty.routes} motif={<SignatureMark id="pin" size={64} />}>
        <Button onClick={onAdd}>{tMaps.add.route}</Button>
      </EmptyState>
    );
  return (
    <ItemList>
      {(routes ?? []).map((r) => {
        const straight = distanceMeters(r.from, r.to);
        const found = measured[`${r.id}@${r.updatedAt}`];
        const seconds = found ? found.seconds : roughSeconds(r.mode, straight);
        const d = distanceText(found?.distance ?? straight);
        const rough = !found?.distance;
        const time = seconds === undefined ? undefined : formatTime(seconds);
        return (
          <ItemRow
            key={r.id}
            className={styles.routeRow}
            title={r.name}
            meta={`${r.from.label} → ${r.to.label}`}
            lead={
              <span className={styles.plate} aria-hidden="true">
                <Icon name={MODE_ICON[r.mode]} size={20} />
              </span>
            }
            end={
              <span
                className={styles.rowFigures}
                data-testid="route-row-figures"
                role="img"
                aria-label={[
                  tMaps.modes[r.mode],
                  rough ? tMaps.route.distance(`${d.value} ${d.unit}`) : `${d.value} ${d.unit}`,
                  time && (found ? time : `${tMaps.route.about} ${time}`),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              >
                <span className={styles.rowFigure} aria-hidden="true">
                  {rough ? <span className={styles.figureUnit}>{tMaps.route.about} </span> : null}
                  {d.value}
                  <span className={styles.figureUnit}> {d.unit}</span>
                </span>
                {time ? (
                  <span className={styles.rowTime} aria-hidden="true">
                    {found ? time : `${tMaps.route.about} ${time}`}
                  </span>
                ) : null}
              </span>
            }
            onOpen={() => onEdit(r)}
            onSwipeLeft={() => removeRoute(r)}
            swipeLeftLabel={t.actions.delete}
            menu={routeMenu(r)}
            menuLabel={t.maps.meta.name}
          />
        );
      })}
    </ItemList>
  );
}
