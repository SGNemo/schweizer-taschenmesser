/**
 * What a sync store accepts per op: the Node server (`server/src/app.ts` `opSchema`,
 * `MAX_VALUE_BYTES`) and the home-network hub (`crates/lan-sync/src/hub/validate.rs`) refuse a whole
 * request when one op breaks a rule. The engine checks every op against these before it sends, so a
 * single record that can never be accepted is set aside instead of blocking every later upload.
 * Backups use the same id and field bounds (`core/backup/backup.ts`).
 */
import { HLC_RE } from '@/core/db/hlc';
import type { FieldOp } from './types';

/** Collection names: a table name of this app (`<moduleId>_<collection>`). */
export const COLLECTION_RE = /^[A-Za-z_][A-Za-z0-9_]{0,63}$/;
/** Record id, in UTF-16 code units (the server counts code points, the hub UTF-16 units: never more). */
export const MAX_ID_LENGTH = 128;
/** Field name, in UTF-16 code units. */
export const MAX_FIELD_LENGTH = 64;
/**
 * Largest JSON of one value, in characters as the server counts it (`JSON.stringify(value).length`).
 * The hub counts UTF-8 bytes, but it only takes `enc:v1:` text, which is ASCII: the same number.
 */
export const MAX_VALUE_LENGTH = 1_000_000;

/** Length of `value` as JSON (`undefined` counts as `null`, as the server stores it). */
export const jsonLength = (value: unknown): number => JSON.stringify(value ?? null).length;

/** Whether an id or field name fits (non-empty, within `max` UTF-16 units). */
export const fitsLength = (s: string, max: number): boolean => s.length > 0 && s.length <= max;

/**
 * Whether a store would accept the op as it is sent (after encryption). `maxValueLength` is the
 * transport's value bound (`SyncAdapter.maxValueLength`, default the server's).
 */
export function opWithinLimits(op: FieldOp, maxValueLength: number = MAX_VALUE_LENGTH): boolean {
  return (
    COLLECTION_RE.test(op.collection) &&
    fitsLength(op.id, MAX_ID_LENGTH) &&
    fitsLength(op.field, MAX_FIELD_LENGTH) &&
    HLC_RE.test(op.hlc) &&
    jsonLength(op.value) <= maxValueLength
  );
}
