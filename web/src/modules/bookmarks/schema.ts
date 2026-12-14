import { z } from 'zod';
import { DATE_RE } from '@/core/time/dates';

export const KINDS = [
  'link',
  'read',
  'watch',
  'book',
  'place',
  'buy',
  'try',
  'idea',
  'other',
] as const;
export type Kind = (typeof KINDS)[number];

export const itemSchema = z.object({
  title: z.string().min(1),
  /** http(s) address, normalised by `normalizeUrl`. */
  url: z.string().optional(),
  kind: z.enum(KINDS).default('link'),
  tags: z.array(z.string().min(1)).default([]),
  note: z.string().optional(),
  done: z.boolean().default(false),
  /** The day it was marked done ('YYYY-MM-DD', since version 6): the planner's „Geschafft“ reads it. */
  doneOn: z.string().regex(DATE_RE).optional(),
  /** Status "Angefangen" between open and done; `done` wins when both are set. */
  started: z.boolean().default(false),
  /** "In den Plan": the person offered this one to the planner (`plannable.ts`); nothing is planned without it. */
  inPlan: z.boolean().optional(),
  /** Minutes for the plan when the person changed the estimate there; else a default by kind. */
  planMinutes: z.number().int().min(1).max(1440).optional(),
  /** Bedenkzeit (finance & saving package 2): the price of a thing to buy, in cents. */
  priceCents: z.number().int().min(1).optional(),
  /** Bedenkzeit until this day ('YYYY-MM-DD'); after it the row asks "Noch wichtig?". */
  thinkUntil: z.string().regex(DATE_RE).optional(),
  /** "Doch nicht": the day it was let go (done as "nicht gekauft"). */
  letGoAt: z.string().regex(DATE_RE).optional(),
  /** What the page said about itself (link preview: on every save with the setting on, else on a click or for a shared link); the picture lives in `_blobs`. */
  preview: z
    .object({
      site: z.string().optional(),
      description: z.string().optional(),
      image: z.boolean().optional(),
    })
    .optional(),
});

export type BookmarkItem = z.output<typeof itemSchema>;
