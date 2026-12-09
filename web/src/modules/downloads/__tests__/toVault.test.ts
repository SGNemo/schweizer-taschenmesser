import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '@/core/events';
import type { DownloadJob } from '@/core/platform/downloads';
import { useUiStore } from '@/stores/ui';
import { tDownloads } from '@/strings.downloads';

const states = vi.hoisted(() => ({ vault: true }));
vi.mock('@/core/modules/activation', () => ({
  loadModuleStates: async () => ({ vault: states.vault }),
}));
const offer = vi.hoisted(() => vi.fn());
vi.mock('@/core/modules/offerEnable', () => ({ offerEnableModule: offer }));

import { fileToVault, jobCanFile, refusalWords } from '../lib/toVault';

const job = (over: Partial<DownloadJob>): DownloadJob => ({
  id: 1,
  url: 'https://example.org/a',
  fileName: 'a.pdf',
  dir: 'd',
  state: 'done',
  done: 4 * 1024 * 1024,
  total: 4 * 1024 * 1024,
  limitBps: 0,
  speedBps: 0,
  error: null,
  sha256: null,
  expectedHash: null,
  hashCheck: null,
  ...over,
});

let toast: ReturnType<typeof vi.fn>;
beforeEach(() => {
  states.vault = true;
  offer.mockClear();
  toast = vi.fn();
  vi.spyOn(useUiStore, 'getState').mockReturnValue({ toast } as never);
});
afterEach(() => {
  bus.clear();
  vi.restoreAllMocks();
});

describe('fileToVault', () => {
  it('hands the file over and goes to the dialog once the documents answer ok', async () => {
    const seen: { title: string; file: File }[] = [];
    bus.on('document.requested', (r) => {
      seen.push({ title: r.title, file: r.file });
      r.reply('ok');
    });
    const navigate = vi.fn();
    await fileToVault('Rechnung März.pdf', async () => new Blob(['x']), navigate);
    expect(navigate).toHaveBeenCalledWith('/vault?incoming=1');
    expect(seen[0]!.title).toBe('Rechnung März');
    expect(seen[0]!.file.name).toBe('Rechnung März.pdf');
    expect(seen[0]!.file.type).toBe('application/pdf');
    expect(toast).not.toHaveBeenCalled();
  });

  it.each([
    ['too-large', tDownloads.toVault.failed.tooLarge('10 MB')],
    ['gone', tDownloads.toVault.failed.gone],
    ['busy-controlled', tDownloads.toVault.failed.busy],
    ['other', tDownloads.toVault.failed.notReadable],
  ])('says a refused read (%s) and emits nothing', async (code, words) => {
    const heard = vi.fn();
    bus.on('document.requested', heard);
    const navigate = vi.fn();
    await fileToVault(
      'a.pdf',
      async () => {
        throw new Error(code);
      },
      navigate,
    );
    expect(toast).toHaveBeenCalledWith(words);
    expect(heard).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
  });

  it('says so when the documents refuse the size', async () => {
    bus.on('document.requested', (r) => r.reply('too-large'));
    const navigate = vi.fn();
    await fileToVault('a.pdf', async () => new Blob(['x']), navigate);
    expect(toast).toHaveBeenCalledWith(tDownloads.toVault.failed.tooLarge('10 MB'));
    expect(navigate).not.toHaveBeenCalled();
  });

  it('offers to switch the documents on and reads only after that', async () => {
    states.vault = false;
    const read = vi.fn(async () => new Blob(['x']));
    await fileToVault('a.pdf', read, vi.fn());
    expect(offer).toHaveBeenCalledWith(
      'vault',
      tDownloads.toVault.needModule,
      expect.any(Function),
    );
    expect(read).not.toHaveBeenCalled();
    bus.on('document.requested', (r) => r.reply('ok'));
    const navigate = vi.fn();
    await fileToVault('a.pdf', read, navigate);
    expect(read).not.toHaveBeenCalled();
    const then = offer.mock.calls[0]![2] as () => Promise<void>;
    await then();
    expect(read).toHaveBeenCalledTimes(1);
  });

  it('says so when nobody answers, without offering to switch on again (no loop)', async () => {
    const navigate = vi.fn();
    await fileToVault('a.pdf', async () => new Blob(['x']), navigate);
    expect(offer).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(tDownloads.toVault.failed.noAnswer);
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ignores a second click while the first file is still read', async () => {
    bus.on('document.requested', (r) => r.reply('ok'));
    let release: (b: Blob) => void = () => undefined;
    const slow = vi.fn(() => new Promise<Blob>((r) => (release = r)));
    const navigate = vi.fn();
    const first = fileToVault('a.pdf', slow, navigate);
    await vi.waitFor(() => expect(slow).toHaveBeenCalledTimes(1));
    await fileToVault('a.pdf', slow, navigate);
    expect(slow).toHaveBeenCalledTimes(1);
    release(new Blob(['x']));
    await first;
    expect(navigate).toHaveBeenCalledTimes(1);
  });
});

describe('jobCanFile', () => {
  it('is true only for a done, plain file within 10 MB', () => {
    expect(jobCanFile(job({}))).toBe(true);
    expect(jobCanFile(job({ state: 'running' }))).toBe(false);
    expect(jobCanFile(job({ fileName: 'a.exe' }))).toBe(false);
    expect(jobCanFile(job({ total: 11 * 1024 * 1024, done: 11 * 1024 * 1024 }))).toBe(false);
  });
});

describe('refusalWords', () => {
  it('names the reason, or null when it goes', () => {
    expect(refusalWords('a.exe', 1)).toBe(tDownloads.toVault.notPlain);
    expect(refusalWords('a.pdf', 11 * 1024 * 1024)).toBe(tDownloads.toVault.tooLarge('10 MB'));
    expect(refusalWords('a.pdf', 1)).toBeNull();
  });
});
