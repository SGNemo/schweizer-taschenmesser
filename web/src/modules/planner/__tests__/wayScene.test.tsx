// @vitest-environment jsdom
/**
 * Living scenes, package 3b: the planner's panorama-only picture – `manifest.scene` names the way, and its vars hook
 * gives the same vars as the room's strip: one cairn per thing done today, nothing for the open row. Monday
 * 2026-11-09, invented data.
 */
import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import manifest from '../manifest';
import { assignmentRepo } from '../repo';
import { runsSettled } from '../services';
import useWayScene from '../wayScene';

const NOW = new Date(2026, 10, 9, 13, 0).getTime();
const TODAY = '2026-11-09';
const taskRepo = createCollectionRepo(getManifest('todos')!, 'task');

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of db.tables) await t.clear();
  await db.table('_modules').put({
    id: 'todos',
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
  const open = await taskRepo.create({
    listId: 'inbox',
    title: 'Offen',
    done: false,
    priority: 0,
    order: 0,
  });
  await assignmentRepo.upsert(`todos:${open.id}#0`, {
    itemKey: `todos:${open.id}`,
    k: 0,
    of: 1,
    date: TODAY,
    minutes: 30,
    order: 0,
    reason: 'new',
  });
  await taskRepo.create({
    listId: 'inbox',
    title: 'Erledigt',
    done: true,
    priority: 0,
    order: 1,
    estimateMin: 45,
    completedAt: new Date(2026, 10, 9, 10, 0).getTime(),
  });
});
afterEach(async () => {
  await runsSettled();
  setNow();
});

describe('the way in the panorama (planner)', () => {
  it('the manifest names the way as its panorama-only picture, the week card keeps its sign', () => {
    expect(manifest.scene?.spot).toBe('way');
    expect(manifest.widgets.find((w) => w.id === 'week')?.picture).toMatchObject({
      step: 1,
      sign: 'weekBars',
    });
  });
  it('gives today’s way: one cairn for the thing done, none for the open row', async () => {
    const { result } = renderHook(() => useWayScene());
    await waitFor(() => expect(result.current).toBeTruthy());
    const v = result.current!;
    expect(v.cairns).toHaveLength(1);
    expect(v.cairns[0]).toMatchObject({ size: 3 });
    expect(v.now).not.toBeNull();
    expect(v.closed).toBe(false);
  });
});
