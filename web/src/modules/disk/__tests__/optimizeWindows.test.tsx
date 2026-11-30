// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteMeta } from '@/core/db/metaKv';
import type { DiskService } from '@/core/platform/disk';
import { createFakeDisk } from '@/core/platform/fakeDisk';
import type { CareTool, OptRead, StartupItem } from '@/core/platform/optimize';
import { t } from '@/strings';
import { GuidedCard } from '../components/GuidedCard';
import { OptimizeTab } from '../components/OptimizeTab';
import { ansehenRows, gpuSchedGuide, machineGuide, ramRow, windowsRows } from '../logic/optimize';
import { FOLD_KEYS } from '../optimizeFolds';

/**
 * PC optimieren package 3: "Macht Windows selbst" (jumps, the guided cards A3 and G5) and "Nur
 * zum Ansehen" (G6, D2, R1, R4). Nothing here writes.
 */

let disk: DiskService;
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ disk, app: { openUrl: () => Promise.resolve() } }),
}));

type Hooks = {
  __tmCareReads?: Partial<Record<OptRead['id'], OptRead['state']>>;
  __tmCareRam?: { configured: number; rated: number | null } | null;
  __tmCareDriver?: { version: string; date: string | null } | null;
  __tmCareMachineOff?: string[];
  __tmCareBuild?: number;
};
const hooks = globalThis as Hooks;

function renderTab() {
  return render(
    <MemoryRouter initialEntries={['/disk?tab=optimize']}>
      <OptimizeTab onTidy={() => undefined} />
    </MemoryRouter>,
  );
}

beforeEach(async () => {
  for (const key of Object.values(FOLD_KEYS)) await deleteMeta(key);
  disk = createFakeDisk();
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  delete hooks.__tmCareReads;
  delete hooks.__tmCareRam;
  delete hooks.__tmCareDriver;
  delete hooks.__tmCareMachineOff;
  delete hooks.__tmCareBuild;
});

const ALL_TOOLS: CareTool[] = [
  'storageSettings',
  'graphicsSettings',
  'appsFeatures',
  'privacyGeneral',
  'privacyDiagnostics',
  'notifications',
  'windowsUpdate',
  'startupApps',
];
const tools = (list: CareTool[] = ALL_TOOLS, build = 26100) => ({ build, tools: list });
const machine = (id: string, name: string, enabled: boolean): StartupItem => ({
  id,
  name,
  command: '',
  program: '',
  scope: 'machine',
  source: 'run',
  enabled,
  switchable: false,
});

describe('logic: rows of "Macht Windows selbst"', () => {
  it('lists every jump of CONCEPT §3 in order; only Storage Sense has a (gated) state', () => {
    const rows = windowsRows({ reads: null, tools: tools() });
    expect(rows.map((r) => [r.id, r.tool])).toEqual([
      ['storageSense', 'storageSettings'],
      ['gpuPerApp', 'graphicsSettings'],
      ['background', 'appsFeatures'],
      ['apps', 'appsFeatures'],
      ['tips', 'privacyGeneral'],
      ['diagnostics', 'privacyDiagnostics'],
      ['notifications', 'notifications'],
      ['updates', 'windowsUpdate'],
    ]);
    expect(rows[0]!.state).toEqual({ kind: 'cannotCheck' });
    expect(rows.slice(1).every((r) => r.state === null && !r.verified)).toBe(true);
    // A row whose page this Windows lacks is not shown.
    expect(
      windowsRows({ reads: null, tools: tools(['storageSettings']) }).map((r) => r.id),
    ).toEqual(['storageSense']);
    expect(windowsRows({ reads: null, tools: null })).toEqual([]);
  });

  it('Storage Sense says its state and offers "Nachsehen" only from a verified read', () => {
    const notChecked = windowsRows({
      reads: [{ id: 'storageSense', state: 'notChecked' }],
      tools: tools(),
    })[0]!;
    expect(notChecked.verified).toBe(false);
    const on = windowsRows({ reads: [{ id: 'storageSense', state: 'on' }], tools: tools() })[0]!;
    expect(on).toMatchObject({ state: { kind: 'read', value: 'on' }, verified: true });
  });

  it('A3 takes the machine entries of the autostart read, by name, with how many start', () => {
    expect(machineGuide(null)).toBeNull();
    expect(machineGuide([])).toBeNull();
    const user = { ...machine('u', 'Eigenes', true), scope: 'user' as const };
    expect(machineGuide([user])).toBeNull();
    expect(
      machineGuide([user, machine('m2', 'Zebra', false), machine('m1', 'audio', true)]),
    ).toEqual({
      items: [
        { id: 'm1', name: 'audio', enabled: true },
        { id: 'm2', name: 'Zebra', enabled: false },
      ],
      on: 1,
    });
  });

  it('G5 has a state and a check only once its read is verified', () => {
    expect(gpuSchedGuide(null)).toEqual({ state: { kind: 'cannotCheck' }, verified: false });
    expect(gpuSchedGuide([{ id: 'gpuScheduling', state: 'notChecked' }]).verified).toBe(false);
    expect(gpuSchedGuide([{ id: 'gpuScheduling', state: 'off' }])).toEqual({
      state: { kind: 'read', value: 'off' },
      verified: true,
    });
  });
});

describe('logic: rows of "Nur zum Ansehen"', () => {
  it('D2: lower than rated is "slower", equal, higher or unknown is "equal"', () => {
    expect(ramRow({ configured: 2133, rated: 3600 })).toEqual({
      id: 'ram',
      kind: 'slower',
      now: 2133,
      rated: 3600,
    });
    expect(ramRow({ configured: 3200, rated: 3200 })).toMatchObject({ kind: 'equal', now: 3200 });
    expect(ramRow({ configured: 3600, rated: 3200 })).toMatchObject({ kind: 'equal', now: 3600 });
    expect(ramRow({ configured: 3200, rated: null })).toMatchObject({ kind: 'equal', now: 3200 });
    expect(ramRow({ configured: 0, rated: 3200 })).toBeNull();
  });

  it('G6 and R4 always, D2 only with a (verified) value, R1 with a version and a valid date', () => {
    expect(ansehenRows({ reads: null, ram: null, driver: null })).toEqual([
      { id: 'vbs', state: { kind: 'cannotCheck' } },
      { id: 'clock' },
    ]);
    const rows = ansehenRows({
      reads: [{ id: 'memoryIntegrity', state: 'on' }],
      ram: { configured: 3200, rated: 3200 },
      driver: { version: '1.2', date: 'garbage' },
    });
    expect(rows.map((r) => r.id)).toEqual(['vbs', 'ram', 'driver', 'clock']);
    expect(rows[2]).toEqual({ id: 'driver', version: '1.2', date: null });
  });
});

describe('words (COPY.md)', () => {
  const r = t.disk.opt.guide.machine.result;
  it('A3 result: every form of one and of several programs', () => {
    expect(r(1, 1)).toBe('Das Programm startet weiter für alle Konten.');
    expect(r(0, 1)).toBe('Das Programm startet nicht mehr für alle Konten.');
    expect(r(1, 4)).toBe('Jetzt startet 1 von 4 Programmen für alle Konten.');
    expect(r(2, 4)).toBe('Jetzt starten 2 von 4 Programmen für alle Konten.');
    expect(r(0, 4)).toBe('Keines der 4 Programme startet mehr für alle Konten.');
    expect(t.disk.opt.guide.machine.lead(1)).toMatch(/^Dieses Programm startet/);
    expect(t.disk.opt.guide.machine.lead(4)).toMatch(/^Diese 4 Programme starten/);
  });

  it('no step says "Administrator" without saying Windows asks itself', () => {
    const g = t.disk.opt.guide;
    for (const text of [...g.machine.steps, ...g.gpuSched.steps])
      expect(text).not.toMatch(/Administrator/);
    expect(g.machine.lead(2)).toMatch(/Windows fragt dann selbst nach/);
    expect(g.gpuSched.lead).toMatch(/Windows fragt nach Administratorrechten/);
  });
});

describe('GuidedCard (A11Y "Guided card")', () => {
  it('idle → checking → done; the result is said in a status line; "In Windows öffnen" is secondary', async () => {
    let finish = () => undefined as void;
    const onCheck = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    const onOpen = vi.fn();
    render(
      <GuidedCard
        title="Karte"
        lead="Worum es geht."
        steps={['Eins.', 'Zwei.', 'Drei.', 'Vier.']}
        icon="users"
        onOpen={onOpen}
        onCheck={onCheck}
        result="Erledigt."
        details={<p>Liste</p>}
      />,
    );
    const card = screen.getByRole('article', { name: 'Karte' });
    const steps = within(card).getByRole('list');
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    const status = within(card).getByRole('status');
    expect(status).toHaveTextContent('');
    const open = within(card).getByRole('button', { name: 'In Windows öffnen: Karte' });
    expect(open).toHaveAttribute('data-variant', 'secondary');
    fireEvent.click(open);
    expect(onOpen).toHaveBeenCalledOnce();
    const check = within(card).getByRole('button', { name: 'Nachsehen' });
    fireEvent.click(check);
    expect(status).toHaveTextContent('Nemo sieht nach …');
    expect(check).toBeDisabled();
    expect(card).toHaveAttribute('data-state', 'checking');
    await act(async () => finish());
    expect(within(card).getByRole('status')).toHaveTextContent('Erledigt.');
    expect(card).toHaveAttribute('data-state', 'done');
    expect(within(card).getByText('Liste')).toBeInTheDocument();
    expect(within(card).queryByText('Eins.')).toBeNull();
    expect(onCheck).toHaveBeenCalledOnce();
  });

  it('without onCheck there is no "Nachsehen" and no result', () => {
    render(
      <GuidedCard
        title="Karte"
        lead="Worum es geht."
        steps={['Eins.']}
        icon="cpu"
        onOpen={() => undefined}
        result={null}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Nachsehen' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });
});

describe('tab "Optimieren", package 3', () => {
  it('"Macht Windows selbst": the note, one note for what Nemo cannot check, every jump by id', async () => {
    const openTool = vi.spyOn(disk.optimize, 'openTool');
    renderTab();
    const group = await screen.findByRole('group', { name: 'Macht Windows selbst' });
    expect(group).toHaveTextContent(
      'Diese Dinge ändert nur Windows. Nemo öffnet die richtige Stelle und sieht danach nach.',
    );
    expect(
      within(group).getAllByText(/Ob das schon so ist, kann Nemo hier nicht nachsehen\./),
    ).toHaveLength(1);
    // No "Nachsehen" for an unverified read: only the A3 card has one.
    expect(within(group).getAllByRole('button', { name: 'Nachsehen' })).toHaveLength(1);
    for (const b of within(group).getAllByRole('button', { name: /^In Windows öffnen: / }))
      fireEvent.click(b);
    expect(openTool.mock.calls.map((c) => c[0]).sort()).toEqual(
      [
        'storageSettings',
        'startupApps',
        'graphicsSettings',
        'graphicsSettings',
        'appsFeatures',
        'appsFeatures',
        'privacyGeneral',
        'privacyDiagnostics',
        'notifications',
        'windowsUpdate',
      ].sort(),
    );
    // The G5 card: its steps, no result and no "Nachsehen" while the read is not verified.
    const gpu = screen.getByRole('article', { name: 'Hardwarebeschleunigte GPU-Planung' });
    expect(within(gpu).getAllByRole('listitem')).toHaveLength(3);
    expect(within(gpu).queryByRole('button', { name: 'Nachsehen' })).toBeNull();
  });

  it('A3 "Nachsehen" re-reads only the autostart list and says the result once', async () => {
    renderTab();
    const card = await screen.findByRole('article', { name: 'Autostart für alle Konten' });
    expect(card).toHaveTextContent('Dieses Programm startet für jedes Konto.');
    const startupList = vi.spyOn(disk.optimize, 'startupList');
    const reads = vi.spyOn(disk.optimize, 'reads');
    const history = vi.spyOn(disk.optimize, 'history');
    const tweaks = vi.spyOn(disk.optimize, 'tweaks');
    hooks.__tmCareMachineOff = ['machine:Druckerhelfer'];
    fireEvent.click(within(card).getByRole('button', { name: 'Nachsehen' }));
    await waitFor(() =>
      expect(within(card).getByRole('status')).toHaveTextContent(
        'Das Programm startet nicht mehr für alle Konten.',
      ),
    );
    expect(startupList).toHaveBeenCalledOnce();
    expect(reads).not.toHaveBeenCalled();
    expect(history).not.toHaveBeenCalled();
    expect(tweaks).not.toHaveBeenCalled();
    const names = within(card).getByRole('list', { name: 'Autostart für alle Konten' });
    expect(names).toHaveTextContent('Druckerhelfer');
    expect(names).toHaveTextContent('Ausgeschaltet');
  });

  it('G5 is not offered below Windows 10 2004; a verified read gets "Nachsehen" and its state', async () => {
    hooks.__tmCareBuild = 18363;
    const first = renderTab();
    await screen.findByRole('group', { name: 'Macht Windows selbst' });
    expect(screen.queryByRole('article', { name: 'Hardwarebeschleunigte GPU-Planung' })).toBeNull();
    first.unmount();
    hooks.__tmCareBuild = 26100;
    hooks.__tmCareReads = { gpuScheduling: 'on' };
    renderTab();
    const gpu = await screen.findByRole('article', { name: 'Hardwarebeschleunigte GPU-Planung' });
    fireEvent.click(within(gpu).getByRole('button', { name: 'Nachsehen' }));
    await waitFor(() =>
      expect(within(gpu).getByRole('status')).toHaveTextContent('Laut Windows: an'),
    );
  });

  it('"Nur zum Ansehen": memory integrity has no control of any kind', async () => {
    for (const state of ['notChecked', 'on', 'off', 'managed'] as const) {
      hooks.__tmCareReads = { memoryIntegrity: state };
      const view = renderTab();
      const row = await screen.findByTestId('ansehen-vbs');
      expect(row).toHaveTextContent('Speicherintegrität');
      for (const role of ['button', 'switch', 'checkbox', 'link', 'combobox', 'radio'] as const)
        expect(within(row).queryAllByRole(role)).toHaveLength(0);
      expect(row.querySelectorAll('button, a, input, select, [tabindex]')).toHaveLength(0);
      if (state === 'on')
        expect(row).toHaveTextContent('Nemo schlägt nicht vor, sie auszuschalten.');
      if (state === 'off')
        expect(row).toHaveTextContent('Aus. In Windows-Sicherheit kannst du sie einschalten.');
      if (state === 'notChecked') expect(row).toHaveTextContent('Nemo kann das nicht nachsehen.');
      view.unmount();
    }
  });

  it('memory speed only from a verified read; the driver with its date; the clock on "Nachsehen" only', async () => {
    const clock = vi.spyOn(disk.optimize, 'processorClock');
    const first = renderTab();
    await screen.findByRole('group', { name: 'Nur zum Ansehen' });
    expect(screen.queryByTestId('ansehen-ram')).toBeNull();
    expect(screen.getByTestId('ansehen-driver')).toHaveTextContent(
      'Version 32.0.15.6614 vom 12. Oktober 2026.',
    );
    const row = screen.getByTestId('ansehen-clock');
    expect(row).toHaveTextContent('„Nachsehen“ zeigt, wie schnell der Prozessor gerade taktet.');
    expect(clock).not.toHaveBeenCalled();
    fireEvent.click(within(row).getByRole('button', { name: 'Nachsehen' }));
    await waitFor(() =>
      expect(within(row).getByRole('status')).toHaveTextContent(
        /unter seinem Grundtakt.*ist das normal/,
      ),
    );
    expect(clock).toHaveBeenCalledOnce();
    first.unmount();

    hooks.__tmCareRam = { configured: 2133, rated: 3600 };
    hooks.__tmCareDriver = { version: '31.0.1', date: null };
    renderTab();
    expect(await screen.findByTestId('ansehen-ram')).toHaveTextContent(
      'Läuft mit 2.133 von 3.600 MT/s. Mehr geht nur im BIOS; das macht Nemo nicht.',
    );
    expect(screen.getByTestId('ansehen-driver')).toHaveTextContent('Version 31.0.1.');
  });
});
