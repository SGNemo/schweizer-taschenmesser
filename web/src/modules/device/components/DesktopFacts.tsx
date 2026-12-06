import { useEffect, useState, type ReactNode } from 'react';
import { getPlatform } from '@/core/platform';
import type { DriveInfo } from '@/core/platform/disk';
import type { SystemInfo } from '@/core/platform/system';
import { formatBytes } from '@/core/settings/storageInfo';
import { Button, Icon, Progress, Ring, Segmented, type IconName } from '@/ui';
import {
  connection,
  driveViews,
  formatPercent,
  formatRate,
  passport,
  percentOf,
  topPrograms,
  totalRates,
  uptimeParts,
  type DriveView,
} from '../system';
import { driveTone } from '../lines';
import { useLiveSystem, usePaused, type LiveState } from '../useLive';
import board from './Board.module.css';
import styles from './Facts.module.css';
import Health from './Health';
import { AreaSpark, BatteryGlyph, ConnectionGlyph } from './LiveParts';
import { PassportSection } from './Passport';
import { tDevice } from '@/strings.device';

const level = (pct: number) => (pct >= 90 ? 'full' : pct >= 75 ? 'tight' : 'ok');

function Tile({
  id,
  title,
  icon,
  figure,
  value,
  sub,
  full = false,
  children,
}: {
  id: string;
  title: string;
  /** The tile's own icon in the title (tiles whose picture is no ring or glyph). */
  icon?: IconName;
  /** The picture: a ring with the value inside, a battery, signal bars or an icon badge. */
  figure?: ReactNode;
  /** The value in words (left out when the ring already writes it). */
  value?: string;
  sub?: ReactNode;
  /** The value is at its limit: a soft warning wash and the alert icon (the ring turns to the warning hue too). */
  full?: boolean;
  /** Under the main row: the history curve. */
  children?: ReactNode;
}) {
  return (
    <li className={styles.tile} data-full={full || undefined} data-testid={`device-live-${id}`}>
      <h3 className={styles.tileTitle}>
        {icon ? <Icon name={icon} size={16} /> : null}
        {title}
      </h3>
      <div className={styles.tileMain}>
        {figure}
        <div className={styles.tileText}>
          {value || full ? (
            <span className={styles.value}>
              {full ? (
                <span className={styles.alert}>
                  <Icon name="alert" size={18} />
                </span>
              ) : null}
              {value}
            </span>
          ) : null}
          {sub ? <div className={styles.sub}>{sub}</div> : null}
        </div>
      </div>
      {children}
    </li>
  );
}

/** A share as a ring with the value written inside; the number is never only a colour. */
const shareRing = (pct: number, label: string) => (
  <Ring percent={pct} level={level(pct)} size="md" label={label}>
    {formatPercent(pct)}
  </Ring>
);

function LiveTiles({ live }: { live: LiveState }) {
  const l = tDevice.live;
  const info = live.info!;
  const cpu = Math.round(info.cpu.usagePercent);
  const ram = percentOf(info.memory.usedBytes, info.memory.totalBytes);
  const rates = totalRates(info.network);
  const link = connection(info.network);
  const up = uptimeParts(info.uptimeSecs);
  const battery = info.battery;
  const batteryState = battery
    ? battery.charging
      ? l.charging
      : battery.pluggedIn
        ? l.pluggedIn
        : l.onBattery
    : '';
  const batteryLow = battery?.percent != null && battery.percent <= 10;
  return (
    <ul className={styles.tiles} aria-label={l.title}>
      <Tile
        id="cpu"
        title={l.cpu}
        icon="cpu"
        figure={shareRing(cpu, l.cpu)}
        sub={l.cores(info.cpu.physicalCores, info.cpu.threads)}
        full={level(cpu) === 'full'}
      >
        <AreaSpark values={live.cpu} label={l.spark.cpu} max={100} />
      </Tile>
      <Tile
        id="memory"
        title={l.memory}
        icon="memory"
        figure={shareRing(ram, l.memory)}
        sub={l.memoryContext(
          formatBytes(info.memory.usedBytes),
          formatBytes(info.memory.totalBytes),
        )}
        full={level(ram) === 'full'}
      >
        <AreaSpark values={live.ram} label={l.spark.memory} max={100} />
      </Tile>
      <Tile
        id="network"
        title={l.network}
        icon="network"
        value={rates ? l.down(formatRate(rates.down)) : '–'}
        sub={rates ? l.up(formatRate(rates.up)) : l.noTraffic}
      >
        <AreaSpark values={live.down} label={l.spark.network} />
      </Tile>
      {battery ? (
        <Tile
          id="battery"
          title={l.battery}
          figure={
            battery.percent === null ? undefined : (
              <BatteryGlyph
                percent={battery.percent}
                charging={battery.charging}
                low={batteryLow}
              />
            )
          }
          value={battery.percent === null ? '–' : formatPercent(battery.percent)}
          sub={
            batteryLow ? (
              <span className={styles.state} data-tone="warning">
                <Icon name="alert" size={16} />
                {batteryState}
              </span>
            ) : (
              batteryState
            )
          }
        />
      ) : null}
      <Tile
        id="connection"
        title={l.connection}
        figure={
          <ConnectionGlyph kind={link ? link.kind : 'offline'} signal={link?.signal ?? null} />
        }
        value={link ? (link.kind === 'wifi' ? l.wifi : l.cable) : l.offline}
        sub={
          !link
            ? l.offlineContext
            : link.kind === 'ethernet'
              ? l.cableContext
              : link.signal
                ? l.signal[link.signal]
                : l.noSignal
        }
      />
      <Tile
        id="uptime"
        title={l.uptime}
        figure={
          <span className={styles.glyphBadge} aria-hidden="true">
            <Icon name="clock" size={22} />
          </span>
        }
        value={l.uptimeValue(up.days, up.hours, up.minutes)}
        sub={l.uptimeContext}
      />
    </ul>
  );
}

function Programs({ live }: { live: LiveState }) {
  const p = tDevice.programs;
  const [by, setBy] = useState<'cpu' | 'memory'>('cpu');
  const top = topPrograms(live.procs, by);
  const amount = (proc: (typeof top)[number]) =>
    by === 'cpu' ? proc.cpuPercent : proc.memoryBytes;
  // The data bars share one scale: the busiest program of the list fills its cell.
  const most = Math.max(0, ...top.map(amount));
  return (
    <section
      className={styles.section}
      aria-labelledby="device-programs"
      data-testid="device-programs"
    >
      <div className={styles.head}>
        <h2 id="device-programs">{p.title}</h2>
        <Segmented
          label={p.title}
          value={by}
          options={[
            { value: 'cpu', label: p.byCpu },
            { value: 'memory', label: p.byMemory },
          ]}
          onChange={setBy}
        />
      </div>
      {top.length === 0 ? (
        <p className={styles.muted}>{p.empty}</p>
      ) : (
        <div className={styles.card}>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">{p.program}</th>
                <th scope="col" className={styles.num}>
                  {by === 'cpu' ? tDevice.live.cpu : tDevice.live.memory}
                </th>
              </tr>
            </thead>
            <tbody>
              {top.map((proc) => (
                <tr key={proc.name}>
                  <td>
                    <span className={styles.procName}>
                      {proc.name}
                      {p.instances(proc.instances) ? (
                        <span className={styles.count}>{p.instances(proc.instances)}</span>
                      ) : null}
                    </span>
                    <span className={styles.dataBar} aria-hidden="true">
                      <span
                        className={styles.dataFill}
                        style={{ transform: `scaleX(${most > 0 ? amount(proc) / most : 0})` }}
                      />
                    </span>
                  </td>
                  <td className={styles.num}>
                    {by === 'cpu'
                      ? formatPercent(proc.cpuPercent, 1)
                      : formatBytes(proc.memoryBytes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className={styles.actions}>
        <p className={styles.muted}>{p.hint}</p>
        <Button
          variant="secondary"
          onClick={() =>
            void getPlatform()
              .system.openTaskManager()
              .catch(() => undefined)
          }
        >
          {p.taskManager}
        </Button>
      </div>
    </section>
  );
}

function DriveItem({ drive, n }: { drive: DriveView; n: number }) {
  const d = tDevice.drives;
  const name = drive.system ? d.system : d.other(n);
  const media = d.media[drive.media];
  const state = d.health[drive.health];
  const icon: IconName =
    drive.health === 'warning' ? 'alert' : drive.health === 'ok' ? 'ok' : 'help';
  // The same badges as the status board: a check on the module tint, the alert on the warning wash, else neutral.
  const mood = drive.health === 'warning' ? 'look' : drive.health === 'ok' ? 'fine' : 'plain';
  const detail =
    drive.health === 'warning'
      ? d.warningContext
      : drive.health === 'unknown' && drive.gap
        ? d[drive.gap]
        : null;
  return (
    <li className={styles.tile} data-testid="device-drive-item">
      <h3 className={styles.tileTitle}>
        <Icon name="disk" size={16} />
        {[name, media].filter(Boolean).join(' · ')}
      </h3>
      <div className={styles.driveState}>
        <div className={board.badge} data-mood={mood} aria-hidden="true">
          <Icon name={icon} size={18} />
        </div>
        <p className={styles.driveWords}>
          <span
            className={styles.state}
            data-tone={drive.health === 'warning' ? 'warning' : undefined}
          >
            {state}
          </span>
          {drive.temperatureC !== null ? (
            <>
              {' · '}
              <span className={styles.temp}>
                <Icon name="thermometer" size={16} />
                {d.temperature(drive.temperatureC)}
              </span>
            </>
          ) : null}
        </p>
      </div>
      <Progress
        value={drive.usedPercent}
        max={100}
        label={d.free(formatBytes(drive.freeBytes), formatBytes(drive.totalBytes))}
        tone={driveTone(drive.usedPercent)}
      />
      <p className={styles.sub}>
        {d.free(formatBytes(drive.freeBytes), formatBytes(drive.totalBytes))}
      </p>
      {detail ? <p className={styles.muted}>{detail}</p> : null}
    </li>
  );
}

function Drives() {
  const [drives, setDrives] = useState<DriveView[] | null>(null);
  useEffect(() => {
    const disk = getPlatform().disk;
    if (!disk.supported) return;
    let alive = true;
    disk.listDrives().then(
      (list: DriveInfo[]) => alive && setDrives(driveViews(list)),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  if (!drives || drives.length === 0) return null;
  let other = 1; // The system drive is the first; the others count on from 2.
  return (
    <section className={styles.section} aria-labelledby="device-drives" data-testid="device-drives">
      <h2 id="device-drives" className={styles.head}>
        {tDevice.drives.title}
      </h2>
      <ul className={styles.tiles}>
        {drives.map((drive, i) => (
          <DriveItem key={i} drive={drive} n={drive.system ? 0 : ++other} />
        ))}
      </ul>
    </section>
  );
}

export const passportLabels = () => ({ ...tDevice.passport, cores: tDevice.live.cores });

function Passport({ info }: { info: SystemInfo }) {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    getPlatform()
      .app.version()
      .then(
        (v) => alive && setVersion(v),
        () => undefined,
      );
    return () => {
      alive = false;
    };
  }, []);
  return <PassportSection facts={passport(info, version, passportLabels())} />;
}

/**
 * The desktop's live part of Gerätestatus: load tiles, the busiest programs, the drives and the hardware passport.
 * It reads only while the page is open and visible, and only shows: ending a program is the Task Manager's job.
 */
export default function DesktopFacts() {
  const l = tDevice.live;
  const [paused, setPaused] = usePaused();
  const supported = getPlatform().system.supported;
  const live = useLiveSystem(supported, paused);
  return (
    <>
      {supported ? (
        <section className={styles.section} aria-labelledby="device-live" data-testid="device-live">
          <div className={styles.head}>
            <h2 id="device-live">{l.title}</h2>
            <Button
              variant="secondary"
              aria-pressed={paused}
              onClick={() => setPaused(!paused)}
              data-testid="device-live-pause"
            >
              <Icon name={paused ? 'play' : 'pause'} size={16} />
              {paused ? l.resume : l.pause}
            </Button>
          </div>
          {live.info ? <LiveTiles live={live} /> : null}
          {!live.info && !live.failed && !paused ? (
            <p className={styles.muted} aria-live="polite">
              {l.loading}
            </p>
          ) : null}
          {live.failed ? <p role="alert">{l.failed}</p> : null}
          <p className={styles.muted}>{paused ? l.paused : l.note}</p>
        </section>
      ) : null}
      {live.info ? <Programs live={live} /> : null}
      {supported ? <Health /> : null}
      <Drives />
      {live.info ? <Passport info={live.info} /> : null}
    </>
  );
}
