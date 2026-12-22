import { useSubmitOnce } from '@/core/forms/submitOnce';
import { changedFields } from '@/core/db/patch';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { bus } from '@/core/events';
import { mapsUrl } from '@/core/links';
import { useUiStore } from '@/stores/ui';
import { getPlatform } from '@/core/platform';
import type { Stored } from '@/core/db/types';
import { RecurrenceEditor } from '@/core/recurrence/RecurrenceEditor';
import type { Recurrence } from '@/core/recurrence/types';
import { copyData } from '@/core/db/copy';
import { PersonField } from '@/core/people/PersonField';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { describeRecurrence } from '@/core/recurrence/describe';
import { getFocusSettings, useFocusSettings } from '@/core/settings/focus';
import { t } from '@/strings';
import { tDraft } from '@/strings.draft';
import {
  AdvancedFields,
  Button,
  Checkbox,
  DateChips,
  DayField,
  Dialog,
  FormActions,
  Icon,
  SelectField,
  Switch,
  TextArea,
  TextField,
  TimeField,
  patternStyles,
  useFormDraft,
} from '@/ui';
import { toHhmm, toMinutes } from '../dragMath';
import { moveExdates } from '../exdates';
import {
  detachOccurrence,
  followingLinkDay,
  occurrenceStart,
  onlyLinkDay,
  splitSeries,
} from '../split';
import { recentSlots } from '../recentSlots';
import { TRAVEL_OPTIONS, leaveClock } from '../leave';
import { endsNextDay, newStartTime } from '../startTime';
import { eventRepo } from '../repo';
import { useCalendars } from './CalendarsBar';
import { EventTodos } from './EventTodos';
import { relinkTo, unlinkDays, type EntityRef } from '@/core/entitylinks';
import { PlanMark } from '@/core/entitylinks/PlanMark';
import { LeadRow, NOTIFY_LEADS, leadLabel } from './LeadRow';
import { eventSchema, type CalendarEvent, type EventKind } from '../schema';
import styles from '../routes/calendar.module.css';
import { changeWithUndo, deleteWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { tTimetrack } from '@/strings.timetrack';
import { tCalendar } from '@/strings.calendar';

export type EventTarget =
  | Stored<CalendarEvent>
  | {
      draft: {
        startDate: string;
        kind?: EventKind;
        startTime?: string;
        endTime?: string;
        title?: string;
      };
    }
  | null;

export { NOTIFY_LEADS } from './LeadRow';

export function EventEditor({
  target,
  onClose,
  onDuplicated,
  occurrence,
}: {
  target: EventTarget;
  onClose: () => void;
  /** The occurrence date the entry was opened from (recurring events: "only this one"). */
  occurrence?: string | null;
  /** The copy made by "Duplizieren"; the page opens it for editing. */
  onDuplicated?: (copy: Stored<CalendarEvent>) => void;
}) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={
        isReminder(target)
          ? existing
            ? tCalendar.reminders.edit
            : tCalendar.reminders.add
          : existing
            ? tCalendar.editEvent
            : tCalendar.newEvent
      }
    >
      {target ? (
        <Form
          key={existing?.id ?? 'new'}
          target={target}
          onClose={onClose}
          onDuplicated={onDuplicated}
          occurrence={occurrence ?? undefined}
        />
      ) : null}
    </Dialog>
  );
}

const isReminder = (target: EventTarget): boolean =>
  !!target && ('id' in target ? target.kind === 'reminder' : target.draft.kind === 'reminder');

function Form({
  target,
  onClose,
  onDuplicated,
  occurrence,
}: {
  target: NonNullable<EventTarget>;
  onClose: () => void;
  occurrence?: string;
  onDuplicated?: (copy: Stored<CalendarEvent>) => void;
}) {
  const existing = 'id' in target ? target : null;
  const kind: EventKind = isReminder(target) ? 'reminder' : 'event';
  const reminder = kind === 'reminder';
  // Typed text survives Esc or a tap beside the dialog (memory only, 30 minutes); saving and
  // "Abbrechen" drop it. A new entry from another day starts with its own draft.
  const dr = tDraft.use();
  const startDay = existing?.startDate ?? ('draft' in target ? target.draft.startDate : '');
  // A start filled from outside (the clock's planner) is its own draft, so another hour of the same day starts fresh.
  const filledAt =
    !existing && 'draft' in target && target.draft.title ? `:${target.draft.startTime ?? ''}` : '';
  const draft = useFormDraft(
    `calendar:event:${existing?.id ?? `new:${kind}:${startDay}${filledAt}`}`,
    {
      title: existing?.title ?? ('draft' in target ? (target.draft.title ?? '') : ''),
      allDay: !reminder && (existing?.allDay ?? false),
      startDate: startDay,
      startTime:
        existing?.startTime ??
        ('draft' in target && target.draft.startTime
          ? target.draft.startTime
          : existing
            ? ''
            : newStartTime(startDay)),
      endDate: existing?.endDate ?? '',
      endTime: existing?.endTime ?? ('draft' in target ? (target.draft.endTime ?? '') : ''),
      location: existing?.location ?? '',
      travel: existing?.travelMinutes ? String(existing.travelMinutes) : '',
      note: existing?.note ?? '',
      personId: existing?.personId ?? '',
      recurrence: existing?.recurrence as Recurrence | undefined,
      notifyChoice: (existing?.notify?.enabled || (reminder && !existing)
        ? String(existing?.notify?.minutesBefore ?? 0)
        : existing?.notify && reminder
          ? String(existing.notify.minutesBefore)
          : 'none') as string,
      active: existing?.notify?.enabled ?? true,
      taken: existing?.taken ?? false,
      calendarId: existing?.calendarId ?? '',
      extra: (existing?.notify?.extraMinutes ?? []).map(String),
    },
  );
  const { title, allDay, startDate, startTime, endDate, endTime, location, note, personId } =
    draft.values;
  const { recurrence, notifyChoice, active, taken, calendarId, extra, travel } = draft.values;
  const [focus] = useFocusSettings();
  const calendars = useCalendars();
  const setTitle = (v: string) => draft.set('title', v);
  const setAllDay = (v: boolean) => draft.set('allDay', v);
  const setStartDate = (v: string) => draft.set('startDate', v);
  const setStartTime = (v: string) => draft.set('startTime', v);
  const setEndDate = (v: string) => draft.set('endDate', v);
  const setEndTime = (v: string) => draft.set('endTime', v);
  const setLocation = (v: string) => draft.set('location', v);
  const setNote = (v: string) => draft.set('note', v);
  const setPersonId = (v: string) => draft.set('personId', v);
  const setRecurrence = (v: Recurrence | undefined) => draft.set('recurrence', v);
  const setNotifyChoice = (v: string) => draft.set('notifyChoice', v);
  const setActive = (v: boolean) => draft.set('active', v);
  const setTaken = (v: boolean) => draft.set('taken', v);
  // The record as the editor opened it: only fields that differ from it are saved (QA X01).
  const [opened] = useState(existing);
  const [error, setError] = useState('');
  // A series opened from a later day asks which days a save or delete is for ("nur diesen", "diesen und folgende", "alle").
  // The occurrence's own first day: a multi-day entry can be opened from any of its days.
  const seriesDay = existing && occurrence ? occurrenceStart(existing, occurrence) : undefined;
  const laterDay = existing && seriesDay && seriesDay > existing.startDate ? seriesDay : undefined;
  const [scopeFor, setScopeFor] = useState<
    { action: 'save'; data: CalendarEvent } | { action: 'delete' } | null
  >(null);
  // The question appears inside the open dialog: focus moves to its first answer.
  const scopeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (scopeFor) scopeRef.current?.querySelector('button')?.focus();
  }, [scopeFor]);
  const navigate = useNavigate();
  // The remembered lead time of a new appointment (`focus.eventLead`) applies while "Erinnern" is still folded
  // behind "Mehr Felder" too: the summary beside that button names it, and saving keeps it.
  const isNew = !existing && !draft.restored;
  useEffect(() => {
    if (!isNew || reminder) return;
    let alive = true;
    void getFocusSettings().then((f) => {
      if (alive && f.eventLead !== null) draft.set('notifyChoice', String(f.eventLead));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, when the form opens
  }, []);
  // Shifts and other fixed slots from earlier entries: one tap fills title, start and end.
  const slots = useLiveQuery(
    async () => (existing || reminder ? [] : recentSlots(await eventRepo.active().toArray())),
    [existing, reminder],
  );

  // "21:30 to 06:30" ends on the next day; the schema wants that said explicitly, the form says it beside the end.
  const nextDay = !allDay && !reminder && endsNextDay({ startDate, startTime, endDate, endTime });
  const overnight = nextDay && !endDate;

  async function save(e: FormEvent) {
    e.preventDefault();
    const lead = notifyChoice === 'none' ? undefined : Number(notifyChoice);
    const data = {
      title: title.trim(),
      kind,
      allDay,
      startDate,
      startTime: allDay ? undefined : startTime || undefined,
      endDate: overnight ? addDaysStr(startDate, 1) : endDate || undefined,
      endTime: allDay ? undefined : endTime || undefined,
      location: location.trim() || undefined,
      // „Wegzeit“ belongs to a timed appointment only; an all-day entry or a reminder drops it.
      travelMinutes: !reminder && !allDay && travel ? Number(travel) : undefined,
      note: note.trim() || undefined,
      personId: personId || undefined,
      recurrence,
      // Skipped days follow a series that moved, so a skipped Monday does not stay behind (X18).
      ...(existing?.exdates?.length
        ? { exdates: moveExdates(existing, existing.exdates, { startDate, recurrence }) }
        : {}),
      calendarId: !reminder && calendarId ? calendarId : undefined,
      taken: reminder && taken ? true : undefined,
      notify:
        lead === undefined
          ? undefined
          : {
              minutesBefore: lead,
              enabled: reminder ? active : true,
              ...(!reminder && extra.length
                ? { extraMinutes: extra.map(Number).filter((m) => m !== lead) }
                : {}),
            },
    };
    const parsed = eventSchema.safeParse(data);
    if (!parsed.success) {
      const path = parsed.error.issues[0]?.path[0];
      setError(
        path === 'endDate' || path === 'endTime' ? tCalendar.endBeforeStart : t.errors.generic,
      );
      return;
    }
    if (existing && laterDay) {
      if (Object.keys(changedFields(opened ?? existing, data)).length === 0) return cancel();
      setScopeFor({ action: 'save', data: data as CalendarEvent });
      return;
    }
    if (existing) await eventRepo.update(existing.id, changedFields(opened ?? existing, data));
    else await eventRepo.create(data);
    draft.clear();
    onClose();
  }

  /** Saves or deletes for the days the user chose; the split writes count as one action with one undo. */
  async function applyScope(scope: 'only' | 'following' | 'all') {
    if (!existing || !laterDay || !scopeFor) return;
    try {
      await writeScope(scope, existing, laterDay, scopeFor);
    } catch {
      // A failed split is rolled back (`undoable`); the form stays open with its values.
      setScopeFor(null);
      setError(t.errors.generic);
      return;
    }
    draft.clear();
    onClose();
  }

  const ref = (id: string): EntityRef => ({ module: 'calendar', id });

  async function writeScope(
    scope: 'only' | 'following' | 'all',
    existing: Stored<CalendarEvent>,
    laterDay: string,
    scopeFor: { action: 'save'; data: CalendarEvent } | { action: 'delete' },
  ) {
    const id = existing.id;
    if (scopeFor.action === 'save') {
      // Fields the form does not show (a reminder's „einmal“) carry over to the new entries.
      const data = { ...copyData(existing), ...scopeFor.data };
      if (scope === 'all') await eventRepo.update(id, changedFields(opened ?? existing, data));
      else if (scope === 'only') {
        const { exdates, single } = detachOccurrence(existing, laterDay, data);
        await changeWithUndo(async () => {
          await eventRepo.update(id, { exdates });
          const created = await eventRepo.create(single);
          // The occurrence's ToDos (before / after, `on` = its day) follow it to the single entry.
          await relinkTo(ref(id), ref(created.id), onlyLinkDay(existing, laterDay));
        });
      } else {
        const { head, tail } = splitSeries(existing, laterDay, data);
        await changeWithUndo(async () => {
          if (!head) return eventRepo.update(id, changedFields(opened ?? existing, tail));
          await eventRepo.update(id, head);
          const created = await eventRepo.create(tail);
          await relinkTo(ref(id), ref(created.id), followingLinkDay(laterDay, tail.startDate));
        });
      }
    } else if (scope === 'only') {
      const exdates = [...new Set([...(existing.exdates ?? []), laterDay])].sort();
      const only = onlyLinkDay(existing, laterDay);
      await deleteWithUndo(async () => {
        await eventRepo.update(id, { exdates });
        // The ToDos made for this day (before / after, `on` = its day) have no appointment left.
        await unlinkDays(ref(id), (on) => only(on) !== null);
      });
    } else {
      const head = scope === 'following' ? splitSeries(existing, laterDay, existing).head : null;
      await deleteWithUndo(async () => {
        if (!head) return eventRepo.remove(id);
        await eventRepo.update(id, head);
        // The days from `laterDay` on are gone: so are the links made for them. Day-less links stay with the series.
        await unlinkDays(ref(id), (on) => !!on && on >= laterDay);
      });
    }
  }
  const cancel = () => {
    draft.clear();
    onClose();
  };

  // One save per submit: a double click or Enter + click never saves twice (QA X13).
  const saveOnce = useSubmitOnce(save);
  return (
    <form onSubmit={saveOnce} className={styles.form}>
      {/* „Im Plan · Mi“ (planner hub 2, 10b): the day of a ToDo that points to the appointment with origin / about –
          never a preparation's (`before`). The dialog closes as the route changes. */}
      {existing && !reminder ? (
        <PlanMark module="calendar" id={existing.id} variant="detail" onGo={onClose} />
      ) : null}
      {draft.restored ? (
        <p role="status" data-testid="draft-restored">
          {dr.restored}{' '}
          <Button variant="ghost" onClick={draft.discard}>
            {dr.discard}
          </Button>
        </p>
      ) : null}
      {slots && slots.length > 0 ? (
        <div className={patternStyles.hstackWrap} role="group" aria-label={tCalendar.recent}>
          {slots.map((s) => (
            <Button
              key={`${s.title}|${s.startTime}|${s.endTime}`}
              variant="secondary"
              className={styles.recentChip}
              title={s.title}
              onClick={() => {
                setTitle(s.title);
                setStartTime(s.startTime);
                setEndTime(s.endTime);
              }}
            >
              {/* One title line with an ellipsis, the time as a meta line below (U27a). */}
              {/* The chip's name is its content (WCAG 2.5.3): title, a space, the time. */}
              <span className={styles.recentTitle}>{s.title}</span>{' '}
              <span className={styles.recentTime}>{`${s.startTime}–${s.endTime}`}</span>
            </Button>
          ))}
        </div>
      ) : null}
      <TextField
        label={t.form.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        data-autofocus
      />
      {reminder ? null : <Switch label={t.calendar.allDay} checked={allDay} onChange={setAllDay} />}
      <div className={styles.split}>
        {/* Day and time in the app's format (`DayField`/`TimeField`); on the phone the day has a row of its own. */}
        <div className={styles.splitDay}>
          <DayField label={t.form.date} value={startDate} onChange={setStartDate} required />
        </div>
        {allDay ? null : (
          <TimeField label={tCalendar.start} value={startTime} onChange={setStartTime} />
        )}
        {allDay || reminder ? null : (
          <TimeField
            label={tCalendar.end}
            value={endTime}
            onChange={setEndTime}
            hint={nextDay ? tCalendar.endsNextDay : undefined}
            example={startTime ? toHhmm(toMinutes(startTime) + 60) : undefined}
          />
        )}
      </div>
      <DateChips
        value={startDate}
        onChange={(d) => {
          setStartDate(d);
          if (endDate && endDate < d) setEndDate(d);
        }}
      />
      {reminder ? (
        <>
          <RecurrenceEditor
            value={recurrence}
            onChange={setRecurrence}
            startDate={startDate}
            nthWeekday
          />
          <SelectField
            label={tCalendar.notify.label}
            value={notifyChoice}
            onChange={(e) => setNotifyChoice(e.target.value)}
          >
            {NOTIFY_LEADS.map((m) => (
              <option key={m} value={m}>
                {leadLabel(m)}
              </option>
            ))}
          </SelectField>
        </>
      ) : null}
      {/* First what is needed (UI audit 2026-11, B10): a new entry shows at most five fields; the rest folds behind
          "Mehr Felder" with what it will save beside the button. An existing entry shows everything. */}
      <AdvancedFields
        moduleId="calendar"
        hasData={
          !!existing ||
          !!location ||
          !!travel ||
          !!calendarId ||
          !!personId ||
          !!endDate ||
          !!note ||
          extra.length > 0 ||
          (!reminder && !!recurrence)
        }
        summary={(reminder
          ? [active ? tCalendar.reminders.active : tCalendar.reminders.paused]
          : [
              recurrence ? describeRecurrence(recurrence) : tCalendar.moreSummary.once,
              notifyChoice === 'none'
                ? tCalendar.moreSummary.noReminder
                : tCalendar.moreSummary.reminder(leadLabel(Number(notifyChoice))),
              ...(travel && !allDay
                ? [tCalendar.leave.summary(tCalendar.leave.travelOption(Number(travel)))]
                : []),
            ]
        ).join(' · ')}
      >
        {reminder ? null : (
          <TextField
            label={tCalendar.location}
            value={location}
            onChange={(e) => setLocation(e.target.value)}
          />
        )}
        {!reminder && location.trim() ? (
          <div>
            <Button
              variant="ghost"
              onClick={() => void getPlatform().app.openUrl(mapsUrl(location))}
            >
              <Icon name="pin" size={16} />
              {tCalendar.showOnMap}
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                onClose();
                void navigate(`/maps?q=${encodeURIComponent(location.trim())}`);
              }}
            >
              <Icon name="pin" size={16} />
              {tCalendar.saveAsPlace}
            </Button>
          </div>
        ) : null}
        {!reminder && !allDay ? (
          <SelectField
            label={tCalendar.leave.travel}
            value={travel}
            onChange={(e) => draft.set('travel', e.target.value)}
            hint={
              travel && startTime
                ? focus.leaveHint
                  ? tCalendar.leave.editorHint(
                      leaveClock(startTime, Number(travel), focus.leaveBuffer),
                      focus.leaveBuffer,
                    )
                  : tCalendar.leave.editorHintOff
                : undefined
            }
            data-testid="event-travel"
          >
            <option value="">{tCalendar.leave.travelNone}</option>
            {/* A travel time synced from another device that is not in the list stays selectable. */}
            {(TRAVEL_OPTIONS as readonly number[]).includes(Number(travel)) || !travel ? null : (
              <option value={travel}>{tCalendar.leave.travelOption(Number(travel))}</option>
            )}
            {TRAVEL_OPTIONS.map((m) => (
              <option key={m} value={m}>
                {tCalendar.leave.travelOption(m)}
              </option>
            ))}
          </SelectField>
        ) : null}
        {!reminder && calendars && calendars.length > 0 ? (
          <SelectField
            label={tCalendar.calendars.field}
            value={calendarId}
            onChange={(e) => draft.set('calendarId', e.target.value)}
          >
            <option value="">{tCalendar.calendars.none}</option>
            {calendars.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectField>
        ) : null}
        {reminder ? null : (
          <RecurrenceEditor
            value={recurrence}
            onChange={setRecurrence}
            startDate={startDate}
            nthWeekday
          />
        )}
        <PersonField value={personId} onChange={setPersonId} />
        {reminder ? null : !allDay && startTime ? (
          <LeadRow value={notifyChoice} onChange={setNotifyChoice} />
        ) : (
          <SelectField
            label={tCalendar.notify.label}
            value={notifyChoice}
            onChange={(e) => setNotifyChoice(e.target.value)}
          >
            <option value="none">{tCalendar.notify.none}</option>
            {NOTIFY_LEADS.map((m) => (
              <option key={m} value={m}>
                {leadLabel(m)}
              </option>
            ))}
          </SelectField>
        )}
        {reminder ? (
          <Switch label={tCalendar.reminders.active} checked={active} onChange={setActive} />
        ) : null}
        {reminder ? (
          <Switch label={tCalendar.reminders.intake} checked={taken} onChange={setTaken} />
        ) : null}
        {reminder ? null : (
          <div className={styles.split}>
            <DayField
              label={`${tCalendar.end} (${t.form.date})`}
              value={endDate}
              onChange={setEndDate}
            />
          </div>
        )}
        {!reminder && notifyChoice !== 'none' && (allDay || startTime) ? (
          <fieldset className={styles.extraLeads}>
            <legend>{tCalendar.notify.extra}</legend>
            {NOTIFY_LEADS.filter((m) => String(m) !== notifyChoice).map((m) => (
              <Checkbox
                key={m}
                label={leadLabel(m)}
                checked={extra.includes(String(m))}
                onChange={(e) =>
                  draft.set(
                    'extra',
                    e.target.checked ? [...extra, String(m)] : extra.filter((x) => x !== String(m)),
                  )
                }
              />
            ))}
          </fieldset>
        ) : null}
        <TextArea label={t.form.note} value={note} onChange={(e) => setNote(e.target.value)} />
      </AdvancedFields>
      {error ? (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      ) : null}
      {existing && !reminder ? <EventTodos eventId={existing.id} onLeave={onClose} /> : null}
      {/* What else can be done with a saved entry: a row of its own, so the foot holds delete, cancel and save only
          (it is the fixed foot of the sheet on the phone). */}
      {existing ? (
        <div className={patternStyles.hstackWrap} data-testid="event-more-actions">
          {existing && !reminder ? (
            <Button
              variant="ghost"
              onClick={async () => {
                await bus.emit('todo.requested', {
                  title: existing.title,
                  dueDate: occurrence ?? existing.startDate,
                  link: { kind: 'event', id: existing.id, label: existing.title },
                  ...(existing.note ? { note: existing.note } : {}),
                });
                useUiStore.getState().toast(tCalendar.asTodoDone);
              }}
            >
              {tCalendar.asTodo}
            </Button>
          ) : null}
          {existing && !reminder ? (
            <Button
              variant="ghost"
              onClick={async () => {
                // Time tracking starts the clock when it is on (it listens to this event); the event only names it.
                await bus.emit('timetrack.start.requested', {
                  title: existing.title,
                  sourceRef: `calendar:${existing.id}`,
                });
              }}
            >
              {tTimetrack.fromEvent.action}
            </Button>
          ) : null}
          {existing?.recurrence && seriesDay ? (
            <Button
              variant="ghost"
              onClick={async () => {
                const skipped = [...new Set([...(existing.exdates ?? []), seriesDay])].sort();
                const only = onlyLinkDay(existing, seriesDay);
                await changeWithUndo(async () => {
                  await eventRepo.update(existing.id, { exdates: skipped });
                  await unlinkDays(ref(existing.id), (on) => only(on) !== null);
                });
                draft.clear();
                onClose();
              }}
            >
              {tCalendar.skipOccurrence(formatDay(seriesDay, 'd. MMM'))}
            </Button>
          ) : null}
          {existing ? (
            <Button
              variant="ghost"
              onClick={async () => {
                const copy = await undoableWithToast(
                  t.actions.duplicated,
                  t.actions.duplicated,
                  () => eventRepo.create(copyData(existing)),
                );
                draft.clear();
                onClose();
                onDuplicated?.(copy);
              }}
            >
              {t.actions.duplicate}
            </Button>
          ) : null}
        </div>
      ) : null}
      {scopeFor && laterDay ? (
        <div
          ref={scopeRef}
          role="group"
          aria-labelledby="series-scope-q"
          data-testid="series-scope"
        >
          <p id="series-scope-q">
            {(scopeFor.action === 'save'
              ? tCalendar.seriesScope.saveQuestion
              : tCalendar.seriesScope.deleteQuestion)(formatDay(laterDay, 'd. MMM'))}
          </p>
          <div className={patternStyles.hstackWrap}>
            <Button variant="primary" onClick={() => void applyScope('only')}>
              {tCalendar.seriesScope.only}
            </Button>
            <Button onClick={() => void applyScope('following')}>
              {tCalendar.seriesScope.following}
            </Button>
            <Button onClick={() => void applyScope('all')}>{tCalendar.seriesScope.all}</Button>
            <Button variant="ghost" onClick={() => setScopeFor(null)}>
              {t.actions.cancel}
            </Button>
          </div>
        </div>
      ) : null}
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                if (laterDay) return setScopeFor({ action: 'delete' });
                await deleteWithUndo(() => eventRepo.remove(existing.id));
                draft.clear();
                onClose();
              }}
            >
              {t.actions.delete}
            </Button>
          ) : undefined
        }
      >
        <Button onClick={cancel}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {existing
            ? t.actions.save
            : kind === 'reminder'
              ? tCalendar.reminders.add
              : tCalendar.newEvent}
        </Button>
      </FormActions>
    </form>
  );
}
