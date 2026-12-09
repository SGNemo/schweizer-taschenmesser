/**
 * A file handed over by `document.requested` (Downloads' „Zu Unterlagen …“, L1b), held in memory only until the
 * „Neuer Eintrag“ dialog saves or drops it. Never written anywhere before „Speichern“; dropped on „Abbrechen“, when the
 * page is left, when the app locks and when the module stops. One at a time: a new hand-over replaces the old one.
 */
import { useSyncExternalStore } from 'react';
import { MAX_FILE_BYTES } from './logic';

export interface Incoming {
  /** Distinct per hand-over: the dialog's draft key, so an old title never comes back over a new file. */
  id: number;
  title: string;
  file: File;
}

let held: Incoming | null = null;
let counter = 0;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((l) => l());

/** Holds the file; `too-large` (nothing held) over the documents' own limit. */
export function holdIncoming(title: string, file: File): 'ok' | 'too-large' {
  if (file.size > MAX_FILE_BYTES) return 'too-large';
  held = { id: ++counter, title, file };
  changed();
  return 'ok';
}

export function heldIncoming(): Incoming | null {
  return held;
}

export function dropIncoming(): void {
  if (held === null) return;
  held = null;
  changed();
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useIncoming(): Incoming | null {
  return useSyncExternalStore(subscribe, heldIncoming, heldIncoming);
}

/**
 * The page that shows the held file is mounted: leaving it drops the file. A remount in the same tick (React's
 * development double-mount) keeps it.
 */
let viewers = 0;
export function viewIncoming(): () => void {
  viewers++;
  return () => {
    viewers--;
    setTimeout(() => {
      if (viewers === 0) dropIncoming();
    }, 0);
  };
}
