import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import sink, { eventKey } from '../external';

type Apply = Parameters<typeof sink.apply>[0];
type Upsert = Apply['upsert'][number];

const event = (extId: string, over: Partial<Upsert> = {}): Upsert => ({
  extId,
  title: `Event ${extId}`,
  allDay: false,
  startDate: '2026-10-05',
  startTime: '19:00',
  kind: 'event',
  ...over,
});
const apply = (over: Partial<Apply>) =>
  sink.apply({
    source: 'ics',
    calendarId: 'c1',
    upsert: [],
    removeExtIds: [],
    replaceAll: false,
    ...over,
  });
const rows = () => db.table('calendar_external').toArray();
const live = async () => (await rows()).filter((r) => r.deletedAt === null);

beforeEach(async () => {
  await db.table('calendar_external').clear();
});

describe('external calendar sink', () => {
  it('adds, updates and skips an event whose etag did not change', async () => {
    expect(await apply({ upsert: [event('a', { etag: '1' }), event('b')] })).toEqual({
      added: 2,
      updated: 0,
      removed: 0,
    });
    // same etag: nothing is written, whatever else the event says
    expect(await apply({ upsert: [event('a', { etag: '1', title: 'Other' })] })).toMatchObject({
      updated: 0,
    });
    expect((await live()).find((r) => r.extId === 'a').title).toBe('Event a');
    // new etag, or none at all: written
    expect(
      await apply({ upsert: [event('a', { etag: '2', title: 'New' }), event('b')] }),
    ).toMatchObject({ added: 0, updated: 2 });
    expect((await live()).find((r) => r.extId === 'a').title).toBe('New');
  });

  it('gives the same event the same id on every device', async () => {
    await apply({ upsert: [event('a')] });
    const [first] = await rows();
    await db.table('calendar_external').clear();
    await apply({ upsert: [event('a')] });
    expect((await rows())[0].id).toBe(first.id);
    // the same external id in another calendar is another record
    await apply({ calendarId: 'c2', upsert: [event('a')] });
    expect(new Set((await rows()).map((r) => r.id)).size).toBe(2);
  });

  it('removes by id once, and an event that comes back reuses its record', async () => {
    await apply({ upsert: [event('a', { etag: '1' })] });
    const [{ id }] = await live();
    expect(await apply({ removeExtIds: ['a', 'unknown'] })).toMatchObject({ removed: 1 });
    expect(await apply({ removeExtIds: ['a'] })).toMatchObject({ removed: 0 });
    // the same etag must not keep it deleted
    expect(await apply({ upsert: [event('a', { etag: '1' })] })).toMatchObject({ added: 1 });
    expect((await live()).map((r) => r.id)).toEqual([id]);
    expect(await rows()).toHaveLength(1);
  });

  it('a full sync removes what is missing, in that calendar only', async () => {
    await apply({ upsert: [event('a'), event('b')] });
    await apply({ calendarId: 'c2', upsert: [event('x')] });
    expect(await apply({ upsert: [event('a')], replaceAll: true })).toMatchObject({ removed: 1 });
    expect((await live()).map((r) => r.extId).sort()).toEqual(['a', 'x']);
  });

  it('keeps no times on an all-day event and no skipped days without a series', async () => {
    await apply({
      color: '#123456',
      upsert: [event('a', { allDay: true, endTime: '20:00', exdates: ['2026-10-12'] })],
    });
    const [r] = await live();
    expect(r.startTime).toBeUndefined();
    expect(r.endTime).toBeUndefined();
    expect(r.exdates).toBeUndefined();
    expect(r.color).toBe('#123456');
  });

  it('clears and counts one calendar or a whole source', async () => {
    await apply({ upsert: [event('a'), event('b')] });
    await apply({ calendarId: 'c2', upsert: [event('x')] });
    await apply({ source: 'google', upsert: [event('g')] });
    expect(await sink.count('ics')).toBe(3);
    expect(await sink.clear('ics', 'c1')).toBe(2);
    expect(await sink.count('ics')).toBe(1);
    expect(await sink.clear('ics')).toBe(1);
    expect(await sink.count('ics')).toBe(0);
    expect(await sink.count('google')).toBe(1);
  });

  it('recognises the same appointment whatever its spelling', async () => {
    await apply({ upsert: [event('a', { title: 'Zahnarzt – Dr. Müller!' })] });
    const same = eventKey({
      title: ' zahnarzt dr müller',
      startDate: '2026-10-05',
      startTime: '19:00',
    });
    const other = eventKey({ title: 'Zahnarzt Dr. Müller', startDate: '2026-10-05' });
    const known = await sink.knownKeys();
    expect(known.has(same)).toBe(true);
    expect(known.has(other)).toBe(false);
  });
});
