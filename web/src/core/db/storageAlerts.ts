/**
 * Storage problems the person has to act on, recognised in one place:
 * - another tab opened a newer database (`versionchange`): this tab's connection closes (Dexie's default), so the
 *   page asks to be reloaded instead of failing quietly;
 * - this tab waits for an upgrade that another tab with the old version holds up (`blocked`);
 * - the browser's storage is full (`QuotaExceededError`, also wrapped by Dexie in `inner`, a bulk error's
 *   `failures` or `cause`).
 */
import type { TaschenmesserDB } from './db';

export type StorageAlert = 'versionchange' | 'blocked' | 'quota';

const QUOTA_NAMES = new Set(['QuotaExceededError', 'NS_ERROR_DOM_QUOTA_REACHED']);
/** Legacy DOMException codes: 22 (QUOTA_EXCEEDED_ERR), 1014 (Firefox). */
const QUOTA_CODES = new Set([22, 1014]);

/** Whether `e`, or an error it wraps, is the browser saying its storage is full. */
export function isQuotaError(e: unknown, depth = 0): boolean {
  if (!e || typeof e !== 'object' || depth > 5) return false;
  const err = e as {
    name?: unknown;
    code?: unknown;
    inner?: unknown;
    cause?: unknown;
    failures?: unknown;
  };
  if (typeof err.name === 'string' && QUOTA_NAMES.has(err.name)) return true;
  // Only a DOMException carries the legacy code; an arbitrary `code: 22` is no proof.
  if (
    typeof DOMException !== 'undefined' &&
    e instanceof DOMException &&
    typeof err.code === 'number' &&
    QUOTA_CODES.has(err.code)
  )
    return true;
  if (isQuotaError(err.inner, depth + 1) || isQuotaError(err.cause, depth + 1)) return true;
  if (Array.isArray(err.failures)) return err.failures.some((f) => isQuotaError(f, depth + 1));
  if (err.failures && typeof err.failures === 'object')
    return Object.values(err.failures).some((f) => isQuotaError(f, depth + 1));
  return false;
}

let report: ((e: unknown) => void) | undefined;

/** The same quota notice at most once in this window (one full disk fails many writes at once). */
const QUOTA_QUIET_MS = 30_000;

export interface StorageAlertDeps {
  database: Pick<TaschenmesserDB, 'on'>;
  target: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  notify: (alert: StorageAlert) => void;
  clock?: () => number;
}

/** Wires the database events and the unhandled-error listeners; returns an uninstall function. */
export function installStorageAlerts(deps: StorageAlertDeps): () => void {
  const clock = deps.clock ?? (() => performance.now());
  let lastQuota = -Infinity;
  const quota = (reason: unknown) => {
    if (!isQuotaError(reason)) return;
    const at = clock();
    if (at - lastQuota < QUOTA_QUIET_MS) return;
    lastQuota = at;
    deps.notify('quota');
  };
  report = quota;
  // Returning nothing keeps Dexie's default: the connection closes, so the other tab can upgrade.
  const onVersionChange = () => {
    deps.notify('versionchange');
  };
  const onBlocked = () => deps.notify('blocked');
  const onRejection = (e: Event) => quota((e as PromiseRejectionEvent).reason);
  const onError = (e: Event) => quota((e as ErrorEvent).error);
  deps.database.on('versionchange', onVersionChange);
  deps.database.on('blocked', onBlocked);
  deps.target.addEventListener('unhandledrejection', onRejection);
  deps.target.addEventListener('error', onError);
  return () => {
    if (report === quota) report = undefined;
    deps.database.on('versionchange').unsubscribe(onVersionChange);
    deps.database.on('blocked').unsubscribe(onBlocked);
    deps.target.removeEventListener('unhandledrejection', onRejection);
    deps.target.removeEventListener('error', onError);
  };
}

/**
 * For code that catches a write error itself (and so never reaches the global listeners): raises the central
 * notice when it is a full disk. Resolves whether it was one.
 */
export function reportStorageError(e: unknown): boolean {
  if (!isQuotaError(e)) return false;
  report?.(e);
  return true;
}

/**
 * The notice on screen (one at a time, the latest wins). It stays until the person closes it or the cause is gone
 * (`dismissStorageNotice`): after a `versionchange` this page can no longer save, so a toast that times out would
 * hide the only way out. Rendered by `layout/StorageNotice.tsx` in a root of its own, so it shows before the app.
 */
let notice: StorageAlert | undefined;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

export function showStorageNotice(alert: StorageAlert): void {
  // A reload request is the one thing that must not be replaced by a lesser notice.
  if (notice === 'versionchange' && alert !== 'versionchange') return;
  notice = alert;
  emit();
}

/** Closes the notice; with `only`, only when that notice is the one shown. */
export function dismissStorageNotice(only?: StorageAlert): void {
  if (notice === undefined || (only && notice !== only)) return;
  notice = undefined;
  emit();
}

export const currentStorageNotice = (): StorageAlert | undefined => notice;

export function subscribeStorageNotice(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
