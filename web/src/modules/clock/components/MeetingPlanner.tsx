import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { dateTimeFormat, formatList } from '@/core/i18n/format';
import { useModuleStates } from '@/core/modules/activation';
import { parseDate } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Button, Checkbox, DateChips, DayField, Icon, PHONE_QUERY, useMediaQuery } from '@/ui';
import type { StoredPlace } from '../repo';
import {
  MAX_PLANNED,
  calendarLink,
  meetingDraft,
  planDay,
  type PlannerCell,
  type PlannerRow,
  type PlannerSlot,
  type WorkHours,
  workOf,
} from '../planner';
import styles from '../clock.module.css';

/** "9", "13:30" on a 24 h clock; "9 AM", "1:30 PM" on a 12 h one: a cell's time as short as the locale allows. */
function shortTime(time: string): string {
  const [h, m] = [Number(time.slice(0, 2)), Number(time.slice(3, 5))];
  const format = dateTimeFormat({ hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
  const cycle = format.resolvedOptions().hourCycle;
  if (cycle === 'h23' || cycle === 'h24')
    return m ? `${h}:${String(m).padStart(2, '0')}` : String(h);
  return dateTimeFormat({
    hour: 'numeric',
    ...(m ? { minute: '2-digit' } : {}),
    timeZone: 'UTC',
  }).format(Date.UTC(2026, 0, 1, h, m));
}

/** "15:00" / "3:00 PM". */
const fullTime = (time: string): string =>
  dateTimeFormat({ hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }).format(
    Date.UTC(2026, 0, 1, Number(time.slice(0, 2)), Number(time.slice(3, 5))),
  );

const dayLabel = (date: string): string =>
  dateTimeFormat({ weekday: 'short', day: 'numeric', month: 'short' }).format(parseDate(date));

function cellParts(cell: PlannerCell): string {
  const p = t.clock.plan;
  const day = cell.dayDiff > 0 ? p.nextDay : cell.dayDiff < 0 ? p.prevDay : undefined;
  return [day, cell.inWork ? p.inWork : p.outWork].filter(Boolean).join(', ');
}

/**
 * Besprechungsplaner (package 3): the hours of one day on the own clock, the wall time of every chosen place below,
 * and the hours that lie inside everyone's working hours. Desktop: a table (one row per place, the own time as the
 * head row); phone: only the fitting hours as a list. „Termin anlegen“ opens the calendar's new entry, filled.
 */
export function MeetingPlanner({
  places,
  here,
  ownWork,
}: {
  places: readonly StoredPlace[];
  here: string;
  ownWork: WorkHours;
}) {
  const phone = useMediaQuery(PHONE_QUERY);
  const navigate = useNavigate();
  const calendarOn = useModuleStates()?.calendar;
  const [picked, setPicked] = useState<readonly string[]>(() =>
    places.slice(0, MAX_PLANNED).map((p) => p.id),
  );
  const [date, setDate] = useState(today());
  const chosen = places.filter((p) => picked.includes(p.id));
  const full = chosen.length >= MAX_PLANNED;

  // At most 25 hours × 5 rows of plain arithmetic: computed per render (once a minute at most), no memo needed.
  const rows: PlannerRow[] = [
    { label: t.clock.plan.own, zone: here, work: ownWork },
    ...chosen.map((p) => ({
      label: p.label,
      zone: p.zone,
      work: workOf(p.workFrom, p.workTo),
    })),
  ];
  const slots = planDay(date, here, rows);
  const fitting = slots.filter((s) => s.fitsAll);
  const title = t.clock.plan.title(formatList(chosen.map((p) => p.label)));
  const create = (slot: PlannerSlot) =>
    void navigate(calendarLink(meetingDraft(slot, here), title));
  const canCreate = calendarOn === true;

  const toggle = (id: string, on: boolean) =>
    setPicked((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)));

  return (
    <section aria-label={t.clock.views.plan} className={styles.plan} data-testid="clock-plan">
      <div className={styles.planControls}>
        <fieldset className={styles.planPlaces}>
          <legend>{t.clock.plan.places}</legend>
          {places.map((p) => {
            const on = picked.includes(p.id);
            return (
              <Checkbox
                key={p.id}
                label={p.label}
                checked={on}
                disabled={!on && full}
                onChange={(e) => toggle(p.id, e.target.checked)}
              />
            );
          })}
          {places.length > MAX_PLANNED ? (
            <p className={styles.note}>{t.clock.plan.max(MAX_PLANNED)}</p>
          ) : null}
        </fieldset>
        <div className={styles.planDay}>
          <DayField label={t.clock.plan.day} value={date} onChange={(v) => v && setDate(v)} />
          <DateChips value={date} onChange={setDate} />
        </div>
      </div>

      {chosen.length === 0 ? (
        <p className={styles.note}>{t.clock.plan.pickOne}</p>
      ) : (
        <>
          {calendarOn === false ? (
            <p className={styles.note}>
              <span>{t.clock.plan.calendarOff}</span> <Link to="/library">{t.nav.library}</Link>
            </p>
          ) : null}
          {phone ? (
            fitting.length > 0 ? (
              <ul
                className={styles.planList}
                aria-label={t.clock.plan.list}
                data-testid="clock-plan-list"
              >
                {fitting.map((s) => (
                  <li key={s.at} className={styles.planItem}>
                    <div className={styles.planBody}>
                      <span className={styles.planOwn}>
                        <Icon name="check" size={16} />
                        {fullTime(s.time)} · {t.clock.plan.fitsShort}
                      </span>
                      <span className={styles.planLine}>
                        {s.cells
                          .slice(1)
                          .map((c, i) => {
                            const day =
                              c.dayDiff > 0
                                ? ` (${t.clock.plan.nextDay})`
                                : c.dayDiff < 0
                                  ? ` (${t.clock.plan.prevDay})`
                                  : '';
                            return t.clock.plan.at(chosen[i]!.label, fullTime(c.time)) + day;
                          })
                          .join(' · ')}
                      </span>
                    </div>
                    <Button
                      variant="secondary"
                      disabled={!canCreate}
                      aria-label={t.clock.plan.createAt(fullTime(s.time))}
                      onClick={() => create(s)}
                    >
                      {t.clock.plan.create}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null
          ) : (
            <>
              <p className={styles.note}>{t.clock.plan.hint}</p>
              <div className={styles.planScroll}>
                <table className={styles.planTable} data-testid="clock-plan-table">
                  <caption className="sr-only">{t.clock.plan.table(dayLabel(date))}</caption>
                  <thead>
                    <tr>
                      <th scope="row">{t.clock.plan.own}</th>
                      {slots.map((s) => (
                        <th
                          key={s.at}
                          scope="col"
                          data-work={s.cells[0]!.inWork || undefined}
                          aria-label={`${fullTime(s.time)}, ${cellParts(s.cells[0]!)}`}
                        >
                          {shortTime(s.time)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {chosen.map((p, i) => (
                      <tr key={p.id}>
                        <th scope="row">{p.label}</th>
                        {slots.map((s, col) => {
                          const c = s.cells[i + 1]!;
                          // The other day is marked once, where it starts in the row (the cells' names say it each time).
                          const before = col > 0 ? slots[col - 1]!.cells[i + 1]!.dayDiff : 0;
                          const mark = c.dayDiff !== 0 && (col === 0 || c.dayDiff !== before);
                          return (
                            <td
                              key={s.at}
                              data-work={c.inWork || undefined}
                              data-minutes={c.time.endsWith(':00') ? undefined : true}
                              aria-label={t.clock.plan.cell(
                                p.label,
                                fullTime(c.time),
                                cellParts(c),
                              )}
                            >
                              {shortTime(c.time)}
                              {mark ? (
                                <sup aria-hidden="true">{c.dayDiff > 0 ? '+1' : '−1'}</sup>
                              ) : null}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row">{t.clock.plan.fits}</th>
                      {slots.map((s) => (
                        <td key={s.at} data-fits={s.fitsAll || undefined}>
                          {s.fitsAll ? (
                            <>
                              <Icon name="check" size={16} />
                              <span className="sr-only">{t.clock.plan.fitsShort}</span>
                            </>
                          ) : null}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                </table>
              </div>
              {fitting.length > 0 ? (
                <div className={styles.planActions} role="group" aria-label={t.clock.plan.list}>
                  {fitting.map((s) => (
                    <Button
                      key={s.at}
                      variant="secondary"
                      disabled={!canCreate}
                      onClick={() => create(s)}
                      data-testid="clock-plan-pick"
                    >
                      <Icon name="calendar" size={18} />
                      {t.clock.plan.createAt(fullTime(s.time))}
                    </Button>
                  ))}
                </div>
              ) : null}
            </>
          )}
          {fitting.length === 0 ? (
            <p className={styles.note} role="status" data-testid="clock-plan-none">
              {t.clock.plan.none}
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
