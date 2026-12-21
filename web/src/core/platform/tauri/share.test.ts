// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn(async (_cmd: string): Promise<unknown> => null));
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

import { rememberAnswerKeys } from './answerKeys';
import { createShare } from './share';

describe('share service', () => {
  it('is inert outside Android', async () => {
    const s = createShare(false);
    expect(s.supported).toBe(false);
    expect(await s.takePending()).toBeUndefined();
    expect(invoke).not.toHaveBeenCalled();
  });

  it('returns a pending share once and nothing when there is none', async () => {
    const s = createShare(true);
    invoke.mockResolvedValueOnce({ title: 'Weg', text: 'https://wandern.example/weg' });
    expect(await s.takePending()).toEqual({ title: 'Weg', text: 'https://wandern.example/weg' });
    expect(invoke).toHaveBeenCalledWith('plugin:share-intent|take_pending');
    invoke.mockResolvedValueOnce(null);
    expect(await s.takePending()).toBeUndefined();
  });

  it('passes on only the known shortcut and widget targets', async () => {
    const s = createShare(true);
    invoke.mockResolvedValueOnce({ title: '', text: '', open: 'capture' });
    expect(await s.takePending()).toEqual({ title: '', text: '', open: 'capture' });
    invoke.mockResolvedValueOnce({ title: '', text: '', open: 'today' });
    expect((await s.takePending())?.open).toBe('today');
    for (const open of ['planner', 'weather', 'calendar', 'mail', 'chat'] as const) {
      invoke.mockResolvedValueOnce({ title: '', text: '', open });
      expect((await s.takePending())?.open).toBe(open);
    }
    invoke.mockResolvedValueOnce({ title: '', text: '', open: '/settings/vault' });
    expect(await s.takePending()).toEqual({ title: '', text: '' });
  });

  it('passes on only counts of files for the device exchange, never names or paths', async () => {
    const s = createShare(true);
    invoke.mockResolvedValueOnce({ title: '', text: '', files: 3, left: 1, path: '/x' });
    expect(await s.takePending()).toEqual({ title: '', text: '', files: 3, left: 1 });
    invoke.mockResolvedValueOnce({ title: '', text: '', files: 'drei', left: -2 });
    expect(await s.takePending()).toEqual({ title: '', text: '' });
    invoke.mockResolvedValueOnce({ title: '', text: '', files: 99 });
    expect((await s.takePending())?.files).toBe(20);
  });

  it('hands over a shared bank file once, its bytes and its release', async () => {
    const s = createShare(true);
    invoke.mockResolvedValueOnce({
      file: { name: 'umsaetze.csv', size: 12, path: '/data/x/files/intake/a' },
    });
    expect(await s.takePendingFile?.()).toEqual({
      name: 'umsaetze.csv',
      size: 12,
      path: '/data/x/files/intake/a',
    });
    expect(invoke).toHaveBeenLastCalledWith('plugin:share-intent|take_pending_file');
    invoke.mockResolvedValueOnce({ waiting: true });
    expect(await s.takePendingFile?.()).toBe('waiting');
    invoke.mockResolvedValueOnce({});
    expect(await s.takePendingFile?.()).toBeUndefined();
    // Refused on the phone: no path.
    invoke.mockResolvedValueOnce({ file: { name: 'auszug.pdf', size: 3 } });
    expect(await s.takePendingFile?.()).toEqual({ name: 'auszug.pdf', size: 3 });
    invoke.mockResolvedValueOnce({ data: btoa('Datum;Betrag') });
    expect(new TextDecoder().decode(await s.readFile!('/data/x/files/intake/a'))).toBe(
      'Datum;Betrag',
    );
    expect(invoke).toHaveBeenLastCalledWith('plugin:share-intent|read_file', {
      path: '/data/x/files/intake/a',
    });
    invoke.mockResolvedValueOnce(null);
    await s.releaseFile!('/data/x/files/intake/a');
    expect(invoke).toHaveBeenLastCalledWith('plugin:share-intent|release_file', {
      path: '/data/x/files/intake/a',
    });
  });

  it('hands over reminder taps with their key; unknown ids and buttons are left out', async () => {
    const key = 'planner:at:2027-01-15T1630';
    rememberAnswerKeys([[42, key, 1_800_000_000_000]]);
    const s = createShare(true);
    invoke.mockResolvedValueOnce({
      answers: [
        { id: 42, action: 'later15' },
        { id: 42, action: 'tap' },
        { id: 12345, action: 'done' },
        { id: 'x', action: 'done' },
      ],
    });
    expect(await s.takeAnswers!()).toEqual([{ key, answer: 'later15' }]);
    expect(invoke).toHaveBeenLastCalledWith('plugin:share-intent|take_answers');
    invoke.mockResolvedValueOnce(null);
    expect(await s.takeAnswers!()).toEqual([]);
  });
});
