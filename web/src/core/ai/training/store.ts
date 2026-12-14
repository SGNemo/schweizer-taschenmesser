/**
 * The only writer and reader of `_aiTraining`. Writes go through `createRepo` (envelope, HLC, outbox).
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { createRepo, type Repo } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { TRAINING_TABLE, trainingSchema, type Training } from './schema';

export type StoredTraining = Stored<Training>;

export const trainingRepo = (database: TaschenmesserDB = defaultDb): Repo<Training> =>
  createRepo(TRAINING_TABLE, trainingSchema, database);

/** All live examples, newest first. */
export async function listTraining(database?: TaschenmesserDB): Promise<StoredTraining[]> {
  const rows = await trainingRepo(database).active().toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

/** The examples the model may see. */
export async function activeTraining(database?: TaschenmesserDB): Promise<StoredTraining[]> {
  return (await listTraining(database)).filter((r) => r.active);
}
