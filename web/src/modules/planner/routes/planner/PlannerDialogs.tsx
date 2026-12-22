/** Every dialog and sheet of the planner page, each open by its own page state. */
import { RoutinesChooser } from '../../components/RoutinesChooser';
import { CaptureDialog } from '../../components/CaptureDialog';
import { TopicChooser } from '../../components/TopicChooser';
import { setTopic, setTopicFilter, type TopicChoice } from '../../topic';
import { DaySetup } from '../../components/DaySetup';
import { DaySheet } from '../../components/DaySheet';
import { PasteDialog } from '../../components/PasteDialog';
import { RowChoice } from '../../components/RowChoice';
import { SETUP_DAYS } from '../../daySetup';
import { WeekCheck } from '../../components/WeekCheck';
import { CloseSheet } from '../../components/CloseSheet';
import { tPlanner } from '@/strings.planner';
import { SPAN } from './constants';
import type { BoardRoom } from './useBoardRoom';

export function PlannerDialogs({ c }: { c: BoardRoom }) {
  const {
    answer,
    biggest,
    board,
    capture,
    capturing,
    checking,
    choice,
    chooser,
    choosingRoutines,
    closeOpen,
    closeSheet,
    data,
    days,
    now,
    pasting,
    phone,
    room,
    setCapturing,
    setChecking,
    setChoice,
    setChooser,
    setChoosingRoutines,
    setCloseOpen,
    setPasting,
    setSettingUp,
    setSheetDate,
    settingUp,
    sheetDate,
    sheetLog,
    switchRoutines,
    titles,
    todayDay,
    topicEnded,
    topics,
    undoSheetEntry,
    viewWeek,
  } = c;
  return (
    <>
      <RoutinesChooser
        open={choosingRoutines}
        onClose={() => setChoosingRoutines(false)}
        onSwitch={switchRoutines}
      />
      {phone ? (
        <CaptureDialog
          open={capturing}
          onClose={closeSheet}
          entries={sheetLog}
          onUndo={undoSheetEntry}
          onAction={(entry) => {
            // What it does shows in the page (a day, a toast): the sheet gives it back first.
            setCapturing(false);
            entry.action?.run();
          }}
        >
          {capture(true)}
          {answer}
        </CaptureDialog>
      ) : null}
      {/* T4 said once when a topic is shown (always mounted, no button inside, no count that changes with every add). */}
      <p role="status" className="sr-only">
        {topics.filter
          ? tPlanner.topic.headTitle(topics.filter.title)
          : topicEnded
            ? tPlanner.topic.allShown
            : ''}
      </p>
      <TopicChooser
        open={!!chooser}
        mode={chooser?.mode ?? 'give'}
        current={chooser?.mode === 'give' ? chooser.current : topics.filter?.id}
        onClose={() => setChooser(undefined)}
        onChoose={(choice: TopicChoice) => {
          const open = chooser;
          setChooser(undefined);
          if (open?.mode === 'give') void setTopic(open.things, choice).then(() => open.onDone?.());
          else if (choice && 'id' in choice) void setTopicFilter(choice.id);
        }}
      />
      {pasting !== undefined ? (
        <PasteDialog
          initial={pasting}
          goals={Object.fromEntries(
            (board?.days ?? []).flatMap((d) => (d.row?.note ? [[d.date, d.row.note]] : [])),
          )}
          titles={titles}
          onClose={() => setPasting(undefined)}
        />
      ) : null}
      <RowChoice
        choice={choice}
        days={days?.map((d) => d.date) ?? []}
        titles={titles}
        onClose={() => setChoice(undefined)}
      />
      {closeOpen && todayDay && room === now ? (
        <CloseSheet
          day={todayDay}
          done={todayDay.done ?? []}
          titles={titles}
          onClose={() => setCloseOpen(false)}
          onClosed={() => setCloseOpen(false)}
        />
      ) : null}
      <DaySheet
        day={board?.days.find((d) => d.date === sheetDate)}
        titles={titles}
        onClose={() => setSheetDate(undefined)}
      />
      {settingUp && board ? (
        <DaySetup
          days={board.days.slice(0, SETUP_DAYS)}
          titles={titles}
          dayEnd={data?.settings.dayEnd}
          onClose={() => setSettingUp(false)}
        />
      ) : null}
      {checking && board ? (
        <WeekCheck
          days={viewWeek ?? board.days.slice(0, SPAN)}
          biggest={biggest}
          titles={titles}
          onClose={() => setChecking(false)}
        />
      ) : null}
    </>
  );
}
