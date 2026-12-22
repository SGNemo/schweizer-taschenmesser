// @vitest-environment jsdom
/**
 * „Erinnern um“ (planner reminders): a time on a row, a notification at that minute with calm repeats, „Erledigt“
 * ticks the thing, „Später“ moves the time – and no run of the planner takes the time or the day away.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { answerReminder, applyPaste, pasteKnown, setRemind } from '../actions';
import { matchPaste, readPastedPlan } from '../pastePlan';
import manifest from '../manifest';
import source from '../notifications';
import {
  movedTo,
  parseRemindKey,
  remindGroups,
  remindKey,
  remindNotices,
  REMIND_REPEAT,
} from '../reminders';
import { assignmentRepo } from '../repo';
import { runsSettled, runUser, setManifestsForTests } from '../services';

const SUN = '2026-11-15';
const MON = '2026-11-16';
const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');
type Entry = Parameters<typeof setRemind>[0];
const SAUGEN = { moduleId: 'todos', id: 'p1', title: 'Wohnung saugen' } as Entry;
const PFAND = { moduleId: 'todos', id: 'p2', title: 'Pfand wegbringen' } as Entry;
const at = (date: string, time: string) => new Date(`${date}T${time}:00`).getTime();

describe('reminders (pure)', () => {
  it('keys carry day and minute and read back', () => {
    expect(remindKey(MON, '16:30')).toBe('planner:at:2026-11-16T1630');
    expect(parseRemindKey('planner:at:2026-11-16T1630')).toEqual({ date: MON, time: '16:30' });
    expect(parseRemindKey('planner:rest:2026-11-16')).toBeUndefined();
  });

  it('groups open rows by day and minute, in the day’s order; closed things and rows without a time stay out', () => {
    const open = new Map([
      ['todos:a', 'Müll weg'],
      ['todos:b', 'E-Mails und Geld'],
      ['todos:c', 'Pfand'],
    ]);
    const groups = remindGroups(
      [
        { itemKey: 'todos:b', date: MON, order: 2, remindAt: '16:30' },
        { itemKey: 'todos:a', date: MON, order: 1, remindAt: '16:30' },
        { itemKey: 'todos:c', date: MON, order: 3, remindAt: '17:00' },
        { itemKey: 'todos:done', date: MON, order: 4, remindAt: '17:00' },
        { itemKey: 'todos:a', date: MON, order: 5 },
      ],
      open,
    );
    expect(groups).toEqual([
      {
        date: MON,
        time: '16:30',
        keys: ['todos:a', 'todos:b'],
        titles: ['Müll weg', 'E-Mails und Geld'],
      },
      { date: MON, time: '17:00', keys: ['todos:c'], titles: ['Pfand'] },
    ]);
  });

  it('one exact notification per minute plus four repeats every 15 minutes; an answer ends the repeats', () => {
    const groups = [
      { date: MON, time: '16:30', keys: ['todos:a', 'todos:b'], titles: ['Müll weg', 'Mails'] },
    ];
    const range = { from: at(MON, '00:00'), to: at(MON, '23:59') };
    const all = remindNotices(groups, range, new Set(), true);
    expect(all.map((n) => n.key)).toEqual([
      'planner:at:2026-11-16T1630',
      ...[1, 2, 3, 4].map((n) => `planner:at:2026-11-16T1630:r${n}`),
    ]);
    expect(all[0]).toMatchObject({
      at: at(MON, '16:30'),
      title: 'Müll weg · Mails',
      exact: true,
      ownAnswer: true,
      local: true,
      url: '/planner',
    });
    expect(all[1]!.at).toBe(at(MON, '16:45'));
    expect(all[1]!.title).toBe('Noch offen: Müll weg · Mails');
    expect(all[1]).toMatchObject({ ownAnswer: true });
    expect(all[1]!.exact).toBeUndefined();
    expect(all.length).toBe(1 + REMIND_REPEAT.max);
    const answered = remindNotices(groups, range, new Set(['planner:at:2026-11-16T1630']), true);
    expect(answered.map((n) => n.key)).toEqual(['planner:at:2026-11-16T1630']);
    expect(remindNotices(groups, range, new Set(), false)).toHaveLength(1);
  });

  it('„Später“ past midnight lands on the next day', () => {
    expect(movedTo(at(MON, '23:55') + 15 * 60_000)).toEqual({ date: '2026-11-17', time: '00:10' });
    expect(movedTo(at(MON, '16:30') + 15 * 60_000)).toEqual({ date: MON, time: '16:45' });
  });
});

describe('Erinnern um (planner)', () => {
  beforeEach(async () => {
    setNow(() => new Date(2026, 10, 15, 10, 0).getTime());
    for (const t of [
      'planner_day',
      'planner_item',
      'planner_assignment',
      'todos_task',
      'todos_list',
      '_settings',
      '_meta',
      '_modules',
    ])
      await db.table(t).clear();
    setManifestsForTests(async () => [todos]);
    await createCollectionRepo(todos, 'list').create(
      { name: 'Eingang', order: 0 },
      { id: 'inbox' },
    );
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
    await enableModule(manifest);
    for (const [id, title] of [
      ['p1', 'Wohnung saugen'],
      ['p2', 'Pfand wegbringen'],
    ] as const)
      await taskRepo.create(
        { listId: 'inbox', done: false, priority: 0, order: 0, title, estimateMin: 30 },
        { id },
      );
    await runUser('plan', async () => undefined, { reshuffle: true });
    await runsSettled();
  });
  afterEach(() => {
    setNow();
    setManifestsForTests(undefined);
  });

  const row = (id: string) => assignmentRepo.get(`todos:${id}#0`);
  const wholeDay = (date: string) => ({ from: at(date, '00:00') - 1, to: at(date, '23:59') });

  it('a time makes the row fest on its day, survives a reshuffle and reminds once for both things of the minute', async () => {
    await setRemind(SAUGEN, '16:30', MON, {});
    await setRemind(PFAND, '16:30', MON, {});
    await runsSettled();
    expect(await row('p1')).toMatchObject({ date: MON, remindAt: '16:30', locked: true });
    await runUser('plan', async () => undefined, { reshuffle: true });
    await runsSettled();
    expect(await row('p1')).toMatchObject({ date: MON, remindAt: '16:30', locked: true });
    const due = await source(wholeDay(MON));
    const first = due.filter((n) => n.key === remindKey(MON, '16:30'));
    expect(first).toHaveLength(1);
    expect(first[0]!.title.split(' · ').sort()).toEqual(['Pfand wegbringen', 'Wohnung saugen']);
    expect(first[0]!.body).toBe('16:30 · 2 Dinge im Planer');
  });

  it('„Später“ moves the minute; „Erledigt“ ticks the things and the reminder ends', async () => {
    await setRemind(PFAND, '16:30', MON, {});
    await runsSettled();
    await answerReminder({
      key: remindKey(MON, '16:30'),
      answer: 'later',
      until: at(MON, '16:30') + 15 * 60_000,
    });
    expect(await row('p2')).toMatchObject({ date: MON, remindAt: '16:45', locked: true });
    expect((await source(wholeDay(MON))).some((n) => n.key === remindKey(MON, '16:45'))).toBe(true);
    // A key that is not the planner's: nothing happens.
    await answerReminder({ key: 'calendar:x', answer: 'done' });
    expect((await taskRepo.get('p2'))?.done).toBe(false);
    await answerReminder({ key: remindKey(MON, '16:45'), answer: 'done' });
    await runsSettled();
    expect((await taskRepo.get('p2'))?.done).toBe(true);
    expect((await source(wholeDay(MON))).filter((n) => n.key.startsWith('planner:at:'))).toEqual(
      [],
    );
  });

  it('„Plan einfügen“ with „16:30 …“ lays the thing on the day with its time, a new one as a ToDo', async () => {
    const plan = readPastedPlan('Montag\n16:30 Wohnung saugen\n17:00 Zähne putzen', SUN);
    const preview = matchPaste(plan, await pasteKnown(), SUN, 'today');
    expect(await applyPaste(preview.lines, [], {})).toBe(true);
    await runsSettled();
    expect(await row('p1')).toMatchObject({ date: MON, remindAt: '16:30', locked: true });
    const due = await source(wholeDay(MON));
    expect(due.find((n) => n.key === remindKey(MON, '17:00'))?.title).toBe('Zähne putzen');
  });

  it('a reminder just before midnight still repeats on the next day', async () => {
    await setRemind(PFAND, '23:30', SUN, {});
    await runsSettled();
    setNow(() => at(MON, '00:05'));
    const night = { from: at(MON, '00:05'), to: at(MON, '12:00') };
    expect((await source(night)).map((n) => n.at)).toEqual([at(MON, '00:15'), at(MON, '00:30')]);
  });

  it('removing the time keeps the row where it is and reminds of nothing', async () => {
    await setRemind(PFAND, '09:00', SUN, {});
    await runsSettled();
    expect(await row('p2')).toMatchObject({ date: SUN, remindAt: '09:00' });
    await setRemind(PFAND, undefined, SUN, {});
    await runsSettled();
    const r = await row('p2');
    expect(r?.date).toBe(SUN);
    expect(r?.remindAt).toBeUndefined();
    expect((await source(wholeDay(SUN))).filter((n) => n.key.startsWith('planner:at:'))).toEqual(
      [],
    );
  });

  it('„Deutlicher erinnern“ makes the minute’s notice vibrate, survives a reshuffle and „Später“, and goes with the time', async () => {
    await setRemind(PFAND, '16:30', MON, {}, true);
    await runsSettled();
    expect(await row('p2')).toMatchObject({ remindAt: '16:30', remindLoud: true });
    await runUser('plan', async () => undefined, { reshuffle: true });
    await runsSettled();
    expect(await row('p2')).toMatchObject({ remindAt: '16:30', remindLoud: true });
    const first = (await source(wholeDay(MON))).find((n) => n.key === remindKey(MON, '16:30'));
    expect(first).toMatchObject({ exact: true, loud: true });
    await answerReminder({
      key: remindKey(MON, '16:30'),
      answer: 'later',
      until: at(MON, '17:00'),
    });
    expect(await row('p2')).toMatchObject({ remindAt: '17:00', remindLoud: true });
    // The same time without it: back to a plain popup.
    await setRemind(PFAND, '17:00', MON, {});
    await runsSettled();
    expect((await row('p2'))?.remindLoud).toBeUndefined();
    await setRemind(PFAND, '17:00', MON, {}, true);
    await setRemind(PFAND, undefined, MON, {});
    await runsSettled();
    const r = await row('p2');
    expect(r?.remindAt).toBeUndefined();
    expect(r?.remindLoud).toBeUndefined();
  });
});
