import { anyLoading, useDeviceLines, useSettled, type StatusLine } from '@/core/status/lines';
import { calmPoint, needingLook } from '@/core/status/summary';
import {
  useAutostartLine,
  useDriveLine,
  useLanHubLine,
  useNetworkLine,
  useNextBackupLine,
  type DeviceLine,
} from './lines';
import { tDevice } from '@/strings.device';

export interface StatusGroup {
  id: 'backup' | 'sync' | 'storage' | 'app';
  title: string;
  lines: DeviceLine[];
}

/**
 * The lines the head's figure counts: those that need a look and those not made yet ("Noch kein Backup": said
 * calmly, never red), exactly the lines the card's "5 von 6 Zeilen in Ordnung" leaves out (QA 8 O12).
 */
export const countedLines = <T extends StatusLine>(lines: readonly T[]): T[] =>
  lines.filter((l) => l.attention || l.missing);

const present = (lines: (DeviceLine | undefined)[]): DeviceLine[] =>
  lines.filter((l): l is DeviceLine => l !== undefined);

/**
 * Everything the page shows, in four groups. The head counts every line of the page that needs a look (the four core
 * lines, plus a backup without its passphrase and a hub that is not reachable). `ready` turns true once the first
 * reads of all lines are back (or after `STATUS_WAIT_MS`): the page shows its head and lines then, all at once, so
 * they never fill in one by one and no line says "Kein Backup" before the last backup is read.
 */
export function useDeviceStatus(): {
  groups: StatusGroup[];
  /** The lines of the page that need a look. */
  look: StatusLine[];
  /** What the head's figure counts: `look` plus what is not made yet (the missing backup), same as the card. */
  counted: StatusLine[];
  /** `true` = nothing needs a look, but there is no backup yet: the head says so calmly. */
  noBackup: boolean;
  ready: boolean;
} {
  const core = useDeviceLines();
  // The core lines as facts or good states for the page's badges: sync switched off and the storage size are facts.
  const sync: DeviceLine = { ...core.sync, plain: core.sync.generic === true };
  const storage: DeviceLine = { ...core.storage, plain: true };
  const g = tDevice.groups;
  const groups: StatusGroup[] = [
    { id: 'backup', title: g.backup, lines: present([core.backup, useNextBackupLine()]) },
    { id: 'sync', title: g.sync, lines: present([sync, useLanHubLine()]) },
    { id: 'storage', title: g.storage, lines: present([storage, useDriveLine()]) },
    {
      id: 'app',
      title: g.app,
      lines: present([core.updates, useAutostartLine(), useNetworkLine()]),
    },
  ];
  const all = groups.flatMap((g) => g.lines);
  const ready = useSettled(!anyLoading(all));
  // A line whose read hangs past the wait and has no words yet stays out; the rest shows (with its fallback words).
  const shown = groups
    .map((g) => ({ ...g, lines: g.lines.filter((l) => !(l.loading && !l.status)) }))
    .filter((g) => g.lines.length > 0);
  return {
    groups: shown,
    look: needingLook(all),
    counted: countedLines(shown.flatMap((g) => g.lines)),
    noBackup: calmPoint(all) !== undefined,
    ready,
  };
}
