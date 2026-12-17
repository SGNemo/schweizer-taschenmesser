// @vitest-environment jsdom
import type * as TauriCore from '@tauri-apps/api/core';
import type { InvokeArgs } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getVersion: vi.fn(async () => '1.2.3'),
  writeText: vi.fn(async (_t: string) => undefined),
  writeSecret: vi.fn(async (_t: string) => undefined),
  createChannel: vi.fn(async (_c: unknown) => undefined),
  readText: vi.fn(async () => 'clip'),
  clear: vi.fn(async () => undefined),
  save: vi.fn(async (_o: unknown): Promise<string | null> => '/tmp/out.json'),
  writeFile: vi.fn(async (_p: string, _d: Uint8Array, _o?: unknown) => undefined),
  mkdir: vi.fn(async (_p: string, _o?: unknown) => undefined),
  readDir: vi.fn(async (_p: string, _o?: unknown) => [] as { name: string; isFile: boolean }[]),
  remove: vi.fn(async (_p: string, _o?: unknown) => undefined),
  nativeFetch: vi.fn(async (_i: unknown, _init?: unknown) => new Response('native')),
  isPermissionGranted: vi.fn(async () => false),
  requestPermission: vi.fn(async () => 'granted' as string),
  sendNotification: vi.fn(),
  pending: vi.fn(async () => [] as { id: number }[]),
  cancel: vi.fn(async (_ids: number[]) => undefined),
  registerActionTypes: vi.fn(async (_types: unknown) => undefined),
  openUrl: vi.fn(async (_u: string) => undefined),
  invoke: vi.fn(async (_cmd: string, _args?: unknown): Promise<unknown> => undefined),
}));

vi.mock('@tauri-apps/api/app', () => ({ getVersion: mocks.getVersion }));
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({
  writeText: mocks.writeText,
  writeSecret: mocks.writeSecret,
  readText: mocks.readText,
  clear: mocks.clear,
}));
vi.mock('@tauri-apps/plugin-dialog', () => ({ save: mocks.save }));
// only the clip-clear plugin's calls are faked; every other command keeps the real (failing) invoke
vi.mock('@tauri-apps/api/core', async (importOriginal) => {
  const real = await importOriginal<typeof TauriCore>();
  return {
    ...real,
    invoke: (cmd: string, args?: InvokeArgs) =>
      cmd.startsWith('plugin:clip-clear|') ? mocks.invoke(cmd, args) : real.invoke(cmd, args),
  };
});
vi.mock('@tauri-apps/plugin-fs', () => ({
  BaseDirectory: { AppData: 14 },
  writeFile: mocks.writeFile,
  mkdir: mocks.mkdir,
  readDir: mocks.readDir,
  remove: mocks.remove,
}));
vi.mock('./netFetch', () => ({ netFetch: mocks.nativeFetch }));
vi.mock('@tauri-apps/plugin-notification', () => ({
  isPermissionGranted: mocks.isPermissionGranted,
  requestPermission: mocks.requestPermission,
  sendNotification: mocks.sendNotification,
  createChannel: mocks.createChannel,
  Importance: { Low: 2, Default: 3, High: 4 },
  pending: mocks.pending,
  registerActionTypes: mocks.registerActionTypes,
  cancel: mocks.cancel,
  Schedule: {
    at: (date: Date, repeating: boolean, allowWhileIdle: boolean) => ({
      at: { date, repeating, allowWhileIdle },
    }),
  },
}));
vi.mock('@tauri-apps/plugin-opener', () => ({ openUrl: mocks.openUrl }));

import { setLockScreenContent } from '@/core/notifications/lockScreen';
import { setNow } from '@/core/time/now';
import { ALARM_IDS_KEY, createTauriPlatform, notificationId } from './index';
import { answerKeyOf } from './answerKeys';

beforeEach(() => {
  vi.restoreAllMocks(); // spies such as the faked user agent
  vi.clearAllMocks();
  mocks.isPermissionGranted.mockResolvedValue(false);
  mocks.requestPermission.mockResolvedValue('granted');
  mocks.save.mockResolvedValue('/tmp/out.json');
  mocks.pending.mockResolvedValue([]);
  localStorage.clear();
});

describe('tauri platform', () => {
  it('identifies as native desktop (Android from the user agent)', async () => {
    expect(await createTauriPlatform()).toMatchObject({ kind: 'desktop', isNative: true });
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Linux; Android 14; Pixel 7)',
    );
    expect((await createTauriPlatform()).kind).toBe('android');
  });

  it('uses the native HTTP client (no CORS) for fetch', async () => {
    const p = await createTauriPlatform();
    const res = await p.fetch('https://api.example.com/x', { method: 'POST' });
    expect(await res.text()).toBe('native');
    expect(mocks.nativeFetch).toHaveBeenCalledWith('https://api.example.com/x', { method: 'POST' });
  });

  it('saves through the save dialog and writes bytes; cancelling writes nothing', async () => {
    const p = await createTauriPlatform();
    expect(
      await p.saveFile({ fileName: 'backup.json', data: '{"a":"ü"}', mime: 'application/json' }),
    ).toBe('saved');
    expect(mocks.save).toHaveBeenCalledWith({
      defaultPath: 'backup.json',
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    const [path, bytes] = mocks.writeFile.mock.calls[0] as [string, Uint8Array];
    expect(path).toBe('/tmp/out.json');
    expect(new TextDecoder().decode(bytes)).toBe('{"a":"ü"}');

    mocks.writeFile.mockClear();
    mocks.save.mockResolvedValue(null);
    expect(await p.saveFile({ fileName: 'x.bin', data: new Uint8Array([1]), mime: 'x' })).toBe(
      'cancelled',
    );
    expect(mocks.writeFile).not.toHaveBeenCalled();
  });

  it('writes Blobs as bytes and shows unknown extensions as their own filter', async () => {
    const p = await createTauriPlatform();
    await p.saveFile({
      fileName: 'scan.pdf',
      data: new Blob([new Uint8Array([9, 8, 7])]),
      mime: 'application/pdf',
    });
    expect(mocks.save).toHaveBeenCalledWith({
      defaultPath: 'scan.pdf',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    expect([...(mocks.writeFile.mock.calls[0] as [string, Uint8Array])[1]]).toEqual([9, 8, 7]);
  });

  it('keeps a synchronous permission state that follows the plugin', async () => {
    const p = await createTauriPlatform();
    expect(p.notifications.permission()).toBe('default');
    expect(await p.notifications.requestPermission()).toBe('granted');
    expect(p.notifications.permission()).toBe('granted');
    mocks.requestPermission.mockResolvedValue('denied');
    expect(await p.notifications.requestPermission()).toBe('denied');

    mocks.isPermissionGranted.mockResolvedValue(true);
    expect((await createTauriPlatform()).notifications.permission()).toBe('granted');
  });

  it('shows notifications through the plugin', async () => {
    const p = await createTauriPlatform();
    await p.notifications.show({ title: 'Miete', body: 'heute', tag: 'k' });
    expect(mocks.sendNotification).toHaveBeenCalledWith({ title: 'Miete', body: 'heute' });
  });

  it('only the Android app schedules notifications with the OS', async () => {
    expect((await createTauriPlatform()).notifications.scheduleUpcoming).toBeUndefined();
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    expect((await createTauriPlatform()).notifications.scheduleUpcoming).toBeTypeOf('function');
  });

  it('replaces the pending OS notifications: cancels stale ones, (re)schedules the wanted', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const keep = notificationId('rem:1');
    mocks.pending.mockResolvedValue([{ id: keep }, { id: 111 }, { id: 222 }]);
    const p = await createTauriPlatform();
    await p.notifications.scheduleUpcoming!([
      { key: 'rem:1', at: 1_800_000_000_000, title: 'Miete', body: 'heute', url: '/reminders' },
      { key: 'inv:2', at: 1_800_000_100_000, title: 'Rechnung' },
    ]);
    expect(mocks.cancel).toHaveBeenCalledWith([111, 222]);
    // NS6: the first Android notice creates the channel that hides it on the lock screen
    expect(mocks.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'nemo-hidden', visibility: -1, importance: 3 }),
    );
    expect(mocks.sendNotification).toHaveBeenCalledTimes(2);
    expect(mocks.sendNotification).toHaveBeenCalledWith({
      id: keep,
      title: 'Miete',
      body: 'heute',
      schedule: {
        at: { date: new Date(1_800_000_000_000), repeating: false, allowWhileIdle: true },
      },
      extra: { url: '/reminders' },
      icon: 'ic_notification',
      iconColor: '#b5430c',
      channelId: 'nemo-hidden',
    });
  });

  // tauri-plugin-notification 2.7.0 does not store notices scheduled via `sendNotification` on
  // Android, so `pending()` stays empty: Nemo must remember its own alarm ids.
  it('cancels alarms it scheduled earlier even when the plugin lists none as pending', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    // The alarms must still lie ahead: a passed one counts as fired and is never cancelled.
    setNow(() => 1_700_000_000_000);
    try {
      const p = await createTauriPlatform();
      await p.notifications.scheduleUpcoming!([
        { key: 'rem:1', at: 1_800_000_000_000, title: 'Miete' },
        { key: 'rem:2', at: 1_800_000_100_000, title: 'Strom' },
      ]);
      expect(mocks.cancel).not.toHaveBeenCalled();

      // "rem:2" was deleted in Nemo; the plugin still reports nothing pending.
      await p.notifications.scheduleUpcoming!([
        { key: 'rem:1', at: 1_800_000_000_000, title: 'Miete' },
      ]);
      expect(mocks.cancel).toHaveBeenCalledWith([notificationId('rem:2')]);

      // An app restart reads the same device-local list.
      mocks.cancel.mockClear();
      await (
        await createTauriPlatform()
      ).notifications.scheduleUpcoming!([]);
      expect(mocks.cancel).toHaveBeenCalledWith([notificationId('rem:1')]);
    } finally {
      setNow();
    }
  });

  it('never cancels a reminder that already fired: that would take it out of the shade unread', async () => {
    // `cancel(id)` in the plugin also dismisses a shown notice with that id. A reminder that fired
    // leaves the upcoming list, so it must not count as "deleted".
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const p = await createTauriPlatform();
    try {
      setNow(() => 1_700_000_000_000);
      await p.notifications.scheduleUpcoming!([
        { key: 'soon', at: 1_700_000_060_000, title: 'Gleich' },
        { key: 'later', at: 1_700_000_900_000, title: 'Später' },
      ]);
      // "soon" fired a minute later and left the list; "later" was deleted in Nemo
      setNow(() => 1_700_000_120_000);
      mocks.cancel.mockClear();
      await p.notifications.scheduleUpcoming!([]);
      expect(mocks.cancel).toHaveBeenCalledWith([notificationId('later')]);
    } finally {
      setNow();
    }
  });

  it('ids the plugin lists as pending are cancelled, unless the own list says they already fired', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    try {
      setNow(() => 1_700_000_120_000);
      localStorage.setItem(
        ALARM_IDS_KEY,
        JSON.stringify([[notificationId('fired'), 1_700_000_060_000]]),
      );
      mocks.pending.mockResolvedValue([
        { id: notificationId('onlyPending') },
        { id: notificationId('fired') },
      ]);
      const p = await createTauriPlatform();
      await p.notifications.scheduleUpcoming!([]);
      expect(mocks.cancel).toHaveBeenCalledWith([notificationId('onlyPending')]);
    } finally {
      setNow();
      mocks.pending.mockResolvedValue([]);
    }
  });

  it('a list from an older version (ids only) still cancels its deleted reminders', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    localStorage.setItem(ALARM_IDS_KEY, JSON.stringify([notificationId('old')]));
    const p = await createTauriPlatform();
    await p.notifications.scheduleUpcoming!([]);
    expect(mocks.cancel).toHaveBeenCalledWith([notificationId('old')]);
  });

  it('still schedules when the plugin cannot list pending notices', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    mocks.pending.mockRejectedValue(new Error('NullPointerException'));
    const p = await createTauriPlatform();
    await p.notifications.scheduleUpcoming!([{ key: 'rem:1', at: 1_800_000_000_000, title: 'M' }]);
    expect(mocks.sendNotification).toHaveBeenCalledTimes(1);
  });

  it('Android notifications carry the monochrome status-bar icon, desktop ones do not', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const p = await createTauriPlatform();
    await p.notifications.show({ title: 'Miete', body: 'heute', tag: 'k' });
    expect(mocks.sendNotification).toHaveBeenCalledWith({
      title: 'Miete',
      body: 'heute',
      icon: 'ic_notification',
      iconColor: '#b5430c',
      channelId: 'nemo-hidden',
    });
  });

  it('NS6: by default every notice goes through a channel that hides it on the lock screen', async () => {
    // launch review 2026-11: a notice's own `visibility` is dropped by the plugin's Rust layer, so
    // the channel decides; "secret" channels by default, the plugin's default channel when allowed
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const p = await createTauriPlatform();
    try {
      await p.notifications.show({ title: 'Arzt', body: '9 Uhr', tag: 'k' });
      expect(mocks.sendNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({ channelId: 'nemo-hidden' }),
      );
      setLockScreenContent(true);
      await p.notifications.show({ title: 'Arzt', body: '9 Uhr', tag: 'k' });
      expect(mocks.sendNotification.mock.lastCall?.[0]).not.toHaveProperty('channelId');
      await p.notifications.scheduleUpcoming!([{ key: 'r', at: 1_800_000_000_000, title: 'Arzt' }]);
      expect(mocks.sendNotification.mock.lastCall?.[0]).not.toHaveProperty('channelId');
    } finally {
      setLockScreenContent(false);
    }
  });

  it('NS6: a quiet notice uses a channel that hides it, unless the content may show', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const p = await createTauriPlatform();
    try {
      await p.notifications.show({ title: 'Arzt', body: '9 Uhr', tag: 'k', quiet: true });
      expect(mocks.createChannel).toHaveBeenCalledWith(
        expect.objectContaining({ id: 'nemo-quiet-hidden', visibility: -1 }),
      );
      expect(mocks.sendNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({ channelId: 'nemo-quiet-hidden' }),
      );
      await p.notifications.scheduleUpcoming!([
        { key: 'a', at: 1_800_000_000_000, title: 'A' },
        { key: 'b', at: 1_800_000_000_000, title: 'B', quiet: true },
      ]);
      const sent = mocks.sendNotification.mock.calls.slice(-2).map((c) => c[0].channelId);
      expect(sent).toEqual(['nemo-hidden', 'nemo-quiet-hidden']);
      setLockScreenContent(true);
      await p.notifications.show({ title: 'Arzt', body: '9 Uhr', tag: 'k', quiet: true });
      expect(mocks.sendNotification).toHaveBeenLastCalledWith(
        expect.objectContaining({ channelId: 'nemo-quiet' }),
      );
    } finally {
      setLockScreenContent(false);
    }
  });

  it('an answerable reminder carries „Erledigt“ / „+15 Min“ and its id is remembered for the tap', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const p = await createTauriPlatform();
    const key = 'planner:at:2027-01-15T1630';
    await p.notifications.scheduleUpcoming!([
      { key, at: 1_800_000_000_000, title: 'Pfand', popup: true, answer: true },
      { key: 'plain', at: 1_800_000_000_000, title: 'Arzt' },
    ]);
    expect(mocks.registerActionTypes).toHaveBeenCalledWith([
      expect.objectContaining({
        id: 'nemo-remind',
        actions: [
          expect.objectContaining({ id: 'done' }),
          expect.objectContaining({ id: 'later15' }),
        ],
      }),
    ]);
    const [answerable, plain] = mocks.sendNotification.mock.calls.slice(-2).map((c) => c[0]);
    expect(answerable).toMatchObject({
      actionTypeId: 'nemo-remind',
      channelId: 'nemo-popup-hidden',
    });
    expect(plain).not.toHaveProperty('actionTypeId');
    expect(answerKeyOf(notificationId(key))).toBe(key);
    expect(answerKeyOf(notificationId('plain'))).toBeUndefined();
  });

  it('a time asked to vibrate goes through the vibrating channel; quiet wins over it', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const p = await createTauriPlatform();
    await p.notifications.scheduleUpcoming!([
      { key: 'a', at: 1_800_000_000_000, title: 'A', popup: true, loud: true },
      { key: 'b', at: 1_800_000_000_000, title: 'B', quiet: true, loud: true },
    ]);
    expect(mocks.createChannel).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'nemo-loud-hidden', vibration: true, importance: 4 }),
    );
    const sent = mocks.sendNotification.mock.calls.slice(-2).map((c) => c[0].channelId);
    expect(sent).toEqual(['nemo-loud-hidden', 'nemo-quiet-hidden']);
    await p.notifications.show({ title: 'C', tag: 'c', popup: true });
    expect(mocks.sendNotification).toHaveBeenLastCalledWith(
      expect.objectContaining({ channelId: 'nemo-popup-hidden' }),
    );
  });

  it('derives stable, distinct 31-bit ids', () => {
    expect(notificationId('a')).toBe(notificationId('a'));
    expect(notificationId('a')).not.toBe(notificationId('b'));
    for (const k of ['x', 'reminders:1234:2026-10-01', 'ü']) {
      const id = notificationId(k);
      expect(Number.isInteger(id) && id >= 0 && id <= 0x7fffffff).toBe(true);
    }
  });

  it('clears the clipboard through the plugin after the delay when unchanged', async () => {
    vi.useFakeTimers();
    try {
      const p = await createTauriPlatform();
      mocks.readText.mockResolvedValue('secret');
      await p.clipboard.writeSensitive('secret', 30_000);
      // NS8 (launch review 2026-11): a secret goes in marked sensitive (Android hides the preview,
      // Windows keeps it out of the clipboard history), never as plain text
      expect(mocks.writeSecret).toHaveBeenCalledWith('secret');
      expect(mocks.writeText).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(30_001);
      expect(mocks.clear).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('Android also sets the native clear alarm, and drops it once the page cleared', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
      const p = await createTauriPlatform();
      mocks.readText.mockResolvedValue('secret');
      await p.clipboard.writeSensitive('secret', 30_000);
      await vi.advanceTimersByTimeAsync(0);
      expect(mocks.invoke).toHaveBeenCalledWith('plugin:clip-clear|schedule', {
        request: { delayMs: 30_000 },
      });
      await vi.advanceTimersByTimeAsync(30_001);
      expect(mocks.invoke).toHaveBeenLastCalledWith('plugin:clip-clear|cancel', undefined);
    } finally {
      vi.useRealTimers();
    }
  });

  it('only an alarm the plugin reports as set stops a late, unreadable page timer from wiping', async () => {
    vi.useFakeTimers();
    try {
      vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
      for (const [answer, wipes] of [
        [{ set: true }, false],
        [{ set: false }, true],
        [null, true],
      ] as const) {
        mocks.clear.mockClear();
        mocks.invoke.mockImplementation(async (cmd: string) =>
          cmd === 'plugin:clip-clear|schedule' ? answer : undefined,
        );
        mocks.readText.mockRejectedValue(new Error('no focus'));
        const p = await createTauriPlatform();
        await p.clipboard.writeSensitive('secret', 30_000);
        await vi.advanceTimersByTimeAsync(0);
        vi.setSystemTime(Date.now() + 30_000 + 3 * 60_000); // the frozen timer runs minutes late
        await vi.advanceTimersByTimeAsync(30_000);
        expect(mocks.clear).toHaveBeenCalledTimes(wipes ? 1 : 0);
      }
    } finally {
      mocks.invoke.mockReset();
      mocks.invoke.mockResolvedValue(undefined);
      mocks.readText.mockResolvedValue('clip');
      vi.useRealTimers();
    }
  });

  it('the desktop app sets no native clear alarm', async () => {
    const p = await createTauriPlatform();
    await p.clipboard.writeSensitive('secret', 30_000);
    await p.clipboard.clearSensitive();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it('keeps app files in the private data folder (creating the folder, listing only files)', async () => {
    const p = await createTauriPlatform();
    await p.files.write('backups/a.json', 'x');
    expect(mocks.mkdir).toHaveBeenCalledWith('backups', { baseDir: 14, recursive: true });
    expect(mocks.writeFile).toHaveBeenCalledWith('backups/a.json', expect.anything(), {
      baseDir: 14,
    });

    mocks.readDir.mockResolvedValue([
      { name: 'a.json', isFile: true },
      { name: 'sub', isFile: false },
    ]);
    expect(await p.files.list('backups')).toEqual(['a.json']);
    mocks.readDir.mockRejectedValue(new Error('missing'));
    expect(await p.files.list('backups')).toEqual([]);

    await p.files.remove('backups/a.json');
    expect(mocks.remove).toHaveBeenCalledWith('backups/a.json', { baseDir: 14 });
  });

  it('is wired to the desktop or Android updater', async () => {
    expect((await createTauriPlatform()).updater.supported).toBe(true);
  });

  it('reports the app version and opens links via the opener plugin', async () => {
    const p = await createTauriPlatform();
    expect(await p.app.version()).toBe('1.2.3');
    await p.app.openUrl('https://example.com');
    expect(mocks.openUrl).toHaveBeenCalledWith('https://example.com');
  });

  it('opens app schemes on the desktop only, geo: on Android only, never javascript: or file:', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const desktop = await createTauriPlatform();
    mocks.openUrl.mockClear();
    await desktop.app.openUrl('spotify:');
    await desktop.app.openUrl('ms-settings:network-status');
    await desktop.app.openUrl('javascript:alert(1)');
    await desktop.app.openUrl('file:///C:/Windows/system32/calc.exe');
    expect(mocks.openUrl.mock.calls.map((c) => c[0])).toEqual([
      'spotify:',
      'ms-settings:network-status',
    ]);

    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (Linux; Android 14)');
    const phone = await createTauriPlatform();
    mocks.openUrl.mockClear();
    await phone.app.openUrl('spotify:');
    await phone.app.openUrl('tel:+491701234567');
    await phone.app.openUrl('geo:47.37689,8.54169?q=47.37689,8.54169(Z%C3%BCrich)');
    await phone.app.openUrl('geo:0,0?q=x(javascript:alert(1))');
    expect(mocks.openUrl.mock.calls.map((c) => c[0])).toEqual([
      'tel:+491701234567',
      'geo:47.37689,8.54169?q=47.37689,8.54169(Z%C3%BCrich)',
    ]);

    mocks.openUrl.mockClear();
    await desktop.app.openUrl('geo:47.37689,8.54169');
    expect(mocks.openUrl).not.toHaveBeenCalled();
  });
});
