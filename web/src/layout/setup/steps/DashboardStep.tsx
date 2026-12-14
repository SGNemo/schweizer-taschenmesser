import { useEffect, useMemo, useState } from 'react';
import { useModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import type { SetupStepProps } from '@/core/setup/types';
import {
  mergeOrder,
  orderWidgets,
  saveLayout,
  toggleHidden,
  useHomeLayout,
  widgetKey,
  withoutFolded,
  type HomeLayout,
} from '@/home/layout';
import { widgetsOf } from '@/home/AutoWidget';
import { t } from '@/strings';
import { Switch } from '@/ui';
import { SortableList } from '@/ui/SortableList';
import styles from './DashboardStep.module.css';

const s = t.setup.steps.dashboard;

interface Row {
  key: string;
  title: string;
}

/** Widget visibility and order of the active modules as a local draft; written on "Weiter". */
export default function DashboardStep({ registerCommit }: SetupStepProps) {
  const states = useModuleStates();
  const saved = useHomeLayout();
  const [draft, setDraft] = useState<HomeLayout | undefined>();
  const layout = draft ?? saved;

  const rows = useMemo<Row[]>(
    () =>
      withoutFolded(
        availableManifests()
          .filter((m) => states?.[m.id])
          .flatMap((m) =>
            widgetsOf(m).map((w) => ({
              key: widgetKey(m.id, w.id),
              title: `${m.name}: ${w.title}`,
            })),
          ),
      ),
    [states],
  );

  useEffect(() => {
    registerCommit(draft ? () => saveLayout(draft) : null);
    return () => registerCommit(null);
  }, [registerCommit, draft]);

  if (!layout || !states) return null;
  if (rows.length === 0) return <p>{s.empty}</p>;
  const ordered = orderWidgets(rows, layout);

  // The shared sortable list (German announcements, touch long press, keyboard), like the overview.
  return (
    <div className={styles.list}>
      <SortableList
        items={ordered}
        getId={(row) => row.key}
        getLabel={(row) => row.title}
        onReorder={(keys) => setDraft({ ...layout, order: mergeOrder(keys, layout) })}
        renderItem={(row, _i, handle) => (
          <div className={styles.row}>
            {handle}
            <Switch
              tone="neutral"
              label={s.hide(row.title)}
              checked={!layout.hidden.includes(row.key)}
              onChange={() => setDraft({ ...layout, hidden: toggleHidden(layout, row.key) })}
            />
          </div>
        )}
      />
    </div>
  );
}
