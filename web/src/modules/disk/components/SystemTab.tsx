import { memo, useEffect, useState } from 'react';
import { getPlatform } from '@/core/platform';
import type { GpuInfo, NetIface, SystemInfo } from '@/core/platform/system';
import { useUiStore } from '@/stores/ui';
import { Badge, Button, Card, Icon, LeadPlate, patternStyles, type IconName } from '@/ui';
import { formatUptime, percent } from '../format';
import { useSystemLive } from '../live';
import { formatCapacity } from '../logic/drives';
import {
  formatBoot,
  formatRate,
  gpuMemory,
  ramSummary,
  signalLabel,
  splitAdapters,
  totalRates,
} from '../logic/system';
import { LiveTile } from './LiveTile';
import { PublicIp } from './PublicIp';
import { TabHead } from './QuickOverview';
import styles from './SystemTab.module.css';
import page from '@/pages/Page.module.css';
import { tSystem } from '@/strings.system';

const REFRESH_MS = 3000;

/** Tab "System" of "Dieser PC": live facts about this computer. Read-only; nothing is stored. */
export default function SystemTab() {
  const [failed, setFailed] = useState(false);
  // Bumped by the button: the reading restarts at once.
  const [manual, setManual] = useState(0);
  const loaded = useSystemLive((s) => s.info !== null);

  useEffect(() => {
    const system = getPlatform().system;
    let alive = true;
    let busy = false;
    const load = async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const [i, p, io] = await Promise.all([
          system.info(),
          system.processes(),
          system.diskIo().catch(() => []),
        ]);
        if (alive) {
          useSystemLive.getState().update(i, p, io);
          setFailed(false);
        }
      } catch {
        if (alive) setFailed(true);
      } finally {
        busy = false;
      }
    };
    void load();
    const id = setInterval(() => void load(), REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(id);
      // The history belongs to this visit: leaving the tab drops it.
      useSystemLive.getState().clear();
    };
  }, [manual]);

  return (
    <>
      <TabHead
        id="system-now"
        title={tSystem.now}
        help={tSystem.lead}
        action={
          <Button size="sm" variant="ghost" onClick={() => setManual((n) => n + 1)}>
            {tSystem.refreshNow}
          </Button>
        }
      />
      {failed ? <p role="alert">{tSystem.failed}</p> : null}
      {!loaded && !failed ? <p aria-live="polite">{tSystem.loading}</p> : null}
      {loaded ? (
        <div data-testid="system-info">
          <div className={styles.tiles}>
            <CpuTile />
            <RamTile />
            <NetTile />
            <BatteryTile />
          </div>
          <ThisPc />
          <Graphics />
          <Adapters />
        </div>
      ) : null}
      <Processes />
    </>
  );
}

// Each tile subscribes only to the values it shows, so a tick re-renders just the tiles whose
// numbers changed.

const CpuTile = memo(function CpuTile() {
  const usage = useSystemLive((s) => s.info?.cpu.usagePercent ?? 0);
  const brand = useSystemLive((s) => s.info?.cpu.brand ?? '');
  const cores = useSystemLive((s) => s.info?.cpu.physicalCores ?? null);
  const threads = useSystemLive((s) => s.info?.cpu.threads ?? 0);
  const mhz = useSystemLive((s) => s.info?.cpu.frequencyMhz ?? null);
  const series = useSystemLive((s) => s.cpu);
  return (
    <LiveTile
      testId="tile-cpu"
      title={tSystem.cpu}
      percent={usage}
      level={usage >= 90 ? 'full' : 'ok'}
      value={`${Math.round(usage)} %`}
      sub={
        <>
          {brand}
          <br />
          {tSystem.cores(cores, threads)}
          {mhz ? ` · ${tSystem.clock(mhz)}` : ''}
        </>
      }
      series={series}
      seriesLabel={tSystem.sparkCpu}
    />
  );
});

const RamTile = memo(function RamTile() {
  const used = useSystemLive((s) => s.info?.memory.usedBytes ?? 0);
  const total = useSystemLive((s) => s.info?.memory.totalBytes ?? 0);
  const series = useSystemLive((s) => s.ram);
  const pct = percent(used, total);
  return (
    <LiveTile
      testId="tile-ram"
      title={tSystem.memory}
      percent={pct}
      level={pct >= 90 ? 'full' : 'ok'}
      value={`${pct} %`}
      sub={tSystem.memoryUsed(formatCapacity(used), formatCapacity(total), pct)}
      series={series}
      seriesLabel={tSystem.sparkRam}
    />
  );
});

const NetTile = memo(function NetTile() {
  const network = useSystemLive((s) => s.info?.network);
  const series = useSystemLive((s) => s.down);
  const rates = network ? totalRates(network) : null;
  return (
    <LiveTile
      testId="tile-net"
      title={tSystem.tileNetwork}
      value={rates ? `↓ ${formatRate(rates.down)}` : '–'}
      sub={rates ? `↑ ${formatRate(rates.up)}` : undefined}
      series={series}
      seriesLabel={tSystem.sparkNet}
    />
  );
});

const BatteryTile = memo(function BatteryTile() {
  const battery = useSystemLive((s) => s.info?.battery ?? null);
  if (!battery) return null;
  const pct = battery.percent ?? 0;
  return (
    <LiveTile
      testId="tile-battery"
      title={tSystem.batteryTile}
      percent={pct}
      value={battery.percent === null ? '–' : `${pct} %`}
      sub={tSystem.batteryValue(battery.percent, battery.charging, battery.pluggedIn)}
    />
  );
});

/** One hardware tile of "Dieser Computer": its kind as an icon plate, a name and up to a few short lines. */
export interface SpecTile {
  id: 'cpu' | 'memory' | 'board' | 'display' | 'audio' | 'os';
  icon: IconName;
  title: string;
  lines: string[];
}

/**
 * The hardware as tiles (CONCEPT ui-ideas-2026-12 D1): Prozessor, Arbeitsspeicher, Mainboard, Bildschirm, Audio and
 * the system with its uptime. A tile without a value is left out. Pure: the same facts the table held.
 */
export function specTiles(info: SystemInfo): SpecTile[] {
  const hw = info.hardware;
  const up = formatUptime(info.uptimeSecs);
  const ram = ramSummary(hw.ram) ?? formatCapacity(info.memory.totalBytes);
  const board = tSystem.boardValue(hw.board, hw.bios);
  const tiles: SpecTile[] = [
    {
      id: 'cpu',
      icon: 'cpu',
      title: tSystem.cpu,
      lines: [info.cpu.brand, tSystem.cores(info.cpu.physicalCores, info.cpu.threads)],
    },
    { id: 'memory', icon: 'memory', title: tSystem.memory, lines: [ram] },
    { id: 'board', icon: 'grid', title: tSystem.board, lines: board ? [board] : [] },
    {
      id: 'display',
      icon: 'monitor',
      title: hw.displays.length > 1 ? tSystem.displays : tSystem.displayTile,
      lines: hw.displays.map((d) => tSystem.display(d.width, d.height, d.refreshHz, d.primary)),
    },
    {
      id: 'audio',
      icon: 'volume',
      title: tSystem.audio,
      lines: [
        ...(hw.audioOutput ? [tSystem.audioOut(hw.audioOutput)] : []),
        ...(hw.audioInput ? [tSystem.audioIn(hw.audioInput)] : []),
      ],
    },
    {
      id: 'os',
      icon: 'settings',
      title: tSystem.osTile,
      lines: [
        hw.windowsBuild ? `${info.os} · ${hw.windowsBuild}` : info.os,
        tSystem.uptimeLine(
          tSystem.uptimeValue(up.days, up.hours, up.minutes),
          formatBoot(info.bootTimeSecs),
        ),
      ],
    },
  ];
  return tiles.filter((t) => t.lines.some(Boolean));
}

/** All tiles as plain text, one line a tile ("Prozessor: … · …"), for the clipboard. */
export function specText(tiles: readonly SpecTile[]): string {
  return tiles.map((t) => `${t.title}: ${t.lines.filter(Boolean).join(' · ')}`).join('\n');
}

function ThisPc() {
  const info = useSystemLive((s) => s.info);
  const toast = useUiStore((s) => s.toast);
  if (!info) return null;
  const tiles = specTiles(info);
  const copy = () =>
    void getPlatform()
      .clipboard.writeText(specText(tiles))
      .then(
        () => toast(tSystem.copied),
        () => toast(tSystem.copyFailed),
      );
  return (
    <section className={styles.section} aria-labelledby="system-this-pc">
      <TabHead
        id="system-this-pc"
        title={tSystem.thisPc}
        action={
          <Button size="sm" variant="ghost" onClick={copy}>
            <Icon name="copy" size={16} />
            {tSystem.copyAll}
          </Button>
        }
      />
      <ul className={styles.specs}>
        {tiles.map((t) => (
          <li key={t.id} className={styles.spec} data-spec={t.id}>
            <LeadPlate icon={t.icon} />
            <div className={styles.specText}>
              <h3 className={styles.specTitle}>{t.title}</h3>
              {t.lines.filter(Boolean).map((l, i) => (
                <p key={i} className={styles.specLine} title={l}>
                  {l}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GpuItem({ g }: { g: GpuInfo }) {
  const mem = gpuMemory(g);
  return (
    <li>
      <div className={styles.row}>
        <strong>{g.name}</strong>
        {g.active ? <Badge tone="accent">{tSystem.gpuActive}</Badge> : null}
      </div>
      <p className={styles.muted}>
        {mem.kind === 'own'
          ? tSystem.gpuOwn(formatCapacity(mem.bytes))
          : mem.kind === 'shared'
            ? tSystem.gpuShared(formatCapacity(mem.bytes))
            : null}
        {g.driverVersion
          ? `${mem.kind === 'none' ? '' : ' · '}${tSystem.gpuDriver(g.driverVersion)}`
          : ''}
      </p>
    </li>
  );
}

function Graphics() {
  const gpus = useSystemLive((s) => s.info?.gpus);
  if (!gpus) return null;
  return (
    <section className={styles.section} aria-labelledby="system-gpu">
      <TabHead id="system-gpu" title={tSystem.gpu} help={tSystem.gpuNote} />
      <Card>
        {gpus.length === 0 ? (
          <p>{tSystem.noGpu}</p>
        ) : (
          <ul className={styles.gpus}>
            {gpus.map((g) => (
              <GpuItem key={g.name} g={g} />
            ))}
          </ul>
        )}
      </Card>
    </section>
  );
}

function AdapterCard({ n, all }: { n: NetIface; all: boolean }) {
  const signal = signalLabel(n.signalPercent);
  return (
    <li>
      <Card className={styles.adapter} data-kind={n.kind}>
        <div className={styles.adapterHead}>
          <Icon name={n.kind === 'wifi' ? 'wifi' : 'network'} size={18} />
          <h3>{n.name}</h3>
          <Badge tone={n.up ? 'success' : 'neutral'}>
            {n.up ? tSystem.connected : tSystem.disconnected}
          </Badge>
          <Badge>{tSystem.adapterKind[n.kind]}</Badge>
        </div>
        {n.kind === 'wifi' && n.ssid ? (
          <p>
            {tSystem.ssid}: <strong>{n.ssid}</strong>
            {signal && n.signalPercent !== null
              ? ` · ${tSystem.signal(tSystem.signalWords[signal]!, n.signalPercent)}`
              : ''}
          </p>
        ) : null}
        {n.ipv4.length > 0 ? (
          <p>
            {tSystem.ipv4}: <span className={styles.mono}>{n.ipv4.join(', ')}</span>
          </p>
        ) : null}
        {n.ipv6 ? (
          <p>
            {tSystem.ipv6}: <span className={styles.mono}>{n.ipv6}</span>
          </p>
        ) : null}
        {all && n.ipv6Other.length > 0 ? (
          <p className={styles.muted}>
            <span className={styles.mono}>{n.ipv6Other.join(', ')}</span>
          </p>
        ) : null}
        {n.downBytesPerSec !== null ? (
          <p className={styles.muted}>
            ↓ {formatRate(n.downBytesPerSec)} · ↑ {formatRate(n.upBytesPerSec)}
          </p>
        ) : null}
      </Card>
    </li>
  );
}

function Adapters() {
  const network = useSystemLive((s) => s.info?.network);
  const [all, setAll] = useState(false);
  if (!network) return null;
  const { real, virtual } = splitAdapters(network);
  const hasMore = network.some((n) => n.ipv6Other.length > 0);
  return (
    <section className={styles.section} aria-labelledby="system-net">
      <TabHead id="system-net" title={tSystem.adapters} />
      {network.length === 0 ? <p>{tSystem.noNetwork}</p> : null}
      <ul className={styles.adapters}>
        {[...real, ...virtual].map((n) => (
          <AdapterCard key={n.name} n={n} all={all} />
        ))}
      </ul>
      {virtual.length > 0 ? <p className={styles.muted}>{tSystem.virtualNote}</p> : null}
      <div className={styles.row}>
        {hasMore ? (
          <Button variant="secondary" aria-pressed={all} onClick={() => setAll(!all)}>
            {all ? tSystem.hideAll : tSystem.showAll}
          </Button>
        ) : null}
      </div>
      <PublicIp />
    </section>
  );
}

function Processes() {
  const procs = useSystemLive((s) => s.procs);
  if (procs.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby="system-procs">
      <TabHead
        id="system-procs"
        title={tSystem.processes}
        help={tSystem.processesHint}
        action={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void getPlatform().system.openTaskManager()}
          >
            {tSystem.openTaskManager}
          </Button>
        }
      />
      <table data-testid="system-processes" className={patternStyles.dataTable}>
        <thead>
          <tr>
            <th scope="col" className={patternStyles.alignStart}>
              {tSystem.program}
            </th>
            <th scope="col" className={patternStyles.alignEnd}>
              {tSystem.cpuColumn}
            </th>
            <th scope="col" className={patternStyles.alignEnd}>
              {tSystem.memory}
            </th>
          </tr>
        </thead>
        <tbody>
          {procs.map((p) => (
            <tr key={p.name}>
              <td>
                {p.name} <span className={page.lead}>({tSystem.instances(p.instances)})</span>
              </td>
              <td
                className={patternStyles.alignEnd}
              >{`${p.cpuPercent.toFixed(1).replace('.', ',')} %`}</td>
              <td className={patternStyles.alignEnd}>{formatCapacity(p.memoryBytes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
