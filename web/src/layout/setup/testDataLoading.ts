import { useSyncExternalStore } from 'react';

/**
 * "Mit Testdaten ansehen" is writing rows (Dev-Preview): the welcome card stays until every module is filled
 * instead of going with the first written row, so the progress stays in view (QA 8, R2). Lives here, not in the
 * lazy dev chunk, because the card reads it in every build (stable builds never set it).
 */
let loading = false;
const listeners = new Set<() => void>();

export function setTestDataLoading(value: boolean): void {
  if (loading === value) return;
  loading = value;
  for (const fn of listeners) fn();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const read = () => loading;

export function useTestDataLoading(): boolean {
  return useSyncExternalStore(subscribe, read, read);
}
