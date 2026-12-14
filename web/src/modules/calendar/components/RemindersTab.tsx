import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link } from 'react-router';
import { HeroSlot, SignatureMark } from '@/ui/identity';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { useFocusSettings } from '@/core/settings/focus';
import { useHeroTargets } from '@/core/shell/heroContext';
import { getPlatform } from '@/core/platform';
import { describeRecurrence } from '@/core/recurrence/describe';
import { settingsPath } from '@/core/settings/registry/paths';
import { useSettings } from '@/core/settings/settings';
import { formatDay, today } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import { tNotifications } from '@/strings.notifications';
import { deleteWithUndo, changeWithUndo } from '@/core/undo/withToast';
import { snoozeOptions } from '@/core/notifications/snooze';
import { snoozeTarget } from '@/core/time/quickShift';
import { Badge, Button, EmptyState, GroupedList, ItemList, ItemRow, type RowMenuItem } from '@/ui';
import type { Stored } from '@/core/db/types';
import type { CalendarEvent } from '../schema';
import { groupReminders } from '../reminderGroups';
import { isActive, isReminder, nextOccurrenceAt, reminderStatus } from '../reminders';
import { eventRepo } from '../repo';
import styles from '../routes/reminders.module.css';
import calendarStyles from '../routes/calendar.module.css';
import { settings } from '../settings';
import { BellRing, HORIZON_MINUTES } from './BellRing';
import { EventEditor, type EventTarget } from './EventEditor';
import { tCalendar } from '@/strings.calendar';

/** Pause or resume the notification; the reminder stays in the list (undoable). */
function setEnabled(
  r: Stored<CalendarEvent>,
  enabled: boolean,
  message: string = enabled ? tCalendar.reminders.resumedToast : tCalendar.reminders.pausedToast,
) {
  return changeWithUndo(
    () =>
      eventRepo.update(r.id, {
        notify: { ...r.notify, minutesBefore: r.notify?.minutesBefore ?? 0, enabled },
      }),
    message,
  );
}

/** A one-off reminder that still rings offers „Später“. */
const snoozable = (r: Stored<CalendarEvent>) => !r.recurrence && isActive(r);

/** The "⋯" entries of a reminder: Später (one-off), pause/resume, edit, delete; the first four are all undoable. */
export function reminderMenu(r: Stored<CalendarEvent>, onEdit: () => void): RowMenuItem[] {
  const items: RowMenuItem[] = [];
  if (snoozable(r)) {
    for (const option of snoozeOptions(now(), getPlatform().kind)) {
      if (option === 'pc') continue;
      items.push({
        id: option,
        group: t.reminder.later,
        label: t.reminder.laterOptions[option],
        onSelect: () => {
          const to = snoozeTarget(option, now());
          void changeWithUndo(
            () =>
              eventRepo.update(r.id, {
                startDate: to.date,
                startTime: to.time,
                endDate: undefined,
                endTime: undefined,
              }),
            t.reminder.snoozed[option],
          );
        },
      });
    }
  }
  items.push({
    id: 'toggle',
    label: isActive(r) ? tCalendar.reminders.pause : tCalendar.reminders.resume,
    onSelect: () => void setEnabled(r, !isActive(r)),
  });
  items.push({ id: 'edit', label: t.actions.edit, onSelect: onEdit });
  items.push({
    id: 'delete',
    label: t.actions.delete,
    danger: true,
    onSelect: () => removeReminder(r),
  });
  return items;
}

/** Deletes a reminder, undoable (menu „Löschen“ and the row's left swipe). */
const removeReminder = (r: Stored<CalendarEvent>) =>
  void deleteWithUndo(() => eventRepo.remove(r.id));

/**
 * One reminder: a row with the title and the next time, the one main action "Erledigt" (a one-off
 * reminder that is still coming: switches its notification off, so it moves to "Erledigt"; undoable) and the "⋯" menu with everything else.
 * A repeat has no "Erledigt" (it would end the series); it is paused from the menu.
 */
export function ReminderRow({ r, onOpen }: { r: Stored<CalendarEvent>; onOpen: () => void }) {
  const status = reminderStatus(r, now());
  const next = nextOccurrenceAt(r, now());
  // „einmal“ (from the quick capture) takes the place of „Einmalig“, so a one-off row never says it twice.
  const recurrence = r.once && !r.recurrence ? '' : describeRecurrence(r.recurrence);
  const markDone = () => void setEnabled(r, false, tCalendar.reminders.markedDone);
  return (
    <ItemRow
      title={r.title}
      done={status !== 'upcoming'}
      onOpen={onOpen}
      onSwipeRight={status === 'upcoming' && !r.recurrence ? markDone : undefined}
      swipeRightLabel={tCalendar.reminders.markDone}
      // „Später“ stays in the menu for a reminder that still rings; the swipe deletes the others.
      onSwipeLeft={snoozable(r) ? undefined : () => removeReminder(r)}
      swipeLeftLabel={t.actions.delete}
      meta={
        <>
          {recurrence ? `${recurrence} · ` : null}
          {r.once ? `${tCalendar.reminders.once} · ` : null}
          {next
            ? `${tCalendar.reminders.next}: ${formatDay(next.date, 'EEE, d. MMM yyyy')} · ${next.time}`
            : null}
          {status === 'ended' ? <Badge>{tCalendar.reminders.ended}</Badge> : null}
          {status === 'paused' ? <Badge>{tCalendar.reminders.paused}</Badge> : null}
        </>
      }
      end={
        status === 'upcoming' && !r.recurrence ? (
          <Button size="sm" onClick={markDone}>
            {tCalendar.reminders.markDone}
          </Button>
        ) : null
      }
      menu={reminderMenu(r, onOpen)}
    />
  );
}

/** The reminders of the calendar: events of the kind "reminder", pausable. */
export function RemindersTab({
  newRequested,
  onNewHandled,
}: {
  newRequested: boolean;
  onNewHandled: () => void;
}) {
  const reminders = useLiveQuery(
    async () => (await eventRepo.active().toArray()).filter(isReminder),
    [],
  );
  const groups = reminders ? groupReminders(reminders, now()) : [];
  const finished = groups.find((g) => g.id === 'done')?.items ?? [];
  const nowMs = now();
  const upcoming = (reminders ?? [])
    .filter((r) => reminderStatus(r, nowMs) === 'upcoming')
    .map((r) => nextOccurrenceAt(r, nowMs)?.at)
    .filter((at): at is number => at !== undefined);
  const minutesUntilNext = upcoming.length
    ? Math.max(0, Math.round((Math.min(...upcoming) - nowMs) / 60_000))
    : null;
  const [prefs] = useSettings('module.calendar', settings.schema, settings.defaults);
  const [target, setTarget] = useState<EventTarget>(null);
  const defaultTime = (prefs as { defaultReminderTime?: string } | undefined)?.defaultReminderTime;
  const permission = getPlatform().notifications.permission();
  const [focus] = useFocusSettings();
  // U17: like the calendar tab, a wide page names the next reminder in the head's figure line, so the head keeps its
  // height when the tab changes; a phone, "time to next" off or a page without a head keeps the ring in the list.
  const wide = usePageWidthAtLeast(40) !== false;
  const inHead = !!useHeroTargets()?.figure && wide && focus.timeToNext;

  const draft: EventTarget = {
    draft: {
      startDate: today(),
      kind: 'reminder',
      startTime: defaultTime && /^\d{2}:\d{2}$/.test(defaultTime) ? defaultTime : '09:00',
    },
  };
  const openTarget = target ?? (newRequested && prefs ? draft : null);
  const close = () => {
    setTarget(null);
    if (newRequested) onNewHandled();
  };

  return (
    <>
      {reminders && inHead ? (
        <HeroSlot area="figure">
          <p className={calendarStyles.nextLine} data-testid="reminders-next">
            {minutesUntilNext !== null && minutesUntilNext <= HORIZON_MINUTES
              ? tCalendar.reminders.ringLabel(tCalendar.reminders.ringIn(minutesUntilNext))
              : tCalendar.reminders.ringNone}
          </p>
        </HeroSlot>
      ) : null}
      {reminders && reminders.length > 0 && !inHead ? (
        <BellRing minutesUntilNext={minutesUntilNext} />
      ) : null}

      {permission !== 'granted' && permission !== 'unsupported' ? (
        <div className={styles.banner} role="note">
          <span>{tNotifications.default}.</span>
          <Link to={settingsPath('benachrichtigungen', 'notifications')}>
            {tNotifications.enable}
          </Link>
        </div>
      ) : null}

      {reminders && reminders.length === 0 ? (
        <EmptyState
          title={tCalendar.reminders.empty}
          motif={<SignatureMark id="calendarLeaf" size={64} />}
        >
          {/* The view's one filled button while it is empty (the head's action steps back, as on ToDos). */}
          <Button variant="primary" onClick={() => setTarget(draft)}>
            {tCalendar.reminders.emptyAction}
          </Button>
        </EmptyState>
      ) : null}
      {groups.length > 0 ? (
        <GroupedList
          listId="calendar-reminders"
          label={tCalendar.reminders.title}
          groups={groups.map((g) => ({
            id: g.id,
            label: t.groups[g.id],
            count: g.items.length,
            defaultClosed: g.id === 'done',
            children: (
              <ItemList>
                {g.items.map((r) => (
                  <ReminderRow key={r.id} r={r} onOpen={() => setTarget(r)} />
                ))}
              </ItemList>
            ),
          }))}
        />
      ) : null}

      {finished.length > 0 ? (
        <div className={styles.header}>
          <Button
            variant="ghost"
            onClick={() =>
              void deleteWithUndo(
                // One transaction: all of them go, or (a failure) none.
                () => eventRepo.removeMany(finished.map((r) => r.id)),
                tCalendar.reminders.clearedToast(finished.length),
              )
            }
          >
            {tCalendar.reminders.clearDone}
          </Button>
        </div>
      ) : null}

      <EventEditor target={openTarget} onClose={close} onDuplicated={setTarget} />
    </>
  );
}
