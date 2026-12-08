/**
 * The actions of the measuring mode (Dev-Preview), shared by the pill, the shortcut, the palette and the developer
 * settings: start, stop and copy, reload and measure, and the text shown in the result dialog.
 */
import { useSyncExternalStore } from 'react';
import { formatReport } from '@/core/measure/report';
import {
  getSnapshot,
  isRecording,
  startRecording,
  stopRecording,
  type MeasureResult,
} from '@/core/measure/recorder';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { tDev } from '@/strings.dev';
import { MEASURE_RELOAD_KEY } from '../devTools';

// ---- the text in the result dialog (a tiny external store) ----------------------------------------

let shown: string | undefined;
const listeners = new Set<() => void>();

function setShown(text: string | undefined): void {
  shown = text;
  for (const l of listeners) l();
}

export const showResult = (text: string): void => setShown(text);
export const closeResult = (): void => setShown(undefined);

export function useShownResult(): string | undefined {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => shown,
  );
}

// ---- actions ----------------------------------------------------------------------------------------

/** The last recording that was shown or copied (a finished recording is offered once). */
let handledSeq = 0;

async function copy(text: string): Promise<boolean> {
  try {
    await getPlatform().clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Copies on a click (a user gesture): toast "Messung kopiert · Ansehen", or the dialog when the copy fails. */
export function copyResult(text: string): void {
  void copy(text).then((ok) => {
    if (ok) {
      useUiStore
        .getState()
        .toast(tDev.measure.copied, { label: tDev.measure.view, run: () => showResult(text) });
    } else {
      showResult(text);
      useUiStore.getState().toast(tDev.measure.copyFailed);
    }
  });
}

/** A recording that ended by itself (time cap, quiet after a reload): offered, copied only on a click. */
function offer(result: MeasureResult): void {
  const text = formatReport(result);
  useUiStore
    .getState()
    .toast(
      tDev.measure.done,
      { label: tDev.measure.copy, run: () => copyResult(text) },
      undefined,
      { label: tDev.measure.view, run: () => showResult(text) },
    );
}

/** Offers a recording that stopped by itself and was not handled yet (called by the host). */
export function offerPending(): void {
  const snap = getSnapshot();
  if (!snap.result || snap.seq <= handledSeq) return;
  handledSeq = snap.seq;
  if (snap.result.stopReason !== 'user') offer(snap.result);
}

export function startMeasure(): void {
  startRecording({ mode: 'manual' });
}

/** Stops the recording and copies its report (call from a click or key: the copy needs the gesture). */
export function stopAndCopy(): void {
  const result = stopRecording();
  if (!result) {
    useUiStore.getState().toast(tDev.measure.notRunning);
    return;
  }
  handledSeq = getSnapshot().seq;
  copyResult(formatReport(result));
}

export function toggleMeasure(): void {
  if (isRecording()) stopAndCopy();
  else startMeasure();
}

/** Reloads the page; the dev gate starts a recording at boot (`devTools.ts`). */
export function reloadAndMeasure(): void {
  try {
    sessionStorage.setItem(MEASURE_RELOAD_KEY, '1');
  } catch {
    return;
  }
  location.reload();
}
