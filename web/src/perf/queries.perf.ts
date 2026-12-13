/**
 * Query micro-benchmarks for the data-query package (manual tooling, `npm run measure:micro`): home widgets on
 * big tables, the mail body cache, tombstone cleanup, the conflict log and plural formatting. IndexedDB is
 * fake-indexeddb here, so only compare these numbers with each other (before/after of one change).
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { describe, it } from 'vitest';
import { db } from '@/core/db/db';
import { tableName } from '@/core/db/schema';
import { plural } from '@/core/i18n/format';
import { purgeConflicts } from '@/core/sync/conflicts';
import { purgeTombstones } from '@/core/sync/tombstones';
import { setNow } from '@/core/time/now';
import { saveBody } from '@/modules/mail/cache';
import { loadLinks } from '@/modules/bookmarks/widgets/data';
import { loadBookmarkTiles } from '@/modules/browser/widgets/data';
import { loadOpenInvoices } from '@/modules/invoices/widgets/data';
import { loadRecentNotes } from '@/modules/notes/widgets/data';
import { createTestDb } from '@/test-utils';

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const round = (n: number) => Math.round(n * 100) / 100;

async function time(fn: () => unknown | Promise<unknown>, runs = 7): Promise<number> {
  await fn(); // warm-up
  const out: number[] = [];
  for (let i = 0; i < runs; i++) {
    const t0 = performance.now();
    await fn();
    out.push(performance.now() - t0);
  }
  return round(median(out));
}

const OUT = process.env.DATA_OUT ?? 'node_modules/.cache/perf-data';
const LABEL = process.env.DATA_LABEL ?? 'run';
const results: Record<string, unknown> = {};
function save(key: string, value: unknown) {
  results[key] = value;
  console.log(`${key}: ${JSON.stringify(value)}`);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(`${OUT}/${LABEL}-queries.json`, JSON.stringify(results, null, 2));
}

const N = Number(process.env.QUERY_ROWS ?? 5000);
const day = (i: number) =>
  `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`;
const envelope = (prefix: string, i: number, deleted = false) => ({
  id: `${prefix}-${i}`,
  createdAt: i,
  updatedAt: i,
  deviceId: 'd',
  deletedAt: deleted ? 1 : null,
  _f: {},
});

describe('query micro-benchmarks', () => {
  it('home widgets on big tables', async () => {
    await db.table(tableName('notes', 'note')).bulkPut(
      Array.from({ length: N }, (_, i) => ({
        ...envelope('n', i, i % 10 === 0),
        title: `Note ${i}`,
        body: 'x'.repeat(400),
        pinned: i % 50 === 0,
      })),
    );
    await db.table(tableName('invoices', 'invoice')).bulkPut(
      Array.from({ length: N }, (_, i) => ({
        ...envelope('i', i),
        payee: `Payee ${i}`,
        amountMinor: 1000 + i,
        dueDate: day(i),
        status: i % 20 === 0 ? 'open' : 'paid',
        ...(i % 20 === 0 ? {} : { paidAt: day(i) }),
      })),
    );
    await db.table(tableName('browser', 'bookmark')).bulkPut(
      Array.from({ length: N }, (_, i) => ({
        ...envelope('b', i),
        title: `Page ${i}`,
        url: `https://example.org/${i}`,
      })),
    );
    await db.table(tableName('bookmarks', 'item')).bulkPut(
      Array.from({ length: N }, (_, i) => ({
        ...envelope('k', i),
        title: `Item ${i}`,
        kind: i % 25 === 0 ? 'link' : 'article',
        url: `https://example.org/${i}`,
        tags: i % 2 ? ['work'] : [],
        done: i % 3 === 0,
      })),
    );
    save('widgets', {
      rows: N,
      notesMs: await time(loadRecentNotes),
      invoicesMs: await time(loadOpenInvoices),
      browserBookmarksMs: await time(() => loadBookmarkTiles()),
      bookmarkLinksMs: await time(loadLinks),
    });
  });

  it('mail: saveBody with a full cache', async () => {
    const msg = (i: number) => ({
      id: `m${i}`,
      threadId: `t${i}`,
      from: { email: 'a@example.org' },
      to: [{ email: 'b@example.org' }],
      cc: [],
      subject: 'Subject',
      date: i,
      labelIds: [],
      unread: false,
      text: 'body '.repeat(200),
      attachments: [],
      inline: [],
    });
    let i = 0;
    for (; i < 60; i++) await saveBody('acc', msg(i));
    save('mailSaveBody', {
      cached: 60,
      perCallMs: await time(() => saveBody('acc', msg(i++)), 21),
    });
  });

  it('tombstone cleanup: total time and the wait of a write meanwhile', async () => {
    const database = createTestDb();
    const tables = ['notes_note', 'invoices_invoice', 'todos_task', 'people_person'];
    const at = 400 * 24 * 3600_000;
    setNow(() => at);
    for (const name of tables)
      await database
        .table(name)
        .bulkPut(
          Array.from({ length: N }, (_, i) => ({ ...envelope(name, i, i % 2 === 0), title: 'x' })),
        );
    const t0 = performance.now();
    const run = purgeTombstones(database, tables, at);
    // A user edit that arrives right after the cleanup started: how long it waits for the write lock.
    await new Promise((r) => setTimeout(r, 0));
    const w0 = performance.now();
    await database.table(tables[0]!).put({ ...envelope('edit', 0), title: 'edit' });
    const writeWaitMs = round(performance.now() - w0);
    const removed = await run;
    save('tombstones', {
      rows: N * tables.length,
      removed,
      totalMs: round(performance.now() - t0),
      writeWaitMs,
    });
  });

  it('conflict log purge', async () => {
    const database = createTestDb();
    const rows = Number(process.env.CONFLICT_ROWS ?? 20_000);
    await database.table('_conflicts').bulkAdd(
      Array.from({ length: rows }, (_, i) => ({
        at: i * 1000,
        status: i % 3 === 0 ? 'open' : 'dismissed',
        collection: 'notes_note',
        recordId: `n${i}`,
        field: 'title',
        lostValue: 'x',
      })),
    );
    const t0 = performance.now();
    const removed = await purgeConflicts(database, rows * 500 + 31 * 24 * 3600_000);
    save('conflicts', { rows, removed, ms: round(performance.now() - t0) });
  });

  it('plural formatting', async () => {
    const calls = 100_000;
    const ms = await time(() => {
      for (let i = 0; i < calls; i++) plural(i, { one: '# Eintrag', other: '# Einträge' });
    }, 3);
    save('plural', { calls, ms });
  });
});
