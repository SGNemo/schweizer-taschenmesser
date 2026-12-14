// @vitest-environment jsdom
/**
 * Package 4b, the ways in: a shared file and a folder file become the same line as a drop – quiet, marked, nothing
 * written before "Übernehmen"; the Android copy is released once the line is answered; the folder watch runs only
 * with a folder, records what lies there when chosen, and sees a file rewritten in place as new.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { offerSharedBankFile, resetSharedBankFiles } from '@/core/handoff/bankFile';
import type { BankFolderFile, BankFolderService } from '@/core/platform/types';
import { setNow } from '@/core/time/now';
import { accountRepo, transactionRepo } from '../repo';
import {
  SEEN_KEY,
  chooseFolder,
  forgetFolder,
  look,
  resetFolderWatch,
  startFolderWatch,
  useBankFolder,
  watching,
} from '../intake/folderWatch';
import { addBankFile, advance, dismissLine, takeLine } from '../intake/line';
import { useImportLines } from '../intake/lineStore';
import { showPwaRefusal, startSharedIntake, takePwaShare } from '../intake/shared';

// Invented data; generic bank CSV.
const CSV = [
  'Buchungstag;Betrag;Beguenstigter;Verwendungszweck',
  '12.11.2026;-12,90;Bäckerei Beispiel;Karte',
  '11.11.2026;-16,99;Buchladen Seitenweise;Einkauf',
].join('\n');
const bytesOf = (text: string) => new TextEncoder().encode(text);
const bufferOf = (text: string) => bytesOf(text).buffer as ArrayBuffer;

let giro: string;
beforeEach(async () => {
  setNow(() => new Date(2026, 10, 12, 10, 0).getTime());
  for (const c of ['account', 'category', 'transaction']) await db.table(`finance_${c}`).clear();
  await db.table('_imports').clear();
  await db.table('_meta').clear();
  useImportLines.setState({ files: [], say: '', focus: undefined });
  useBankFolder.setState({ folder: undefined, gone: false });
  giro = (await accountRepo.create({ name: 'Girokonto', openingBalanceMinor: 0, order: 0 })).id;
});
afterEach(() => {
  resetFolderWatch();
  resetSharedBankFiles();
  setNow();
});

const lines = () => useImportLines.getState().files;
/** Waits for the account question; until the user answers it a line that came by itself has not taken the focus. */
const waitLine = async (quiet = true) => {
  await vi.waitFor(() => expect(lines()[0]?.state.kind).toBe('account'));
  if (quiet) {
    expect(useImportLines.getState().focus).toBeUndefined();
    expect(useImportLines.getState().say).toBe('');
  }
  await advance(lines()[0]!.id, giro);
  expect(lines()[0]?.state.kind).toBe('ready');
};

describe('shared files (Android, PWA)', () => {
  it('a shared file is a quiet line marked „geteilt“; nothing is written before "Übernehmen"; then its copy goes', async () => {
    const release = vi.fn();
    const read = vi.fn(async () => bufferOf(CSV));
    const off = startSharedIntake();
    offerSharedBankFile({ name: 'umsaetze.csv', size: CSV.length, read, release });
    await waitLine();
    const line = lines()[0]!;
    expect(line.source).toBe('share');
    expect(await transactionRepo.active().count()).toBe(0);
    expect(release).not.toHaveBeenCalled();
    await takeLine(line.id);
    expect(await transactionRepo.active().count()).toBe(2);
    expect(release).toHaveBeenCalledTimes(1);
    off();
  });

  it('"Nicht übernehmen" writes nothing and releases the copy', async () => {
    const release = vi.fn();
    const off = startSharedIntake();
    offerSharedBankFile({
      name: 'a.csv',
      size: CSV.length,
      read: async () => bufferOf(CSV),
      release,
    });
    await waitLine();
    dismissLine(lines()[0]!.id);
    expect(release).toHaveBeenCalledTimes(1);
    expect(await transactionRepo.active().count()).toBe(0);
    off();
  });

  it('a too large or foreign file: only the sentence, nothing read, the copy released', async () => {
    const read = vi.fn(async () => bufferOf(CSV));
    const release = vi.fn();
    const off = startSharedIntake();
    offerSharedBankFile({ name: 'auszug.pdf', size: 10, read, release });
    await vi.waitFor(() =>
      expect(lines()[0]?.state).toEqual({ kind: 'refused', reason: 'unknown' }),
    );
    offerSharedBankFile({ name: 'gross.csv', size: 6 * 1024 * 1024, read, release });
    // A line that came by itself closes nothing: both refusals stay to be read.
    await vi.waitFor(() =>
      expect(lines().map((f) => f.state)).toEqual([
        { kind: 'refused', reason: 'unknown' },
        { kind: 'refused', reason: 'tooLarge' },
      ]),
    );
    expect(read).not.toHaveBeenCalled();
    expect(release).toHaveBeenCalledTimes(2);
    off();
  });

  it('the PWA page fetches its file once; a lost one is no line', async () => {
    const fetcher = vi.fn(async (url: RequestInfo | URL) =>
      String(url).endsWith('token-ok-1')
        ? new Response(CSV, { headers: { 'X-File-Name': encodeURIComponent('umsätze.csv') } })
        : new Response(null, { status: 404 }),
    ) as unknown as typeof fetch;
    await takePwaShare('token-lost', fetcher);
    expect(lines()).toHaveLength(0);
    await takePwaShare('token-ok-1', fetcher);
    await waitLine();
    expect(lines()[0]).toMatchObject({ name: 'umsätze.csv', source: 'pwa' });
    expect(await transactionRepo.active().count()).toBe(0);
    // A token of another shape is never fetched.
    await takePwaShare('../../x', fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it('a refusal from the service worker is only the sentence', async () => {
    await showPwaRefusal('tooLarge');
    await showPwaRefusal('nonsense');
    expect(lines().map((f) => f.state)).toEqual([{ kind: 'refused', reason: 'tooLarge' }]);
  });

  it('a pick or drop still takes the focus (4a unchanged)', async () => {
    await addBankFile(new File([CSV], 'umsaetze.csv'), { refuseAsLine: true });
    expect(useImportLines.getState().focus).toBe(lines()[0]!.id);
    expect(lines()[0]!.source).toBeUndefined();
  });

  it("a shared line never closes the user's own finished line", async () => {
    await addBankFile(new File(['x'], 'auszug.pdf'), { refuseAsLine: true });
    const own = lines()[0]!.id;
    await showPwaRefusal('unknown');
    expect(lines().map((f) => f.id)).toContain(own);
    expect(lines()).toHaveLength(2);
  });
});

/** A folder in memory, as the desktop service sees it. */
function fakeFolder(files: Record<string, { text: string; modified: number }>) {
  let chosen = false;
  const list = (): BankFolderFile[] =>
    Object.entries(files).map(([name, f]) => ({
      name,
      size: bytesOf(f.text).length,
      modified: f.modified,
    }));
  const service: BankFolderService = {
    supported: true,
    choose: vi.fn(async () => {
      chosen = true;
      return 'set' as const;
    }),
    forget: vi.fn(async () => {
      chosen = false;
    }),
    list: vi.fn(async () =>
      chosen ? { folder: '/home/beispiel/Bank', gone: false, files: list() } : null,
    ),
    read: vi.fn(async (name: string) => bytesOf(files[name]!.text)),
  };
  return { service, files, choose: () => (chosen = true) };
}

const fakeWindow = () => {
  const timers: (() => void)[] = [];
  return {
    timers,
    win: {
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      setInterval: vi.fn((fn: () => void) => timers.push(fn)) as unknown as Window['setInterval'],
      clearInterval: vi.fn(),
    },
  };
};

describe('watched folder (desktop)', () => {
  it('off by default: no folder, no timer, nothing read', async () => {
    const { service } = fakeFolder({ 'a.csv': { text: CSV, modified: 1 } });
    const { win } = fakeWindow();
    startFolderWatch({ folder: service, win });
    await look();
    expect(watching()).toBe(false);
    expect(useBankFolder.getState().folder).toBeNull();
    expect(service.read).not.toHaveBeenCalled();
  });

  it('without the desktop service nothing starts', () => {
    const { win } = fakeWindow();
    startFolderWatch({ folder: undefined, win });
    expect(win.addEventListener).not.toHaveBeenCalled();
  });

  it('files already there when chosen are not read; a new one becomes a quiet line; nothing written before "Übernehmen"', async () => {
    const f = fakeFolder({ 'alt.csv': { text: CSV, modified: 1 } });
    const { win } = fakeWindow();
    startFolderWatch({ folder: f.service, win });
    await look();
    expect(await chooseFolder()).toBe('set');
    expect(watching()).toBe(true);
    await look();
    expect(f.service.read).not.toHaveBeenCalled();
    expect(lines()).toHaveLength(0);

    f.files['neu.csv'] = { text: `${CSV}\n10.11.2026;-3,50;Kiosk;Zeitung`, modified: 5 };
    await look();
    await waitLine();
    expect(lines()[0]).toMatchObject({ name: 'neu.csv', source: 'folder' });
    expect(await transactionRepo.active().count()).toBe(0);
    // Seen once: a second look offers nothing more.
    await look();
    expect(lines()).toHaveLength(1);
    expect(f.service.read).toHaveBeenCalledTimes(1);
    await takeLine(lines()[0]!.id);
    expect(await transactionRepo.active().count()).toBe(3);
  });

  it('seen once answered, by name + size + modified time: the same file rewritten in place is new', async () => {
    const f = fakeFolder({ 'konto.csv': { text: CSV, modified: 1 } });
    f.choose();
    const { win } = fakeWindow();
    startFolderWatch({ folder: f.service, win });
    await look();
    await waitLine();
    // Offered once while its line waits; recorded only when it is answered.
    await look();
    expect(f.service.read).toHaveBeenCalledTimes(1);
    expect(await getMeta<string[]>(SEEN_KEY)).toBeUndefined();
    await takeLine(lines()[0]!.id);
    await vi.waitFor(async () => expect(await getMeta<string[]>(SEEN_KEY)).toHaveLength(1));
    f.files['konto.csv'] = { text: `${CSV}\n10.11.2026;-3,50;Kiosk;Zeitung`, modified: 2 };
    await look();
    expect(f.service.read).toHaveBeenCalledTimes(2);
  });

  it('over 5 MB says so at once (also two files in one look); a vanished file is no line', async () => {
    const big = 'x'.repeat(5 * 1024 * 1024 + 1);
    const f = fakeFolder({
      'gross.csv': { text: big, modified: 1 },
      'weg.csv': { text: CSV, modified: 2 },
    });
    f.choose();
    // Rust rejects with the plain word.
    vi.mocked(f.service.read).mockImplementation(() => Promise.reject('notAllowed'));
    const { win } = fakeWindow();
    startFolderWatch({ folder: f.service, win });
    await look();
    await vi.waitFor(() => expect(f.service.read).toHaveBeenCalledTimes(1));
    await vi.waitFor(() =>
      expect(lines().map((l) => l.state)).toEqual([{ kind: 'refused', reason: 'tooLarge' }]),
    );
    // Neither is read again in this run; only the answered refusal is recorded as seen.
    await look();
    expect(f.service.read).toHaveBeenCalledTimes(1);
    dismissLine(lines()[0]!.id);
    await vi.waitFor(async () => expect(await getMeta<string[]>(SEEN_KEY)).toHaveLength(1));
  });

  it('the third failed read says "Das hat nicht geklappt." and is not recorded as seen', async () => {
    const f = fakeFolder({ 'neu.csv': { text: CSV, modified: 1 } });
    f.choose();
    vi.mocked(f.service.read).mockImplementation(() => Promise.reject('io'));
    const { win } = fakeWindow();
    startFolderWatch({ folder: f.service, win });
    for (let n = 1; n <= 3; n++) {
      await look();
      await vi.waitFor(() => expect(f.service.read).toHaveBeenCalledTimes(n));
    }
    await vi.waitFor(() =>
      expect(lines().map((l) => l.state)).toEqual([{ kind: 'refused', reason: 'failed' }]),
    );
    dismissLine(lines()[0]!.id);
    await look();
    expect(f.service.read).toHaveBeenCalledTimes(3);
    expect(await getMeta<string[]>(SEEN_KEY)).toBeUndefined();
  });

  it('a read that failed (the bank app still writing) is tried again at the next look, without a line', async () => {
    const f = fakeFolder({ 'neu.csv': { text: CSV, modified: 1 } });
    f.choose();
    vi.mocked(f.service.read).mockRejectedValueOnce('io');
    const { win } = fakeWindow();
    startFolderWatch({ folder: f.service, win });
    await look();
    await vi.waitFor(() => expect(f.service.read).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(lines()).toHaveLength(0));
    await look();
    await waitLine();
    expect(f.service.read).toHaveBeenCalledTimes(2);
  });

  it('the focus the closing folder dialog gives back reads nothing that was already there', async () => {
    const f = fakeFolder({ 'alt.csv': { text: CSV, modified: 1 } });
    let answer: (() => void) | undefined;
    vi.mocked(f.service.choose).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = () => {
            f.choose();
            resolve('set');
          };
        }),
    );
    const { win } = fakeWindow();
    startFolderWatch({ folder: f.service, win });
    await look();
    const choosing = chooseFolder();
    await vi.waitFor(() => expect(answer).toBeDefined());
    answer!();
    // The window gets its focus back while "Ordner wählen" still records what lies there.
    const focusLook = look();
    expect(await choosing).toBe('set');
    await focusLook;
    expect(f.service.read).not.toHaveBeenCalled();
    expect(lines()).toHaveLength(0);
  });

  it('a gone folder stops the watch; "Ordner nicht mehr beobachten" stops it at once', async () => {
    const f = fakeFolder({});
    f.choose();
    const { win } = fakeWindow();
    startFolderWatch({ folder: f.service, win });
    await look();
    expect(watching()).toBe(true);
    await forgetFolder();
    expect(watching()).toBe(false);
    expect(useBankFolder.getState().folder).toBeNull();
    expect(f.service.forget).toHaveBeenCalled();

    f.choose();
    vi.mocked(f.service.list).mockResolvedValueOnce({ folder: '/x', gone: true, files: [] });
    await look();
    expect(useBankFolder.getState()).toEqual({ folder: '/x', gone: true });
    expect(watching()).toBe(false);
  });
});
