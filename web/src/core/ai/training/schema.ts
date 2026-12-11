/**
 * Training examples of the AI entry stage ("Trainingsplatz"): one row per sentence the user taught,
 * with the ops it should become. They live in the synced system table `_aiTraining` (the user's own
 * data: synced end to end and in the backup, never shared with someone else, never in a data API) and
 * only ever reach the built-in local model on the device – never a cloud provider (`privacy.test.ts`).
 */
import { z } from 'zod';
import { DATE_RE } from '@/core/time/dates';

export const TRAINING_TABLE = '_aiTraining';

/** Most ops one sentence may teach; the grammar of the local model allows eight per answer. */
export const MAX_TRAINING_OPS = 8;
export const MAX_TRAINING_INPUT = 500;

export const trainingOpSchema = z.object({
  module: z.string().min(1).max(64),
  action: z.string().min(1).max(64),
  /** update / delete / transition: the words used for the existing entry. */
  target: z.string().max(200).optional(),
  /** Field values in aiSchema field names (money in cents, dates YYYY-MM-DD). */
  data: z.record(z.string(), z.unknown()).optional(),
});

export const trainingSchema = z.object({
  input: z.string().trim().min(1).max(MAX_TRAINING_INPUT),
  /** The day the sentence was meant on: "morgen" in the input is the day after this. */
  today: z.string().regex(DATE_RE),
  /** Empty = "this is not a request to write" (a negative example). */
  ops: z.array(trainingOpSchema).max(MAX_TRAINING_OPS),
  /** Off = kept, but not shown to the model and not part of a test run. */
  active: z.boolean(),
  /** `manual`: typed in the training ground; `proposal`: a corrected proposal of the app. */
  source: z.enum(['manual', 'proposal']),
});

export type TrainingOp = z.output<typeof trainingOpSchema>;
export type Training = z.output<typeof trainingSchema>;
