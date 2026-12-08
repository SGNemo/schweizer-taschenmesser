/**
 * Received files for Downloads' „Eingang“ (`contributions.arrivals`, L1). Only what the shell already tells the page:
 * cleaned name, size, type, state and the device's name – never a path, never the bytes. The actions stay the
 * exchange's own token commands: „Öffnen“ only for the shell's allow-list (checked again in Rust at the click),
 * otherwise „Im Ordner zeigen“ (docs/rules/device-exchange.md). Accepting a large file stays on the exchange page.
 */
import { getPlatform } from '@/core/platform';
import type { Arrival, ArrivalsSource } from '@/core/modules/types';
import type { ExchangeFile, ExchangeFileState } from '@/core/platform/types';

/** Nothing arrived (cancelled, declined, withdrawn): no card in the Eingang. */
const GONE: ReadonlySet<ExchangeFileState> = new Set(['cancelled', 'declined', 'withdrawn']);

export function arrivalState(s: ExchangeFileState): Arrival['state'] {
  if (s === 'receiving') return 'run';
  if (s === 'done') return 'done';
  if (s === 'mismatch' || s === 'full' || s === 'failed' || s === 'refused') return 'problem';
  return 'wait'; // asking, paused, waiting, queued (and sending, never an arrival)
}

export function toArrivals(
  files: readonly ExchangeFile[],
  names: ReadonlyMap<string, string>,
): Arrival[] {
  return files
    .filter((f) => f.direction === 'in' && !GONE.has(f.state))
    .map((f) => ({
      key: f.token,
      name: f.name,
      mime: f.mime,
      size: f.size,
      done: f.done,
      at: f.at,
      from: names.get(f.peer) ?? null,
      state: arrivalState(f.state),
      canOpen: f.state === 'done' && f.risk === 'plain',
    }));
}

const source: ArrivalsSource = {
  page: '/exchange',
  async list() {
    const ex = getPlatform().exchange;
    // the PC keeps received files; the phone's own Eingang is the exchange page (Downloads is desktop-only)
    if (ex.side !== 'pc') return [];
    const status = await ex.status();
    return toArrivals(status.files, new Map(status.devices.map((d) => [d.id, d.name])));
  },
  subscribe(onChange) {
    const ex = getPlatform().exchange;
    if (ex.side !== 'pc') return () => undefined;
    const offChanged = ex.onChanged(onChange);
    const offFile = ex.onFile(() => onChange());
    return () => {
      offChanged();
      offFile();
    };
  },
  open: (key) => getPlatform().exchange.openFile(key),
  reveal: (key) => getPlatform().exchange.revealFile(key),
};

export default source;
