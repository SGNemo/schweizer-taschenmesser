// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { playReminderTone, REMINDER_SOUNDS, SOUND_NOTES, toGain, type ToneDeps } from './sound';

const deps = (patch: Partial<ToneDeps> = {}): ToneDeps => ({
  visible: () => true,
  web: vi.fn(async () => true),
  native: vi.fn(async () => undefined),
  ...patch,
});

describe('the reminder tunes', () => {
  it('are short, gentle and within what the native player accepts', () => {
    expect(REMINDER_SOUNDS).toHaveLength(3);
    for (const sound of REMINDER_SOUNDS) {
      const notes = SOUND_NOTES[sound];
      expect(notes.length).toBeGreaterThan(0);
      expect(notes.length).toBeLessThanOrEqual(8);
      for (const n of notes) {
        expect(n.hz).toBeGreaterThanOrEqual(100);
        expect(n.hz).toBeLessThanOrEqual(4000);
        expect(n.gain).toBeGreaterThan(0);
        expect(n.gain).toBeLessThanOrEqual(1);
      }
      expect(Math.max(...notes.map((n) => n.atMs + n.durMs))).toBeLessThanOrEqual(1200);
    }
  });

  it('map the volume to a gentle curve', () => {
    expect(toGain(0)).toBe(0);
    expect(toGain(100)).toBe(1);
    expect(toGain(50)).toBeLessThan(0.5);
    expect(toGain(500)).toBe(1);
    expect(toGain(-5)).toBe(0);
  });

  it('rise steadily, and the default volume is not too quiet', () => {
    let last = -1;
    for (let v = 0; v <= 100; v += 5) {
      const g = toGain(v);
      expect(g).toBeGreaterThan(last);
      last = g;
    }
    // the old squared curve gave 0.16 here, which was barely audible
    expect(toGain(40)).toBeGreaterThan(0.25);
  });
});

describe('playReminderTone', () => {
  it('uses Web Audio while the window is visible and the context runs', async () => {
    const d = deps();
    expect(await playReminderTone('soft', 50, d)).toBe('web');
    expect(d.web).toHaveBeenCalledWith(SOUND_NOTES.soft, toGain(50));
    expect(d.native).not.toHaveBeenCalled();
  });

  it('hands over to the native player when the window is hidden (tray, behind a game)', async () => {
    const d = deps({ visible: () => false });
    expect(await playReminderTone('bell', 50, d)).toBe('native');
    expect(d.web).not.toHaveBeenCalled();
    expect(d.native).toHaveBeenCalledWith(SOUND_NOTES.bell, toGain(50));
  });

  it('hands over when the audio context stays suspended or fails', async () => {
    const suspended = deps({ web: vi.fn(async () => false) });
    expect(await playReminderTone('drop', 50, suspended)).toBe('native');
    const throwing = deps({
      web: vi.fn(async () => {
        throw new Error('blocked');
      }),
    });
    expect(await playReminderTone('drop', 50, throwing)).toBe('native');
  });

  it('is silent without a native player and never throws', async () => {
    expect(
      await playReminderTone('soft', 50, deps({ visible: () => false, native: undefined })),
    ).toBe('none');
    const failing = deps({
      visible: () => false,
      native: vi.fn(async () => {
        throw new Error('x');
      }),
    });
    expect(await playReminderTone('soft', 50, failing)).toBe('none');
  });

  it('plays nothing at volume zero', async () => {
    const d = deps();
    expect(await playReminderTone('soft', 0, d)).toBe('none');
    expect(d.web).not.toHaveBeenCalled();
    expect(d.native).not.toHaveBeenCalled();
  });
});

/** A recording stand-in for the browser's audio graph (jsdom has none). */
function fakeAudio(state: 'running' | 'suspended' = 'running') {
  const oscillators: { hz: number; started: number[]; stopped: number[] }[] = [];
  const gains: {
    set: [number, number][];
    linear: [number, number][];
    curve: { values: number[]; at: number; dur: number }[];
  }[] = [];
  class FakeContext {
    state = state;
    currentTime = 0;
    destination = {};
    resume = vi.fn(async () => undefined);
    createOscillator() {
      const o = { hz: 0, started: [] as number[], stopped: [] as number[] };
      oscillators.push(o);
      return {
        frequency: {
          set value(v: number) {
            o.hz = v;
          },
        },
        connect: (n: unknown) => n,
        start: (t: number) => o.started.push(t),
        stop: (t: number) => o.stopped.push(t),
      };
    }
    createGain() {
      const g = {
        set: [] as [number, number][],
        linear: [] as [number, number][],
        curve: [] as { values: number[]; at: number; dur: number }[],
      };
      gains.push(g);
      return {
        gain: {
          setValueAtTime: (v: number, t: number) => g.set.push([v, t]),
          linearRampToValueAtTime: (v: number, t: number) => g.linear.push([v, t]),
          setValueCurveAtTime: (values: ArrayLike<number>, at: number, dur: number) =>
            g.curve.push({ values: Array.from(values), at, dur }),
        },
        connect: (n: unknown) => n,
      };
    }
  }
  vi.stubGlobal('AudioContext', FakeContext);
  Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
  return { oscillators, gains };
}

/** The real Web Audio player (the default deps) on a fresh module, so its shared context is new. */
async function freshPlayer() {
  vi.resetModules();
  vi.doMock('@/core/platform', () => ({ getPlatform: () => ({ desktop: {} }) }));
  return import('./sound');
}

describe('the Web Audio player (default deps)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.doUnmock('@/core/platform');
  });

  it('is clearly audible at the default volume (the old peak was about 0.096)', async () => {
    const audio = fakeAudio();
    const sound = await freshPlayer();
    await sound.playReminderTone('soft', 40);
    const peak = Math.max(...audio.gains.map((g) => g.linear[0]![0]));
    expect(peak).toBeGreaterThan(0.15);
    expect(peak).toBeLessThan(0.5);
  });

  it('holds the level for most of a note instead of decaying at once', async () => {
    const audio = fakeAudio();
    const sound = await freshPlayer();
    await sound.playReminderTone('bell', 40);
    const note = sound.SOUND_NOTES.bell[0]!;
    const g = audio.gains[0]!;
    const peak = g.linear[0]![0];
    const holdUntil = g.set.at(-1)!;
    expect(holdUntil[0]).toBe(peak);
    expect(holdUntil[1]).toBeGreaterThanOrEqual((note.durMs / 1000) * 0.4);
    const fade = g.curve[0]!;
    expect(fade.at).toBeCloseTo(holdUntil[1]);
    expect(fade.at + fade.dur).toBeCloseTo(note.durMs / 1000);
  });

  it('fades like the native player: a quarter of the peak at the middle of the fade', async () => {
    const audio = fakeAudio();
    const sound = await freshPlayer();
    await sound.playReminderTone('bell', 40);
    const g = audio.gains[0]!;
    const peak = g.linear[0]![0];
    const { values } = g.curve[0]!;
    expect(values[0]).toBeCloseTo(peak);
    // (1 - 0.5)^2 = 0.25, as in tone.rs; the curve has an even number of points, so average the two
    // points around the middle only for the tolerance
    const mid = (values[15]! + values[16]!) / 2;
    expect(mid / peak).toBeCloseTo(0.25, 2);
    expect(values.at(-1)).toBeLessThan(peak * 0.01);
  });

  it('never exceeds full scale, even for the stacked bell at full volume', async () => {
    const audio = fakeAudio();
    const sound = await freshPlayer();
    await sound.playReminderTone('bell', 100);
    const total = audio.gains.reduce((sum, g) => sum + g.linear[0]![0], 0);
    expect(total).toBeLessThan(1);
  });

  it('stays silent and plays nothing at volume zero', async () => {
    const audio = fakeAudio();
    const sound = await freshPlayer();
    expect(await sound.playReminderTone('soft', 0)).toBe('none');
    expect(audio.oscillators).toHaveLength(0);
  });
});
