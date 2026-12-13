import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestDb } from '@/test-utils';
import { installStorageAlerts, isQuotaError, reportStorageError } from './storageAlerts';

const quota = () => new DOMException('full', 'QuotaExceededError');

describe('isQuotaError', () => {
  it('recognises the DOM error, also wrapped by Dexie', () => {
    expect(isQuotaError(quota())).toBe(true);
    expect(isQuotaError(new DOMException('full', 'NS_ERROR_DOM_QUOTA_REACHED'))).toBe(true);
    expect(isQuotaError(new Dexie.AbortError('aborted', quota()))).toBe(true);
    expect(isQuotaError(new Dexie.BulkError('bulk', [quota()]))).toBe(true);
    expect(isQuotaError({ name: 'Error', failures: { 3: quota() } })).toBe(true);
    expect(isQuotaError(new Error('x', { cause: quota() }))).toBe(true);
  });
  it('says no to everything else', () => {
    expect(isQuotaError(new Error('QuotaExceededError in the text only'))).toBe(false);
    expect(isQuotaError({ code: 22 })).toBe(false);
    expect(isQuotaError(new Dexie.ConstraintError('dup'))).toBe(false);
    expect(isQuotaError(undefined)).toBe(false);
    const loop: { inner?: unknown } = {};
    loop.inner = loop;
    expect(isQuotaError(loop)).toBe(false);
  });
});

describe('installStorageAlerts', () => {
  const stops: Array<() => void> = [];
  afterEach(() => stops.splice(0).forEach((s) => s()));

  function setup() {
    const database = createTestDb();
    const target = new EventTarget() as unknown as Window;
    const notify = vi.fn();
    let t = 0;
    const stop = installStorageAlerts({ database, target, notify, clock: () => t });
    stops.push(stop);
    return { database, target, notify, advance: (ms: number) => (t += ms), stop };
  }
  const rejection = (reason: unknown) =>
    Object.assign(new Event('unhandledrejection'), { reason }) as Event;

  it('asks to reload when another tab upgrades and to close tabs when blocked', async () => {
    const { database, notify } = setup();
    await database.open();
    database.on('versionchange').fire({ newVersion: 999 });
    database.on('blocked').fire({});
    expect(notify.mock.calls.map(([a]) => a)).toEqual(['versionchange', 'blocked']);
    expect(database.isOpen()).toBe(false); // Dexie's default still closes the connection
  });

  it('shows the quota notice once per window for a burst of failing writes', () => {
    const { target, notify, advance } = setup();
    target.dispatchEvent(rejection(new Dexie.AbortError('a', quota())));
    target.dispatchEvent(rejection(quota()));
    target.dispatchEvent(rejection(new Error('other')));
    expect(notify).toHaveBeenCalledTimes(1);
    advance(31_000);
    expect(reportStorageError(quota())).toBe(true);
    expect(notify).toHaveBeenCalledTimes(2);
    expect(reportStorageError(new Error('other'))).toBe(false);
  });

  it('removes every listener again', () => {
    const { database, target, notify, stop } = setup();
    stop();
    database.on('versionchange').fire({});
    target.dispatchEvent(rejection(quota()));
    expect(reportStorageError(quota())).toBe(true);
    expect(notify).not.toHaveBeenCalled();
  });
});
