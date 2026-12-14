// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel, type FakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { LOCAL_MODELS, type CatalogueModel } from './catalogue';
import { writeLocalPrefs } from './prefs';
import {
  ensureLoaded,
  localModelActive,
  localStageReady,
  useLocalModel,
  withLocalModel,
} from './state';

const pin = (m: CatalogueModel): CatalogueModel & { sha256: string } => ({
  ...m,
  revision: 'a'.repeat(40),
  sha256: 'b'.repeat(64),
});
const A = pin(LOCAL_MODELS[0]!);
const B = pin(LOCAL_MODELS[1]!);

let fake: FakeLocalModel;
async function install(options: Parameters<typeof createFakeLocalModel>[0] = {}) {
  fake = createFakeLocalModel(options);
  setPlatform({ ...createWebPlatform(), localModel: fake });
  await useLocalModel.getState().refresh();
}

beforeEach(() => {
  localStorage.clear();
  writeLocalPrefs({ file: A.file, first: true, autoLoad: true, gpu: true });
  useLocalModel.setState({
    status: undefined,
    busy: undefined,
    progress: undefined,
    downloadFile: undefined,
    error: undefined,
  });
});
afterEach(() => setPlatform(undefined));

describe('download pause and resume', () => {
  it('keeps the part on pause without an error, resume finishes it', async () => {
    await install({ stepMs: 5 });
    const running = useLocalModel.getState().download(A);
    await new Promise((r) => setTimeout(r, 8));
    useLocalModel.getState().pauseDownload();
    await running;
    const paused = useLocalModel.getState();
    expect(paused.error).toBeUndefined();
    expect(paused.busy).toBeUndefined();
    expect(paused.status?.partials?.map((p) => p.file)).toEqual([A.file]);
    expect(paused.status?.models).toEqual([]);

    await useLocalModel.getState().download(A);
    const done = useLocalModel.getState();
    expect(done.error).toBeUndefined();
    expect(done.status?.partials).toEqual([]);
    expect(done.status?.models.map((m) => m.file)).toEqual([A.file]);
  });

  it('a cancel that is not a pause reports the error', async () => {
    await install({ stepMs: 5 });
    const running = useLocalModel.getState().download(A);
    await new Promise((r) => setTimeout(r, 8));
    useLocalModel.getState().cancelDownload();
    await running;
    expect(useLocalModel.getState().error).toBe('cancelled');
  });

  it('discardPartial removes the part', async () => {
    await install({ stepMs: 5 });
    const running = useLocalModel.getState().download(A);
    await new Promise((r) => setTimeout(r, 8));
    useLocalModel.getState().pauseDownload();
    await running;
    expect(useLocalModel.getState().status?.partials).toHaveLength(1);
    await useLocalModel.getState().discardPartial(A.file);
    expect(useLocalModel.getState().status?.partials).toEqual([]);
  });

  it('ends with no-space when the volume is too small', async () => {
    await install({ freeBytes: 1024 ** 3 });
    await useLocalModel.getState().download(A);
    const s = useLocalModel.getState();
    expect(s.error).toBe('no-space');
    expect(s.busy).toBeUndefined();
    expect(s.status?.models).toEqual([]);
  });
});

describe('busy across a download and a load', () => {
  it('shows the load once a download ends while the load still runs', async () => {
    await install({ stepMs: 5, models: [{ file: A.file, bytes: A.bytes }] });
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const realLoad = fake.load.bind(fake);
    fake.load = async (file, opts) => {
      await gate;
      return realLoad(file, opts);
    };
    const downloading = useLocalModel.getState().download(B);
    const loading = useLocalModel.getState().load(A.file);
    expect(useLocalModel.getState().busy).toBe('download');
    await downloading;
    expect(useLocalModel.getState().busy).toBe('load');
    release();
    expect(await loading).toBe(true);
    expect(useLocalModel.getState().busy).toBeUndefined();
  });
});

describe('ensureLoaded', () => {
  it('loads another file than the one that is loaded', async () => {
    await install({
      models: [
        { file: A.file, bytes: A.bytes },
        { file: B.file, bytes: B.bytes },
      ],
    });
    expect(await ensureLoaded(A.file)).toBe(true);
    expect((await fake.status()).loaded?.file).toBe(A.file);
    expect(await ensureLoaded(B.file)).toBe(true);
    expect((await fake.status()).loaded?.file).toBe(B.file);
  });

  it('withLocalModel keeps its own model loaded for the whole section', async () => {
    await install({
      models: [
        { file: A.file, bytes: A.bytes },
        { file: B.file, bytes: B.bytes },
      ],
    });
    const section = (file: string) =>
      withLocalModel(file, async () => {
        await new Promise((r) => setTimeout(r, 10));
        return (await fake.status()).loaded?.file;
      });
    const [seenA, seenB] = await Promise.all([section(A.file), section(B.file)]);
    expect(seenA).toBe(A.file);
    expect(seenB).toBe(B.file);
  });

  it('withLocalModel with force loads even with "Automatisch laden" off', async () => {
    await install({ models: [{ file: A.file, bytes: A.bytes }] });
    writeLocalPrefs({ file: A.file, first: true, autoLoad: false, gpu: true });
    expect(await withLocalModel(A.file, async () => 'plain')).toBeUndefined();
    expect(await withLocalModel(A.file, async () => 'forced', undefined, true)).toBe('forced');
  });

  it('withLocalModel loads nothing for a section cancelled while it waited', async () => {
    await install({
      models: [
        { file: A.file, bytes: A.bytes },
        { file: B.file, bytes: B.bytes },
      ],
    });
    const stop = new AbortController();
    const first = withLocalModel(A.file, async () => {
      stop.abort();
      return 'a';
    });
    let ran = false;
    const second = withLocalModel(
      B.file,
      async () => {
        ran = true;
        return 'b';
      },
      stop.signal,
    );
    expect(await first).toBe('a');
    expect(await second).toBeUndefined();
    expect(ran).toBe(false);
    expect((await fake.status()).loaded?.file).toBe(A.file);
  });
});

describe('the phone: chat only', () => {
  it('never serves the entry stage on Android, the same model does on the desktop', async () => {
    fake = createFakeLocalModel({ models: [{ file: A.file, bytes: A.bytes }] });
    setPlatform({ ...createWebPlatform(), kind: 'desktop', localModel: fake });
    await useLocalModel.getState().refresh();
    expect(localStageReady()).toBe(true);
    expect(localModelActive()).toBe(true);

    setPlatform({ ...createWebPlatform(), kind: 'android', localModel: fake });
    expect(localStageReady()).toBe(false);
    expect(localModelActive()).toBe(false);
  });
});
