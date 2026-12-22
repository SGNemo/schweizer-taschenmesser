import { NowStrip } from '@/core/modules/NowStrip';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { PersonFilter, usePersonFilter } from '@/core/people/PersonFilter';
import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useCalendarItems } from '@/core/modules/contributions';
import { changeWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import type { CalendarItem } from '@/core/modules/types';
import { useWeekStart } from '@/core/settings/core';
import { useSettings } from '@/core/settings/settings';
import { newDraftParams } from '../newParams';
import { addDaysStr, DATE_RE, eachDay, formatDay, isoWeekday, today } from '@/core/time/dates';
import { useModuleStates } from '@/core/modules/activation';
import { t } from '@/strings';
import {
  Button,
  Icon,
  IconButton,
  PageAction,
  PageHeader,
  Segmented,
  SplitView,
  Tabs,
  useAdvancedMenuItem,
  useOpenParam,
  useOverflowMark,
  usePageSwipe,
  type RowMenuItem,
  useSplitView,
} from '@/ui';
import { Agenda } from '../components/Agenda';
import { AgendaView } from '../components/AgendaView';
import {
  CalendarsBar,
  CalendarsDialog,
  HiddenCalendarsLine,
  useCalendars,
} from '../components/CalendarsBar';
import { useCalendarPhone } from '../components/phone';
import { YearView } from '../components/YearView';
import { MonthPicker } from '../components/MonthPicker';
import type { Slot } from '../dragMath';
import { holidayMap, type HolidayRegion } from '../holidays';
import { EventEditor, type EventTarget } from '../components/EventEditor';
import { ExternalDetail } from '../components/ExternalDetail';
import { NextEventLine } from '../components/NextEventLine';
import { RemindersTab } from '../components/RemindersTab';
import { DayView, MonthView, WeekStrip, WeekView } from '../components/Views';
import { isReminder } from '../reminders';
import { eventRepo } from '../repo';
import { buildIcs } from '../icsExport';
import { getPlatform } from '@/core/platform';
import { settings } from '../settings';
import {
  eventIdOf,
  isView,
  phoneView,
  rangeFor,
  shiftDate,
  viewTitle,
  VIEWS,
  phoneTitle,
  type CalendarView,
  type PhoneView,
} from '../views';
import styles from './calendar.module.css';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { tCalendar } from '@/strings.calendar';

const VIEW_LABEL: Record<CalendarView, string> = {
  get month() {
    return tCalendar.month;
  },
  get week() {
    return tCalendar.week;
  },
  get day() {
    return tCalendar.day;
  },
  get agenda() {
    return t.calendar.agenda;
  },
  get year() {
    return t.calendar.year;
  },
};

/** The view switcher's „Plan“ entry: a link to the planner's board, never a sixth view (CONCEPT §5). */
const PLAN_LINK = 'plan' as const;

/** The phone's three views (QA 8 K1); the year is the month picker behind the title (K2). */
const PHONE_VIEWS = ['month', 'week', 'agenda'] as const;

export default function CalendarPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const [prefs] = useSettings('module.calendar', settings.schema, settings.defaults);
  const [target, setTarget] = useState<EventTarget>(null);
  useOpenParam((id) => eventRepo.get(id), setTarget);
  const [externalId, setExternalId] = useState<string | null>(null);
  const [occurrence, setOccurrence] = useState<string | null>(null);
  const split = useSplitView();
  // "Mehr Felder anzeigen" lives in the page's "⋯" menu (Identity 4.0, rule 4: no switch in the head).
  const advancedItem = useAdvancedMenuItem('calendar');
  const advanced = advancedItem.checked === true;
  const weekStart = useWeekStart();
  // An empty reminders tab: its empty state owns the filled button, the head's action steps back. Asked only on
  // that tab; until the answer is there the head's action is not filled, so it never has to step back.
  const onReminders = params.get('tab') === 'reminders';
  const hasReminders = useLiveQuery(
    async () => onReminders && (await eventRepo.active().toArray()).some(isReminder),
    [onReminders],
  );
  const plannerOn = useModuleStates()?.planner === true;
  // QA 8 K1: below 40 rem of page the phone layout applies (three views, whole cells, the week strip).
  const phone = useCalendarPhone();
  const calendars = useCalendars();
  const [calendarsOpen, setCalendarsOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerHint = useId();
  // The period a swipe brought in slides in from its side; a change by ‹ ›, the picker or a link does not move.
  const [slide, setSlide] = useState<{ dir: 1 | -1; date: string } | null>(null);

  const rawView = params.get('view');
  const view: CalendarView | null = isView(rawView)
    ? rawView
    : prefs
      ? ((prefs as { defaultView?: string }).defaultView as CalendarView)
      : null;
  // What is shown: on the phone `day` is „Woche“ with that day chosen; the URL keeps its own value.
  const shown: CalendarView | null = view && phone ? phoneView(view) : view;
  const rawDate = params.get('date');
  const date = rawDate && DATE_RE.test(rawDate) ? rawDate : today();
  const range = rangeFor(shown ?? 'month', date, weekStart);
  const items = useCalendarItems(range);
  const region = ((prefs as { holidayRegion?: HolidayRegion } | null)?.holidayRegion ??
    'off') as HolidayRegion;
  const holidays = holidayMap(range.from, range.to, region);
  const forPerson = usePersonFilter();

  function go(next: { view?: CalendarView; date?: string }) {
    const p = new URLSearchParams(params);
    p.set('view', next.view ?? view ?? 'month');
    p.set('date', next.date ?? date);
    setParams(p, { replace: true });
    setSlide(null);
  }

  // `?new=1` (Quick-Add) opens the create dialog; derived from the URL. Another module may fill it (`&time=HH:mm`,
  // `&end=HH:mm`, `&title=`; the clock's meeting planner): untrusted, so only a valid time and a short title get in.
  const draft: EventTarget = { draft: { startDate: date, ...newDraftParams(params) } };
  const openTarget = target ?? (params.get('new') ? draft : null);
  // L6: opened from the plan's „Ganz öffnen“, the first close returns to that day's room.
  const { back: backToPlan } = useBackToPlan();
  const closeEditor = () => {
    setTarget(null);
    if (params.get('new')) {
      const p = new URLSearchParams(params);
      for (const key of ['new', 'time', 'end', 'title']) p.delete(key);
      setParams(p, { replace: true });
    }
    // Last: the page's own parameters first, so its relative navigation never replaces the way back.
    backToPlan();
  };

  async function openItem(item: CalendarItem) {
    if (item.source === 'calendar' && item.external) {
      setExternalId(eventIdOf(item.id));
    } else if (item.source === 'calendar') {
      const ev = await eventRepo.get(eventIdOf(item.id));
      setOccurrence(item.date);
      if (ev) setTarget(ev);
    } else if (item.to) void navigate(item.to);
  }

  async function moveItem(item: CalendarItem, slot: Slot) {
    const id = eventIdOf(item.id);
    const ev = await eventRepo.get(id);
    if (!ev) return;
    // A series is changed in the editor, where "only this one" is a deliberate choice.
    if (ev.recurrence) {
      useUiStore.getState().toast(tCalendar.dragRecurring);
      return;
    }
    await changeWithUndo(
      () =>
        eventRepo.update(id, {
          startDate: slot.date,
          startTime: slot.startTime,
          ...(slot.endTime ? { endTime: slot.endTime } : {}),
          // A one-day timed event keeps no end date.
          endDate: undefined,
        }),
      tCalendar.movedToast,
    );
  }

  // QA 8 K2: a sideways swipe over the month grid or the week strip turns the period (left = next), like ‹ ›.
  const swipe = usePageSwipe((dir) => {
    if (!shown) return;
    const next = shiftDate(shown, date, dir);
    go({ date: next });
    setSlide({ dir, date: next });
  });
  const slideDir = slide && slide.date === date ? slide.dir : undefined;

  // The phone's view row fades at its end only while it overflows (`.viewRow[data-overflow]`). The row exists only
  // on the calendar tab once the view is known, so both are part of the key.
  const viewRow = useRef<HTMLDivElement>(null);
  useOverflowMark(
    viewRow,
    `${view}|${params.get('tab')}|${plannerOn}|${advanced}|${VIEWS.map((v) => VIEW_LABEL[v]).join('|')}`,
  );

  if (!view || !shown) return null;
  const list = (items ?? []).filter((i) => !forPerson || i.personId === forPerson);
  const tab = params.get('tab') === 'reminders' ? 'reminders' : 'calendar';
  const pickTab = (next: string) => {
    const p = new URLSearchParams();
    if (next === 'reminders') p.set('tab', 'reminders');
    setParams(p, { replace: true });
  };

  // The two views of the page are tabs at the head's lower edge; month, week … choose the range inside "Termine".
  const tabs = (
    <Tabs
      label={tCalendar.tabsLabel}
      value={tab}
      options={[
        { value: 'calendar', label: tCalendar.tabCalendar },
        { value: 'reminders', label: tCalendar.tabReminders },
      ]}
      onChange={pickTab}
    />
  );

  if (tab === 'reminders') {
    const setNew = (on: boolean) => {
      const p = new URLSearchParams(params);
      if (on) p.set('new', '1');
      else p.delete('new');
      setParams(p, { replace: true });
    };
    return (
      <>
        {/* Phone: the "⋯" menu lies beside the tab's first row (the time ring's line or the empty state). */}
        <PageHeader title={tCalendar.title} views={tabs} besideContent>
          <PageAction
            short={tCalendar.reminders.short}
            variant={hasReminders ? 'primary' : 'secondary'}
            onClick={() => setNew(true)}
          >
            <Icon name="plus" size={18} />
            {tCalendar.reminders.add}
          </PageAction>
          <StartDataMenu moduleId="calendar" items={[advancedItem]} />
        </PageHeader>

        <RemindersTab newRequested={params.get('new') === '1'} onNewHandled={() => setNew(false)} />
      </>
    );
  }

  const toPlanner = () => {
    const monday = addDaysStr(date, 1 - isoWeekday(date));
    void navigate(`/planner?week=${monday}`);
  };
  // Phone: what the toolbar no longer holds is in the page menu („Plan“, the calendars).
  const phoneItems: RowMenuItem[] = phone
    ? [
        ...(plannerOn ? [{ id: 'planner', label: tCalendar.planMenu, onSelect: toPlanner }] : []),
        ...((calendars?.length ?? 0) > 0 || advanced
          ? [
              {
                id: 'calendars',
                label: tCalendar.calendars.menu,
                onSelect: () => setCalendarsOpen(true),
              },
            ]
          : []),
      ]
    : [];
  // The way out (local first): the own events as one .ics file any calendar app reads.
  const exportItem: RowMenuItem = {
    id: 'export-ics',
    label: tCalendar.exportIcs.menu,
    onSelect: () =>
      void exportIcs().catch(() => useUiStore.getState().toast(tCalendar.exportIcs.failed)),
  };
  async function exportIcs() {
    const toast = useUiStore.getState().toast;
    const events = await eventRepo.active().toArray();
    if (!events.length) return toast(tCalendar.exportIcs.empty);
    const data = buildIcs(
      events,
      tCalendar.exportIcs.fileTitle,
      (prefs as { allDayNotifyTime?: string } | undefined)?.allDayNotifyTime,
    );
    const fileName = tCalendar.exportIcs.fileName(today());
    if ((await getPlatform().saveFile({ fileName, data, mime: 'text/calendar' })) === 'saved')
      toast(tCalendar.exportIcs.saved(events.length));
  }
  // „Heute“ on the phone only while the shown period does not hold today (FOCUS 9: nothing that says nothing).
  const now = today();
  const holdsToday =
    shown === 'month' ? date.slice(0, 7) === now.slice(0, 7) : range.from <= now && now <= range.to;
  const dayList = list.filter((i) => i.date === date);
  const monthView = (
    <MonthView
      date={date}
      items={list}
      holidays={holidays}
      onPickDay={(d) => go({ view: 'day', date: d })}
      onOpenItem={(i) => void openItem(i)}
    />
  );

  return (
    <>
      <PageHeader title={tCalendar.title} views={tabs} besideContent>
        <PageAction
          short={t.calendar.meta.quickAdd}
          onClick={() => setTarget({ draft: { startDate: date } })}
        >
          <Icon name="plus" size={18} />
          {tCalendar.newEvent}
        </PageAction>
        <StartDataMenu moduleId="calendar" items={[...phoneItems, exportItem, advancedItem]} />
      </PageHeader>
      <NextEventLine />
      <NowStrip modules={['calendar']} />

      <PersonFilter usedIds={(items ?? []).flatMap((i) => (i.personId ? [i.personId] : []))} />
      {phone ? (
        <div className={styles.phoneBar}>
          <div className={styles.phoneNav}>
            <IconButton
              label={tCalendar.prev}
              onClick={() => go({ date: shiftDate(shown, date, -1) })}
            >
              <Icon name="chevronLeft" size={20} />
            </IconButton>
            {/* K2: the title is the button to „Monat wählen“; it still announces each new period. */}
            <h2 className={`${styles.title} ${styles.phoneTitle}`} aria-live="polite">
              <button
                type="button"
                className={styles.titleBtn}
                aria-haspopup="dialog"
                aria-describedby={pickerHint}
                onClick={() => setPickerOpen(true)}
              >
                <span className={styles.titleText}>
                  {phoneTitle(shown as PhoneView, date, weekStart, tCalendar.weekNoShort)}
                </span>
                <Icon name="chevronDown" size={18} />
              </button>
            </h2>
            {/* Outside the live title, so a new period is announced without it. */}
            <span id={pickerHint} hidden>
              {tCalendar.monthPicker.open}
            </span>
            <IconButton
              label={tCalendar.next}
              onClick={() => go({ date: shiftDate(shown, date, 1) })}
            >
              <Icon name="chevronRight" size={20} />
            </IconButton>
          </div>
          <div className={styles.phoneViews}>
            <Segmented<PhoneView>
              label={tCalendar.view}
              value={shown as PhoneView}
              options={PHONE_VIEWS.map((v) => ({ value: v, label: VIEW_LABEL[v] }))}
              onChange={(v) => go({ view: v })}
            />
            {holdsToday ? null : (
              <Button variant="ghost" onClick={() => go({ date: today() })}>
                {tCalendar.today}
              </Button>
            )}
          </div>
        </div>
      ) : (
        <div className={styles.toolbar}>
          <div className={styles.navBtns}>
            <IconButton
              label={tCalendar.prev}
              onClick={() => go({ date: shiftDate(view, date, -1) })}
            >
              <Icon name="chevronLeft" size={20} />
            </IconButton>
            <Button variant="ghost" onClick={() => go({ date: today() })}>
              {tCalendar.today}
            </Button>
            <IconButton
              label={tCalendar.next}
              onClick={() => go({ date: shiftDate(view, date, 1) })}
            >
              <Icon name="chevronRight" size={20} />
            </IconButton>
          </div>
          <h2 className={styles.title} aria-live="polite">
            {viewTitle(view, date, weekStart)}
          </h2>
          {/* U25: views and calendar chips share one row; on the phone it scrolls sideways as a whole. */}
          <div ref={viewRow} className={styles.viewRow}>
            <Segmented<CalendarView | typeof PLAN_LINK>
              label={tCalendar.view}
              value={view}
              options={[
                ...VIEWS.map((v) => ({ value: v, label: VIEW_LABEL[v] })),
                ...(plannerOn ? [{ value: PLAN_LINK, label: tCalendar.planLink }] : []),
              ]}
              onChange={(v) => {
                if (v !== PLAN_LINK) return go({ view: v });
                const monday = addDaysStr(date, 1 - isoWeekday(date));
                void navigate(`/planner?week=${monday}`);
              }}
            />
            <CalendarsBar advanced={advanced} />
          </div>
        </div>
      )}

      <div className={styles.body}>
        <SplitView
          enabled={split && shown !== 'agenda'}
          asideLabel={t.calendar.agenda}
          aside={<Agenda date={date} onOpenItem={(i) => void openItem(i)} />}
        >
          {shown === 'year' ? (
            <YearView
              date={date}
              items={list}
              holidays={holidays}
              onPickDay={(d) => go({ view: 'day', date: d })}
            />
          ) : shown === 'agenda' ? (
            <AgendaView
              loading={!items}
              items={list}
              holidays={holidays}
              onOpenItem={(i) => void openItem(i)}
              onAdd={() => setTarget({ draft: { startDate: date } })}
            />
          ) : shown === 'month' ? (
            phone ? (
              <div
                key={date.slice(0, 7)}
                className={styles.swipeArea}
                data-slide={slideDir}
                data-testid="swipe-month"
                {...swipe}
              >
                {monthView}
              </div>
            ) : (
              monthView
            )
          ) : phone && shown === 'week' ? (
            <>
              <div
                key={range.from}
                className={styles.swipeArea}
                data-slide={slideDir}
                data-testid="swipe-week"
                {...swipe}
              >
                <WeekStrip
                  days={eachDay(range.from, range.to)}
                  date={date}
                  items={list}
                  holidays={holidays}
                  onPickDay={(d) => go({ date: d })}
                />
              </div>
              <h3 className={styles.stripHead}>
                <span>{formatDay(date, 'EEEE, d. MMMM')}</span>
                {/* An empty day says so once, in the list's empty state below. */}
                {dayList.length > 0 ? (
                  <span className={styles.muted}> · {tCalendar.dayCount(dayList.length)}</span>
                ) : null}
              </h3>
              <DayView
                loading={!items}
                date={date}
                items={dayList}
                onOpenItem={(i) => void openItem(i)}
                onAdd={(d) => setTarget({ draft: { startDate: d } })}
              />
            </>
          ) : view === 'week' ? (
            <WeekView
              loading={!items}
              days={eachDay(range.from, range.to)}
              items={list}
              onMoveItem={(i, slot) => void moveItem(i, slot)}
              onCreateSlot={(d, startTime, endTime) =>
                setTarget({ draft: { startDate: d, startTime, endTime } })
              }
              holidays={holidays}
              onPickDay={(d) => go({ view: 'day', date: d })}
              onOpenItem={(i) => void openItem(i)}
            />
          ) : (
            <DayView
              loading={!items}
              date={date}
              items={list}
              onMoveItem={(i, slot) => void moveItem(i, slot)}
              onCreateSlot={(d, startTime, endTime) =>
                setTarget({ draft: { startDate: d, startTime, endTime } })
              }
              onOpenItem={(i) => void openItem(i)}
              onAdd={(d) => setTarget({ draft: { startDate: d } })}
            />
          )}
        </SplitView>
        {phone ? <HiddenCalendarsLine /> : null}
      </div>
      {phone ? (
        <>
          <CalendarsDialog open={calendarsOpen} onClose={() => setCalendarsOpen(false)} />
          <MonthPicker
            open={pickerOpen}
            date={date}
            onClose={() => setPickerOpen(false)}
            onPick={(d) => go({ date: d })}
          />
        </>
      ) : null}

      <EventEditor
        target={openTarget}
        onClose={closeEditor}
        onDuplicated={setTarget}
        occurrence={occurrence}
      />
      <ExternalDetail id={externalId} onClose={() => setExternalId(null)} />
    </>
  );
}
