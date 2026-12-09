/**
 * Received files for Downloads' „Eingang“ (`contributions.arrivals`, L1). Only what the shell already tells the page:
 * cleaned name, size, type, state and the device's name – never a path; the bytes only on „Zu Unterlagen …“ (L1b). The actions stay the
 * exchange's own token commands: „Öffnen“ only for the shell's allow-list (checked again in Rust at the click),
 * otherwise „Im Ordner zeigen“ (docs/rules/device-exchange.md). Accepting a large file stays on the exchange page.
 */
import { DOCUMENT_MAX_BYTES } from '@/core/io/documentFile';
import { getPlatform } from '@/core/platform';
import type { Arrival, ArrivalsSource } from '@/core/modules/types';
import type { ExchangeFile, ExchangeFileState } from '@/core/platform/types';

/** How long a burst of change notes is gathered into one read. */
const SOON_MS = 250;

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
      asks: f.state === 'asking',
      canOpen: f.state === 'done' && f.risk === 'plain',
      // the shell's own risk class, and the documents' size limit
      canFile: f.state === 'done' && f.risk === 'plain' && f.size <= DOCUMENT_MAX_BYTES,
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
    // progress comes up to four times a second per file: one read per burst is enough (as the page's own `filesSoon`)
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      timer ??= setTimeout(() => {
        timer = null;
        onChange();
      }, SOON_MS);
    };
    const offChanged = ex.onChanged(soon);
    const offFile = ex.onFile(soon);
    return () => {
      if (timer) clearTimeout(timer);
      offChanged();
      offFile();
    };
  },
  open: (key) => getPlatform().exchange.openFile(key),
  reveal: (key) => getPlatform().exchange.revealFile(key),
  read: (key) => getPlatform().exchange.readFile(key),
};

export default source;
