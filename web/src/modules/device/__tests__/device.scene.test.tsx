// @vitest-environment jsdom
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setPlatform } from '@/core/platform';
import type { DriveInfo } from '@/core/platform/disk';
import { createFakeSystem } from '@/core/platform/fakeSystem';
import type { SystemInfo } from '@/core/platform/system';
import type { PlatformKind, PlatformService } from '@/core/platform/types';
import { createWebPlatform } from '@/core/platform/web';
import { useSyncStatus } from '@/core/sync/status';
import { setNow } from '@/core/time/now';
import { Progress } from '@/ui';
import type { StatusLine } from '@/core/status/lines';
import { okCount } from '../components/StateScene';
import { driveTone, type DeviceLine } from '../lines';
import { countedLines } from '../useDeviceStatus';
import StatusPage from '../routes/StatusPage';

/**
 * Gerätestatus as pictures: the state scene follows the state (calm, missing, look) and says it in words; the drive
 * and the next backup carry a bar; the battery glyph and the signal bars are drawn from the read values; nothing about
 * a battery shows where there is none.
 */
const GB = 1024 ** 3;
const driveOf = (freeGb: number): DriveInfo => ({
  root: 'Q:\\',
  label: 'CanaryVolume',
  fileSystem: 'NTFS',
  kind: 'fixed',
  media: 'ssd',
  totalBytes: 500 * GB,
  freeBytes: freeGb * GB,
  bus: 'nvme',
  model: 'CanaryDisk',
  isSystem: true,
  health: { status: 'ok', temperatureC: null, gap: null },
});

function platform(
  kind: PlatformKind,
  {
    drive = driveOf(120),
    info,
    noBatteryHealth = false,
  }: {
    drive?: DriveInfo;
    info?: (base: SystemInfo) => SystemInfo;
    noBatteryHealth?: boolean;
  } = {},
): PlatformService {
  const web = createWebPlatform();
  const system = createFakeSystem();
  if (info) {
    const read = system.info.bind(system);
    system.info = async () => info(await read());
  }
  if (noBatteryHealth) {
    const read = system.health!.bind(system);
    system.health = async () => ({ ...(await read()), battery: null });
  }
  return {
    ...web,
    kind,
    isNative: kind !== 'web',
    system: kind === 'desktop' ? system : web.system,
    disk:
      kind === 'desktop'
        ? { ...web.disk, supported: true, listDrives: async () => [drive] }
        : web.disk,
    secrets: { ...web.secrets, has: async () => true },
  };
}

async function show(p: PlatformService) {
  setPlatform(p);
  const view = render(
    <MemoryRouter>
      <StatusPage />
    </MemoryRouter>,
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
  return view;
}

const scene = () => screen.getByTestId('device-scene');
/** The drawn glyphs (not the icons beside them). */
const batteryGlyph = (tile: HTMLElement) => tile.querySelector('svg[viewBox="0 0 50 26"]')!;
const signalBars = (tile: HTMLElement) => tile.querySelector('svg[viewBox="0 0 30 24"]');

beforeEach(async () => {
  localStorage.clear();
  setNow(() => new Date(2026, 10, 13, 10, 0).getTime());
  await db.table('_meta').clear();
  useSyncStatus.setState({ phase: 'off', server: undefined, lastSyncAt: undefined });
});
afterEach(() => {
  setPlatform(undefined);
  setNow();
  vi.restoreAllMocks();
});

describe('state scene', () => {
  it('missing: no backup yet is a neutral wash with the calm words and the backup icon, never a warning', async () => {
    await show(platform('web'));
    expect(scene()).toHaveAttribute('data-mood', 'missing');
    expect(scene()).toHaveTextContent('Noch kein Backup');
    // Six lines in the browser; the backup is not made yet, the other five are fine.
    expect(within(scene()).getByRole('img', { name: '5 von 6 Zeilen in Ordnung' })).toBeVisible();
    expect(scene().querySelectorAll('[data-mood="missing"]').length).toBeGreaterThan(0);
    expect(scene().querySelectorAll('[data-mood="look"]')).toHaveLength(0);
    expect(within(scene()).queryAllByRole('link')).toEqual([]);
    // The dial's count is also visible words, hidden from assistive tech (the dial's label says it once).
    const count = screen.getByTestId('device-scene-count');
    expect(count).toHaveTextContent('5 von 6 Zeilen in Ordnung');
    expect(count).toHaveAttribute('aria-hidden', 'true');
    expect(within(scene()).getAllByText('5 von 6 Zeilen in Ordnung')).toHaveLength(1);
    // The browser has no live reading: no vitals on the scene.
    expect(screen.queryByTestId('device-vitals')).toBeNull();
  });

  it('calm: with a backup and nothing to look at, the module gradient and "Nichts Dringendes"', async () => {
    await db.table('_meta').put({
      key: 'backup.file.last',
      value: { at: new Date(2026, 10, 13, 8, 0).getTime() },
    });
    await show(platform('web'));
    expect(scene()).toHaveAttribute('data-mood', 'calm');
    expect(scene()).toHaveTextContent('Nichts Dringendes');
    expect(within(scene()).getByRole('img', { name: '6 von 6 Zeilen in Ordnung' })).toBeVisible();
    expect(screen.getByTestId('overview-backup')).toHaveAttribute('data-mood', 'fine');
  });

  it('look: a line that needs a look turns the wash to warning, names the count and links to the line – no test id, so no extra status line', async () => {
    useSyncStatus.setState({ phase: 'error', server: undefined });
    await show(platform('web'));
    expect(scene()).toHaveAttribute('data-mood', 'look');
    expect(scene()).toHaveTextContent('1 braucht einen Blick');
    expect(within(scene()).getByRole('img', { name: '4 von 6 Zeilen in Ordnung' })).toBeVisible();
    const chips = within(scene()).getAllByRole('link');
    expect(chips).toHaveLength(1);
    expect(chips[0]).toHaveAttribute('href', '/settings/sync');
    expect(chips[0]).toHaveTextContent('Sync');
    expect(chips[0]).toHaveTextContent('Fehler beim Abgleich');
    expect(chips[0]).not.toHaveAttribute('data-testid');
    // The board's links stay six.
    expect(
      within(screen.getByTestId('device-status'))
        .getAllByRole('link')
        .filter((l) => l.hasAttribute('data-testid')),
    ).toHaveLength(6);
    // The line carries the warning badge; the state stays in words.
    expect(screen.getByTestId('overview-sync')).toHaveAttribute('data-mood', 'look');
  });
});

describe('status board meters', () => {
  it('the drive bar uses the levels of the drive tiles: warning from 85 %, danger from 95 %', () => {
    expect(driveTone(84)).toBeUndefined();
    expect(driveTone(85)).toBe('warning');
    expect(driveTone(94)).toBe('warning');
    expect(driveTone(95)).toBe('danger');
  });

  it("the drive line carries a bar of the used share, said in the line's own words; a filling drive is a fact, not a check", async () => {
    await show(platform('desktop'));
    // The bar sits in an aria-hidden wrapper: the row's words already say the value.
    let bar = within(screen.getByTestId('device-drive')).getByRole('progressbar', {
      name: 'Belegter Platz auf dem Systemlaufwerk',
      hidden: true,
    });
    expect(bar).toHaveAttribute('aria-valuenow', '76');
    expect(bar).toHaveAttribute('aria-valuetext', '120 GB frei von 500 GB auf dem Systemlaufwerk');
    // The link's accessible name says the state once, not again from the bar.
    const meterText = '500 GB auf dem Systemlaufwerk';
    let name = '';
    within(screen.getByTestId('device-drive').parentElement!).getByRole('link', {
      name: (n, el) => el === screen.getByTestId('device-drive') && Boolean((name = n)),
    });
    expect(name.split(meterText)).toHaveLength(2);
    expect(name).not.toContain('Belegter Platz auf dem Systemlaufwerk');
    expect(screen.getByTestId('device-drive')).toHaveAttribute('data-mood', 'fine');
    setPlatform(undefined);
    document.body.innerHTML = '';
    await show(platform('desktop', { drive: driveOf(40) }));
    bar = within(screen.getByTestId('device-drive')).getByRole('progressbar', { hidden: true });
    expect(bar).toHaveAttribute('aria-valuenow', '92');
    expect(screen.getByTestId('device-drive')).toHaveAttribute('data-mood', 'plain');
    expect(screen.getByTestId('device-drive')).toHaveAttribute('data-attention', 'false');
  });

  it('a planned backup shows the way from the last run to the next one', async () => {
    await db.table('_meta').bulkPut([
      { key: 'backup.auto.config', value: { enabled: true, interval: 'daily', keep: 7 } },
      { key: 'backup.auto.last', value: { at: new Date(2026, 10, 13, 4, 0).getTime(), ok: true } },
    ]);
    await show(platform('desktop'));
    const bar = within(screen.getByTestId('device-next-backup')).getByRole('progressbar', {
      name: 'Weg zum nächsten Backup',
      hidden: true,
    });
    // 6 of 24 hours.
    expect(bar).toHaveAttribute('aria-valuenow', '25');
  });

  it('a trace above zero is drawn as a sliver (2 %), while the bar still announces 0', () => {
    render(<Progress thin minFill={0.02} value={0.1} max={50_000} label="Speicher" />);
    const bar = screen.getByRole('progressbar', { name: 'Speicher' });
    expect(bar).toHaveAttribute('aria-valuenow', '0');
    expect((bar.firstElementChild as HTMLElement).style.transform).toBe('scaleX(0.02)');
    document.body.innerHTML = '';
    render(<Progress thin minFill={0.02} value={0} max={50_000} label="Leer" />);
    const empty = screen.getByRole('progressbar', { name: 'Leer' });
    expect((empty.firstElementChild as HTMLElement).style.transform).toBe('scaleX(0)');
  });

  it('"Von Hand" has no bar and shows the line\'s own icon (a fact)', async () => {
    await show(platform('web'));
    const line = screen.getByTestId('device-next-backup');
    expect(within(line).queryByRole('progressbar', { hidden: true })).toBeNull();
    expect(line).toHaveAttribute('data-mood', 'plain');
  });
});

describe('scene vitals (desktop)', () => {
  it('processor, memory and battery as small rings on the scene, from the one live reading; no links, no test ids', async () => {
    const p = platform('desktop');
    const read = vi.spyOn(p.system, 'info');
    await show(p);
    const vitals = screen.getByTestId('device-vitals');
    expect(within(vitals).getByRole('img', { name: /^Prozessor: \d+ %$/ })).toBeVisible();
    expect(within(vitals).getByRole('img', { name: /^Arbeitsspeicher: \d+ %$/ })).toBeVisible();
    expect(within(vitals).getByRole('img', { name: 'Akku: 64 %' })).toBeVisible();
    expect(within(vitals).queryAllByRole('link')).toEqual([]);
    // One reader for the scene and the tiles: one reading on open, not two.
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('no battery: only processor and memory', async () => {
    await show(
      platform('desktop', { info: (base) => ({ ...base, battery: null }), noBatteryHealth: true }),
    );
    expect(within(screen.getByTestId('device-vitals')).getAllByRole('img')).toHaveLength(2);
    expect(document.body.innerHTML).not.toMatch(/Akku|Batterie/);
  });

  it('paused after a reading: the vitals go (no frozen values), "Weiter" brings them back', async () => {
    await show(platform('desktop'));
    expect(screen.getByTestId('device-vitals')).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByTestId('device-live-pause'));
    });
    expect(screen.queryByTestId('device-vitals')).toBeNull();
    expect(screen.getByTestId('device-live')).toHaveTextContent('Angehalten');
    await act(async () => {
      fireEvent.click(screen.getByTestId('device-live-pause'));
    });
    expect(await screen.findByTestId('device-vitals')).toBeInTheDocument();
  });

  it('paused before the first reading: no vitals, nothing read', async () => {
    localStorage.setItem('tm-device-live-paused', '1');
    const p = platform('desktop');
    const read = vi.spyOn(p.system, 'info');
    await show(p);
    expect(read).not.toHaveBeenCalled();
    expect(screen.queryByTestId('device-vitals')).toBeNull();
  });
});

describe('live pictures', () => {
  it('draws the battery fill from the percent, a bolt while charging, and four lit bars for a strong signal', async () => {
    await show(platform('desktop'));
    const battery = screen.getByTestId('device-live-battery');
    const fill = batteryGlyph(battery).querySelector('rect:nth-of-type(3)') as SVGRectElement;
    expect(fill.style.transform).toBe('scaleX(0.64)');
    expect(batteryGlyph(battery).querySelectorAll('path')).toHaveLength(1); // the bolt
    const bars = signalBars(screen.getByTestId('device-live-connection'))!.querySelectorAll('rect');
    expect(bars).toHaveLength(4);
    expect(
      screen.getByTestId('device-live-connection').querySelectorAll('svg rect[data-lit]'),
    ).toHaveLength(4);
    // Rings write the value inside.
    expect(
      within(screen.getByTestId('device-live-memory')).getByRole('img', {
        name: /Arbeitsspeicher/,
      }),
    ).toBeVisible();
  });

  it('a low battery (≤ 10 %) says so with the alert icon and the warning fill; a weak signal lights one bar', async () => {
    await show(
      platform('desktop', {
        info: (base) => ({
          ...base,
          battery: { percent: 8, charging: false, pluggedIn: false },
          network: base.network.map((n) => (n.kind === 'wifi' ? { ...n, signalPercent: 20 } : n)),
        }),
      }),
    );
    const battery = screen.getByTestId('device-live-battery');
    expect(battery).toHaveTextContent('8 %');
    expect(battery).toHaveTextContent('Im Akkubetrieb');
    expect(batteryGlyph(battery)).toHaveAttribute('data-low', 'true');
    expect(batteryGlyph(battery).querySelectorAll('path')).toHaveLength(0);
    expect(
      screen.getByTestId('device-live-connection').querySelectorAll('svg rect[data-lit]'),
    ).toHaveLength(1);
    expect(screen.getByTestId('device-live-connection')).toHaveTextContent('Schwaches Signal');
  });

  it('a cable shows the network icon and no bars', async () => {
    await show(
      platform('desktop', {
        info: (base) => ({
          ...base,
          network: base.network.map((n) => (n.kind === 'wifi' ? { ...n, kind: 'ethernet' } : n)),
        }),
      }),
    );
    const tile = screen.getByTestId('device-live-connection');
    expect(tile).toHaveTextContent('Kabel');
    expect(signalBars(tile)).toBeNull();
  });

  it('a PC without a battery shows nothing about one: no tile, no glyph, no word', async () => {
    await show(
      platform('desktop', { info: (base) => ({ ...base, battery: null }), noBatteryHealth: true }),
    );
    expect(screen.getByTestId('device-live-cpu')).toBeVisible();
    expect(screen.queryByTestId('device-live-battery')).toBeNull();
    expect(screen.queryByTestId('device-battery-health')).toBeNull();
    expect(screen.queryByText(/Akku|Batterie/)).toBeNull();
    expect(document.body.innerHTML).not.toMatch(/Akku|Batterie/);
  });
});

describe('head figure and card count the same (QA 8 O12)', () => {
  const line = (id: string, over: Partial<StatusLine> = {}): DeviceLine =>
    ({
      context: '',
      attention: false,
      id,
      to: '/x',
      icon: 'cloud',
      title: id,
      status: 'ok',
      ...over,
    }) as DeviceLine;
  const fine = ['a', 'b', 'c', 'd', 'e'].map((id) => line(id));

  it('a missing backup counts as one line: 1 of 6, not "0"', () => {
    const lines = [line('backup', { missing: true }), ...fine];
    expect(countedLines(lines)).toHaveLength(1);
    expect(countedLines(lines)).toHaveLength(lines.length - okCount(lines));
  });

  it('a missing backup and a line that needs a look are two, as on the card', () => {
    const lines = [line('backup', { missing: true }), line('update', { attention: true }), ...fine];
    expect(countedLines(lines).map((l) => l.id)).toEqual(['backup', 'update']);
    expect(countedLines(lines)).toHaveLength(lines.length - okCount(lines));
  });

  it('nothing missing and nothing to see is 0', () => {
    expect(countedLines(fine)).toHaveLength(0);
  });
});
