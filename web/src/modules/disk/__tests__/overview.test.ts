import { describe, expect, it } from 'vitest';
import { createFakeSystem } from '@/core/platform/fakeSystem';
import type { DriveInfo } from '@/core/platform/disk';
import type { StartupItem } from '@/core/platform/optimize';
import { glanceTiles, type GlanceInput } from '../components/QuickOverview';
import { specText, specTiles } from '../components/SystemTab';

const GB = 1024 ** 3;

const drive = (root: string, totalGb: number, freeGb: number, isSystem = false): DriveInfo =>
  ({ root, totalBytes: totalGb * GB, freeBytes: freeGb * GB, isSystem }) as DriveInfo;

const item = (id: string, enabled: boolean, scope: 'user' | 'machine' = 'user'): StartupItem =>
  ({
    id,
    name: id,
    command: id,
    program: id,
    scope,
    source: 'run',
    enabled,
    switchable: true,
  }) as StartupItem;

const input = (over: Partial<GlanceInput> = {}): GlanceInput => ({
  drives: null,
  startup: null,
  tidy: { phase: 'idle', bytes: 0, count: 0 },
  battery: null,
  ...over,
});

describe('overview row (D1)', () => {
  it('shows only the tiles it has a reading for, tidy always', () => {
    expect(glanceTiles(input()).map((t) => t.id)).toEqual(['tidy']);
    const all = glanceTiles(
      input({
        drives: [drive('C:\\', 500, 100, true)],
        startup: [],
        battery: { percent: 64, charging: true, pluggedIn: true },
      }),
    );
    expect(all.map((t) => t.id)).toEqual(['storage', 'autostart', 'tidy', 'battery']);
    expect(all.map((t) => t.jump)).toEqual(['drives', 'startup', 'tidy', 'system']);
  });

  it('says the tightest drive in words; the ring is the system drive', () => {
    const [storage] = glanceTiles(
      input({ drives: [drive('C:\\', 500, 250, true), drive('E:\\', 1000, 20)] }),
    );
    expect(storage).toMatchObject({ word: 'Fast voll', ring: 50, attention: true });
    const [calm] = glanceTiles(input({ drives: [drive('C:\\', 500, 300, true)] }));
    expect(calm).toMatchObject({ word: 'Genug frei', attention: false });
  });

  it('counts the own enabled autostart entries, as the Befund does', () => {
    const tiles = glanceTiles(
      input({
        startup: [item('a', true), item('b', true), item('c', false), item('d', true, 'machine')],
      }),
    );
    expect(tiles[0]).toMatchObject({ id: 'autostart', word: '2 Programme' });
    expect(glanceTiles(input({ startup: [] }))[0]!.word).toBe('Nichts startet mit');
  });

  it('words the tidy state and the battery without a ring when the charge is unknown', () => {
    const found = glanceTiles(input({ tidy: { phase: 'done', bytes: 2 * GB, count: 3 } }));
    expect(found[0]!.word).toBe('2 GB können weg');
    expect(glanceTiles(input({ tidy: { phase: 'done', bytes: 0, count: 0 } }))[0]!.word).toBe(
      'Nichts zu tun',
    );
    const battery = glanceTiles(
      input({ battery: { percent: null, charging: false, pluggedIn: false } }),
    ).at(-1)!;
    expect(battery).toMatchObject({ id: 'battery', word: 'Im Akkubetrieb' });
    expect(battery.ring).toBeUndefined();
  });
});

describe('"Dieser Computer" as tiles (D1)', () => {
  it('keeps every fact of the former table and copies them as text', async () => {
    const info = await createFakeSystem().info();
    const tiles = specTiles(info);
    expect(tiles.map((t) => t.id)).toEqual(['cpu', 'memory', 'board', 'display', 'audio', 'os']);
    const text = specText(tiles);
    expect(text).toContain('Prozessor: Beispiel-Prozessor 3000 · 8 Kerne, 16 Threads');
    expect(text).toContain('Mainboard: Beispiel Mainboard B650 · Beispiel BIOS F31');
    expect(text).toContain('2 × 8,0 GB DDR5 · 6000 MHz');
    expect(text).toContain('2560 × 1440, 144 Hz (Hauptbildschirm)');
    expect(text).toContain('Läuft seit 3 Tagen, 5 Std');
    expect(text.split('\n')).toHaveLength(tiles.length);
  });

  it('names a BIOS value that does not say so itself', async () => {
    const info = await createFakeSystem().info();
    const tiles = specTiles({ ...info, hardware: { ...info.hardware, bios: 'AMI 1.20' } });
    expect(tiles.find((t) => t.id === 'board')!.lines).toEqual([
      'Beispiel Mainboard B650 · BIOS AMI 1.20',
    ]);
  });

  it('leaves out a tile without a value', async () => {
    const info = await createFakeSystem().info();
    const bare = {
      ...info,
      hardware: { ...info.hardware, board: null, bios: null, audioOutput: null, audioInput: null },
    };
    expect(specTiles(bare).map((t) => t.id)).not.toContain('board');
    expect(specTiles(bare).map((t) => t.id)).not.toContain('audio');
  });
});
