/**
 * The lines only this page shows: next backup, home-network hub, drive, autostart, network block. Read-only: each
 * hook asks the platform or the core for a state and names the settings page where it is set. A line that does not
 * exist on this platform is `undefined` (the page filters by `getPlatform().kind`; `manifest.platforms` is for the
 * whole module). Two of them can need a look: an automatic backup without its passphrase and a hub that is switched
 * on but not reachable; the page's head and the widget count them, the settings line counts the four core lines.
 * The drive line reads the drive list (sizes of the mounted drives, what "Dieser PC" shows); it scans nothing.
 * While a read that exists here has not come back, a hook returns a line with `loading` (no words yet), so the page
 * can wait for it; a read that fails or finds nothing leaves no line.
 */
import { hasAutoPassphrase, loadAutoConfig, loadAutoLast } from '@/core/backup/auto';
import { formatTimestamp } from '@/core/i18n/format';
import { useNetLog } from '@/core/net/netlog';
import { getPlatform } from '@/core/platform';
import { settingsPath } from '@/core/settings/registry/paths';
import { formatBytes } from '@/core/settings/storageInfo';
import { useRead, type StatusLine } from '@/core/status/lines';
import { now } from '@/core/time/now';
import { tLanSync } from '@/strings.lanSync';
import { hubState, mainDrive, nextBackup, type HubState, type NextBackup } from './logic';
import { tDevice } from '@/strings.device';

/**
 * A line of this page. `plain` = the state is neither good nor bad, only a fact ("Aus", "Von Hand", "Erlaubt"): the
 * page's badge shows the line's own icon instead of a check (module-local; the settings never read it).
 */
export type DeviceLine = StatusLine & { plain?: boolean };

/** How the page's badge and dial show a line: `look` needs a look, `missing` = not made yet, `fine`, `plain` fact. */
export type LineMood = 'look' | 'missing' | 'fine' | 'plain';
export const moodOf = (l: DeviceLine): LineMood =>
  l.attention ? 'look' : l.missing ? 'missing' : l.plain ? 'plain' : 'fine';

/** Same levels as the drive bars of "Laufwerke": warning from 85 %, danger from 95 %. */
export const driveTone = (usedPercent: number): 'warning' | 'danger' | undefined =>
  usedPercent >= 95 ? 'danger' : usedPercent >= 85 ? 'warning' : undefined;

/** A title of the settings ("Windows blockiert den Abgleich.") as a state word: without its full stop. */
const withoutStop = (text: string): string => text.replace(/\.$/, '');

const line = (
  id: string,
  icon: StatusLine['icon'],
  to: string,
  title: string,
  status: string,
  context: string,
  attention = false,
): DeviceLine => ({
  id,
  icon,
  to,
  title,
  status,
  context,
  attention,
  testId: `device-${id}`,
});

/** The line while its read is on the way: no state yet, nothing marked. */
const pending = (id: string, icon: StatusLine['icon'], to: string, title: string): DeviceLine => ({
  ...line(id, icon, to, title, '', ''),
  loading: true,
});

export function useNextBackupLine(): DeviceLine | undefined {
  const d = tDevice.nextBackup;
  const supported = getPlatform().isNative;
  const { value: next, done } = useRead<NextBackup>(async () => {
    // Only a yes/no leaves the core (`hasAutoPassphrase`); a keystore that cannot be read keeps the line as it was.
    const [config, last, hasPassphrase] = await Promise.all([
      loadAutoConfig(),
      loadAutoLast(),
      supported ? hasAutoPassphrase().catch(() => true) : Promise.resolve(false),
    ]);
    return nextBackup(supported, config, last, hasPassphrase, now());
  });
  const to = settingsPath('sync', 'backup');
  if (!done) return pending('next-backup', 'calendarDays', to, d.title);
  if (!next) return undefined;
  const [status, context] =
    next.state === 'manual'
      ? [d.manual, d.manualContext]
      : next.state === 'off'
        ? [d.off, d.offContext]
        : next.state === 'no-passphrase'
          ? [d.noPassphrase, d.noPassphraseContext]
          : next.state === 'due'
            ? [d.due, d.dueContext]
            : [formatTimestamp(next.at), d.plannedContext];
  const out = line(
    'next-backup',
    'calendarDays',
    to,
    d.title,
    status,
    context,
    next.state === 'no-passphrase',
  );
  // "Von Hand" and "Nicht geplant" are facts; a planned run carries the way from the last run to it.
  if (next.state === 'manual' || next.state === 'off') return { ...out, plain: true };
  if (next.state === 'planned' && next.at > next.from)
    return {
      ...out,
      meter: {
        value: Math.max(0, Math.min(now(), next.at) - next.from),
        max: next.at - next.from,
        label: tDevice.meters.nextBackup,
        text: status,
      },
    };
  return out;
}

export function useLanHubLine(): DeviceLine | undefined {
  const d = tDevice.hub;
  const l = tLanSync.use();
  const platform = getPlatform();
  const here = platform.kind === 'desktop' && platform.lanHub.supported;
  const { value: hub, done } = useRead<{ state: HubState; devices: number }>(
    here
      ? async () => {
          // Only the state word and a count leave this call: never the port, the QR payload or a device's name.
          const s = await platform.lanHub.status();
          return { state: hubState(s), devices: s.devices };
        }
      : undefined,
  );
  if (!done) return pending('hub', 'wifi', '/settings/sync', d.title);
  if (!hub) return undefined;
  // A hub that the network holds off (public network, another network than at pairing, no home network) is not "Aus": it says why, in
  // the words of the settings' section "Im Heimnetz", and carries no mark (nothing broke; the section shows the way).
  const [status, context] =
    hub.state === 'public-network'
      ? [withoutStop(l.blocked), l.blockedLine]
      : hub.state === 'no-home'
        ? [l.onlyHome, l.onlyHomeLine]
        : hub.state === 'no-network'
          ? [l.noNetwork, l.noNetworkLine]
          : [
              d.state[hub.state],
              hub.state === 'listening'
                ? d.devices(hub.devices)
                : hub.state === 'failed'
                  ? d.failedContext
                  : d.offContext,
            ];
  return {
    ...line('hub', 'wifi', '/settings/sync', d.title, status, context, hub.state === 'failed'),
    // Only a listening hub is "good"; off or held off by the network is a fact.
    plain: hub.state !== 'listening' && hub.state !== 'failed',
  };
}

export function useDriveLine(): DeviceLine | undefined {
  const d = tDevice.drive;
  const platform = getPlatform();
  const here = platform.kind === 'desktop' && platform.disk.supported;
  const to = settingsPath('allgemein', 'storage');
  const { value: drive, done } = useRead(
    here ? async () => mainDrive(await platform.disk.listDrives()) ?? null : undefined,
  );
  if (!done) return pending('drive', 'disk', to, d.title);
  if (!drive) return undefined;
  // Sizes only: no drive letter, label, model or folder.
  const status = d.free(formatBytes(drive.freeBytes));
  const context = d.context(formatBytes(drive.totalBytes));
  const used = Math.max(0, drive.totalBytes - drive.freeBytes);
  const tone = driveTone(Math.round((used / drive.totalBytes) * 100));
  return {
    ...line('drive', 'disk', to, d.title, status, context),
    // A filling drive is a fact the bar shows (warning colour from 85 %), not a point that needs a look.
    plain: tone !== undefined,
    meter: {
      value: used,
      max: drive.totalBytes,
      tone,
      label: tDevice.meters.drive,
      text: `${status} ${context}`,
    },
  };
}

export function useAutostartLine(): DeviceLine | undefined {
  const d = tDevice.autostart;
  const platform = getPlatform();
  const here = platform.kind === 'desktop' && platform.desktop.supported;
  const to = settingsPath('schnellerfassung', 'quickcapture', 'autostart');
  const { value: on, done } = useRead(here ? () => platform.desktop.autostart() : undefined);
  if (!done) return pending('autostart', 'play', to, d.title);
  if (on === undefined) return undefined;
  return {
    ...line('autostart', 'play', to, d.title, on ? d.on : d.off, on ? d.onContext : d.offContext),
    plain: true,
  };
}

export function useNetworkLine(): DeviceLine {
  const d = tDevice.network;
  const blocked = useNetLog((s) => s.blocked);
  // "Erlaubt" or "Gesperrt": the user's choice, a fact either way.
  return {
    plain: true,
    ...line(
      'network',
      'network',
      settingsPath('verbindungen', 'network'),
      d.title,
      blocked ? d.blocked : d.open,
      blocked ? d.blockedContext : d.openContext,
    ),
  };
}
