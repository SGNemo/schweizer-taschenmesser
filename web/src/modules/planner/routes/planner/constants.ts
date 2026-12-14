/** Constants, the pending preview's shape and small date helpers of the planner page. */
import { getISOWeek } from 'date-fns';
import type { Instruction, PlanOp } from '@/core/plan/instructions';
import { addDaysStr, isoWeekday } from '@/core/time/dates';
import type { PreviewData } from '../../components/PlanPreview';
import { BOARD_DAYS } from '../../calendar';

/** A thing open this many days gets the quiet offer „Vom Tag nehmen“ (CONCEPT §3). */
export const TAKE_OFF_AFTER = 14;

/** Days on the board: a rolling week from today (the widget starts there too). */
export const SPAN = BOARD_DAYS;

/** A sentence waiting for „Übernehmen“: its ops and what the engine would do with them. */
export interface Pending {
  ops: PlanOp[];
  lead: string;
  data: PreviewData;
  /** Said in the field (its text goes on „Übernehmen“), not chosen in ⋯. */
  fromField: boolean;
  /** The model's reading of this sentence; `rules` = what the rules made of it (stands on „Verwerfen“). */
  local?: { sentence: string; rules: Instruction };
  /** „Rest verteilen“: one calm sentence above the moves and in the toast, never a count of what was left. */
  rest?: boolean;
  /**
   * „Rest verteilen“ of one overbooked day (its things that are not „fest“, nothing before that day), or – `open` –
   * „Verteilen …“ of the tab „Noch offen“ (its things that are not „fest“, today first).
   */
  spread?: { date: string; loose: string[]; fixed: number; open?: true };
}

/** „4 Wochen“ (package 4): the grid's days, four weeks from a Monday. */
export const GRID_DAYS = 28;
/** The board always reads four weeks from today (the move dialog's days, a later week's sheet). */
export const READ_DAYS = 28;
/** QA 7 P10: the room names a deadline of the next two weeks (a calm line, never a count). */
export const DEADLINE_HINT_DAYS = 14;
/** Every deadline in reach, so the room can skip those whose thing lies on the shown day. */
export const NEXT_DEADLINES_ALL = 50;

/** How long a moved row keeps taking the focus back while it falls to the page (UI timing only). */
export const holdUntil = () => performance.now() + 2000;
export const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
export const mondayOf = (date: string) => addDaysStr(date, 1 - isoWeekday(date));
/** The ISO week of a date („KW 47“). */
export const isoWeekOf = (date: string) => getISOWeek(new Date(`${date}T12:00:00`));
