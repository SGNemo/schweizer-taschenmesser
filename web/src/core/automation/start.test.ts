// @vitest-environment jsdom
/** The wiring of the engine into the app: nothing listens until the master switch is on, `stop` takes all of it away. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll, useFixedClock } from '@/core/ai/testing';
import { db } from '@/core/db/db';
import { hasWriteListener } from '@/core/db/writeHook';
import { bus } from '@/core/events';
import type { EventMap } from '@/core/events';
import { enableModule } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { now, setNow } from '@/core/time/now';
import { taskRepo } from '@/modules/todos/repo';
import { setAutomationSettings } from './settings';
import { createDeps, getLiveDeps, startAutomation } from './start';
import { resetGuardCache } from './state';

const due = (key: string): EventMap['automation.event'] => ({
  type: 'invoice.dueSoon',
  moduleId: 'invoices',
  key,
  data: { payee: 'Stadtwerke', dueDate: '2026-10-02', daysLeft: 3 },
  title: 'Stadtwerke',
});
const tasks = async () => (await taskRepo.active().toArray()).length;
const switchTo = (enabled: boolean) =>
  setAutomationSettings({
    enabled,
    dryRun: false,
    globalPerHour: 0,
    rules: { invoiceDue: { enabled: true, params: {} } },
  });

let stop: (() => void) | undefined;

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  for (const t of ['_meta', '_automationLog', '_imports', '_modules']) await db.table(t).clear();
  resetGuardCache();
  for (const id of ['todos', 'invoices'])
    await enableModule(availableManifests().find((m) => m.id === id)!);
});
afterEach(() => {
  stop?.();
  stop = undefined;
  setNow();
});

describe('createDeps', () => {
  it('knows no rule and allows nothing while the master switch is off', async () => {
    await switchTo(false);
    const deps = createDeps();
    await deps.refresh();
    expect(await deps.rules()).toEqual([]);
    expect(await deps.detectors?.()).toEqual([]);
    expect((await deps.settings()).enabled).toBe(false);
    expect(deps.wants('invoice.dueSoon')).toBe(false);
    expect(deps.allowed?.('todos', 'create')).toBe(false);
    expect(deps.watched('todos', 'task')).toBeUndefined();
  });

  it('wants only the events its rules listen to', async () => {
    await switchTo(true);
    const deps = createDeps();
    await deps.refresh();
    expect((await deps.rules()).map((r) => r.id)).toEqual(['tpl-invoiceDue']);
    expect(deps.wants('invoice.dueSoon')).toBe(true);
    expect(deps.wants('pantry.belowMinimum')).toBe(false);
    expect(deps.manifests().map((m) => m.id)).toEqual(
      expect.arrayContaining(['todos', 'invoices']),
    );
  });

  it('reads the settings again only after the cache time', async () => {
    await switchTo(true);
    const deps = createDeps();
    await deps.refresh();
    await switchTo(false);
    expect(await deps.rules()).toHaveLength(1);
    const later = now() + 5_001;
    setNow(() => later);
    expect(await deps.rules()).toEqual([]);
  });
});

describe('startAutomation', () => {
  it('listens to writes only while the master switch is on', async () => {
    await switchTo(false);
    stop = startAutomation();
    await getLiveDeps().refresh();
    expect(hasWriteListener()).toBe(false);

    await switchTo(true);
    await getLiveDeps().refresh();
    expect(hasWriteListener()).toBe(true);

    await switchTo(false);
    await getLiveDeps().refresh();
    expect(hasWriteListener()).toBe(false);
  });

  it('runs a rule for an event a module reports on the bus, and none after stop', async () => {
    await switchTo(true);
    stop = startAutomation();
    await getLiveDeps().refresh();
    await bus.emit('automation.event', due('inv1'));
    await vi.waitFor(async () => expect(await tasks()).toBe(1));

    stop();
    stop = undefined;
    expect(hasWriteListener()).toBe(false);
    await bus.emit('automation.event', due('inv2'));
    await new Promise((r) => setTimeout(r, 50));
    expect(await tasks()).toBe(1);
  });
});
