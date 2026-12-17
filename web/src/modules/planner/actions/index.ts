/**
 * What the planner UI can do: every action is one `undoable` together with the run it causes and its
 * write-backs (`runUser`), and ends in one toast line with the undo (`runToast`). Sources are
 * reached only through the contract (`plannableSource`), never by import.
 *
 * The actions live by topic in this folder; this file is their one entry (`../actions`).
 */
export { entryToast, act, withOverload } from './run';
export type { Report } from './run';
export { addRequested, placeRequested, placeMany, unrequest, sourceAbilities } from './requested';
export type { SourceAbility } from './requested';
export { leadDay, addFromField, addKindFromField, roomOn, dayWithRoom } from './field';
export type { FieldLead, FieldTopic } from './field';
export { markDone, doneMany, reopenDone, markStep, addStep, finishSteps } from './done';
export { answerReminder, setRemind } from './remind';
export type { StepRan } from './done';
export {
  later,
  BREAK_CHOICES,
  ESTIMATE_CHOICES,
  asBreak,
  setEstimate,
  setPart,
  moveTo,
  moveAppointment,
  layHere,
  setLocked,
  setAsThing,
  planSwitches,
  showInPlan,
  exclude,
  skipPassed,
  include,
  markDue,
  unmarkDue,
} from './row';
export type { PlanSwitch } from './row';
export {
  spreadDay,
  moveMany,
  allToday,
  spreadOpen,
  takeOff,
  takeOffMany,
  spreadRest,
  SPLIT_CHOICES,
  SPLIT_DEFAULT,
  restMinutes,
  splitChoices,
  makeSmaller,
  START_KEY,
  setStartPoint,
  keepOnly,
  laterThings,
  bringBack,
} from './spread';
export type { RestTarget, StartPoints } from './spread';
export { pasteKnown, applyPaste, setGoal } from './paste';
export {
  AVAILABLE_STEP,
  applyDaySetup,
  setAvailable,
  clearAvailable,
  addBlocker,
  setWindow,
  clearWindow,
  removeBlocker,
  WEEK_TEMPLATES,
  confirmWeek,
  applyOps,
} from './days';
export type { WeekTemplate } from './days';
