import { Link } from 'react-router';
import { useNow } from '@/core/focus/useNow';
import { useCalendarItems } from '@/core/modules/contributions';
import { openReminderCenter } from '@/core/notifications/centerStore';
import { useFocusSettings } from '@/core/settings/focus';
import { pad2, today } from '@/core/time/now';
import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import { Button, KpiWidget, WidgetBody } from '@/ui';
import { kindLabel } from '../components/ItemRow';
import { useTitleLabel } from '../components/ItemTitle';
import { minutesUntil, nextToday, untilLabel } from '../until';
import styles from './widgets.module.css';
import { tCalendar } from '@/strings.calendar';

/** "Als Nächstes": the time until the next appointment today as one big phrase (KPI type). */
export default function NextWidget() {
  const [settings] = useFocusSettings();
  const day = today();
  const items = useCalendarItems({ from: day, to: day });
  const tick = useNow(30_000, settings.timeToNext);
  // The context line is a string: an entry's amount becomes "Ausgeblendet" with "Werte ausblenden".
  const label = useTitleLabel();
  const d = new Date(tick);
  const hhmm = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

  if (!settings.timeToNext)
    return (
      <WidgetBody loading={false} isEmpty={false}>
        <p>{tCalendar.untilNext.off}</p>
        <Link to="/settings/appearance#focus">{tFocus.next.offAction}</Link>
      </WidgetBody>
    );

  const next = items ? nextToday(items, hhmm) : undefined;
  return (
    <>
      <KpiWidget
        loading={!items}
        label={t.widgets.next}
        value={next ? untilLabel(minutesUntil(day, hhmm, next.time!)) : undefined}
        context={next ? `${next.time} ${label(next.title)} · ${kindLabel(next.kind)}` : undefined}
        empty={tCalendar.untilNext.empty}
        emptyAction={{ label: t.homeEmpty.calendar, to: '/calendar?new=1' }}
      />
      <div className={styles.reminderButtons}>
        <Button size="sm" onClick={() => openReminderCenter('next')}>
          {t.reminder.center.next}
        </Button>
        <Button size="sm" onClick={() => openReminderCenter('random')}>
          {t.reminder.center.random}
        </Button>
      </div>
    </>
  );
}
