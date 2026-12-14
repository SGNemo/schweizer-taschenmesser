import { z } from 'zod';
import { LINK_KINDS, type LegacyLink } from '@/core/entitylinks/types';
import { recurrenceSchema } from '@/core/recurrence/types';
import { DATE_RE, TIME_RE } from '@/core/time/dates';

export const LIST_KINDS = ['list', 'project'] as const;

export const listSchema = z.object({
  name: z.string().min(1),
  color: z.string().optional(),
  order: z.number().default(0),
  /** A project is a list with a progress bar (done / all); missing = plain list. */
  kind: z.enum(LIST_KINDS).optional(),
});

/** A tick-off line inside a task (lighter than a subtask: no date, no priority). */
export const checklistItemSchema = z.object({
  id: z.string().min(1),
  text: z.string().min(1),
  done: z.boolean().default(false),
});

/** Where a link of a task leads; only the id and the title at the time, never the content. */
export const taskLinkSchema = z.object({
  kind: z.enum(LINK_KINDS),
  id: z.string().min(1),
  label: z.string().min(1),
});

/**
 * The planner's ownership mark on `plannedFor` (docs/design/plan/CONCEPT.md §2): `plannedFor` is the
 * planner's own only while `date === plannedFor`; `order` is its position on the „Heute“ card, `prior`
 * the user's own date it overwrote (restored when the planner is switched off). Written only by the
 * planner; every ToDo-side writer of `plannedFor` goes through `userPlannedFor` (`views.ts`), the import
 * and the data API strip it (`internal`).
 */
export const planMarkSchema = z.object({
  date: z.string().regex(DATE_RE),
  order: z.number().int().min(0),
  prior: z.string().regex(DATE_RE).optional(),
});

export const taskSchema = z.object({
  listId: z.string().min(1),
  title: z.string().min(1),
  done: z.boolean().default(false),
  /** 0 = none, 1 = low, 2 = medium, 3 = high. */
  priority: z
    .number()
    .int()
    .min(0)
    .max(3)
    .default(0)
    .meta({ description: '0 = keine, 1 = niedrig, 2 = mittel, 3 = hoch' }),
  dueDate: z.string().regex(DATE_RE).optional(),
  /** The deadline's hour ('HH:mm', local) – „bis So 18:00“; only read together with `dueDate`. */
  dueTime: z.string().regex(TIME_RE).optional(),
  /**
   * Opt-in „Erinnern: 1 Std vorher“: one notification an hour before `dueDate` + `dueTime` (`notifications.ts`).
   * Set only by the person in the editor: not part of the import format (no AI or API switches it on in bulk).
   */
  dueRemind: z.boolean().optional().meta({ internal: true }),
  /** Repeats from the series day (`seriesAnchor`): ticking it off creates the next one (see `setDone`). */
  recurrence: recurrenceSchema.optional(),
  /**
   * The day the series scheduled this task for, pinned when its due date is moved (`anchorPin`): the
   * next instance follows it, not the moved date. Missing = the date in the instance id, else `dueDate`.
   */
  seriesAnchor: z.string().regex(DATE_RE).optional().meta({ internal: true }),
  /** "Irgendwann": kept out of the open views, the widget and the calendar. */
  someday: z.boolean().optional(),
  /** The day the user plans to do it (the "Heute" plan); independent of the due date. */
  plannedFor: z.string().regex(DATE_RE).optional(),
  /** Set by the planner module when it wrote `plannedFor`; see `planMarkSchema`. */
  planMark: planMarkSchema.optional().meta({ internal: true }),
  /** Estimated effort in minutes (5, 15, 30, 60 offered); shown as "etwa 10 Min". */
  estimateMin: z.number().int().min(1).max(480).optional(),
  /** The task stays out of the open views until this day (then it shows up as "Heute" or "Demnächst"). */
  startDate: z.string().regex(DATE_RE).optional(),
  /** Free labels without `#`, lower case (see `tags.ts`). */
  tags: z.array(z.string().min(1)).optional(),
  checklist: z.array(checklistItemSchema).optional(),
  links: z.array(taskLinkSchema).optional(),
  /** Set for subtasks (one level only). */
  parentId: z.string().optional(),
  note: z.string().optional(),
  /** The person or client the task is for (People module); only the id, never sent to an AI. */
  personId: z.string().optional().meta({ internal: true }),
  order: z.number().default(0),
  completedAt: z.number().optional().meta({ internal: true }),
});

export type TodoList = z.output<typeof listSchema>;
export type Task = z.output<typeof taskSchema>;
export type ChecklistItem = z.output<typeof checklistItemSchema>;
/** The stored link is the legacy shape of the link contract (`core/entitylinks/types.ts`); `taskLinkSchema` parses exactly it. */
export type TaskLink = LegacyLink;
export type PlanMark = z.output<typeof planMarkSchema>;
