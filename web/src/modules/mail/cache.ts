/**
 * The mail cache: only what the screens need (thread headers for the lists, opened messages), sealed
 * with the device key, local to this device, bounded and deletable. Nothing here is synced or backed up.
 */
import { openJson, sealJson } from '@/core/crypto/aead';
import { notDeleted } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { getDeviceKey } from '@/core/secrets/deviceKey';
import { now } from '@/core/time/now';
import type { MailMessage, MailThreadSummary } from '@/core/mail/types';
import { bodyRepo, threadRepo } from './repo';
import { threadMetaSchema, type CachedBody, type CachedThread, type ThreadMeta } from './schema';
import { dropSearchIndex, touchSearchIndex } from './searchMemory';

export const DEMO_ACCOUNT = 'demo';
/** The invented own address of the demo mailbox (`seed.ts` ME): a reply of one's own never names a ToDo. */
export const DEMO_EMAIL = 'test@example.org';
/** Headers per account: enough for the search on this device to reach back months (≈ 1 KB each, sealed). */
const MAX_THREADS = 1000;
const MAX_BODIES = 60;

const threadId = (accountKey: string, id: string) => `${accountKey}|${id}`;

/** The newest message carries `SENT` (labels of that message only, never the thread's union). */
export const lastFromMe = (t: MailThreadSummary): boolean => !!t.lastLabelIds?.includes('SENT');

/**
 * Saves thread headers. `list: true` only from the mail list (`useMailbox`, the person opened or refreshed
 * it): then the device-local `lastFromMe` flag is kept; every other caller (the background check) never sets it.
 */
export async function saveThreads(
  accountKey: string,
  threads: MailThreadSummary[],
  opts: { list?: boolean } = {},
): Promise<void> {
  if (threads.length === 0) return;
  const key = await getDeviceKey();
  for (const t of threads) {
    const id = threadId(accountKey, t.id);
    const meta: ThreadMeta = {
      from: t.from,
      subject: t.subject,
      snippet: t.snippet,
      messageCount: t.messageCount,
      hasAttachment: t.hasAttachment,
      labelIds: t.labelIds,
      ...(t.personal !== undefined ? { personal: t.personal } : {}),
      ...(t.lastMessageId ? { lastMessageId: t.lastMessageId } : {}),
      ...(opts.list && lastFromMe(t) ? { lastFromMe: true as const } : {}),
    };
    await threadRepo.upsert(id, {
      accountKey,
      threadId: t.id,
      sortKey: t.date,
      unread: t.unread,
      inbox: t.labelIds.includes('INBOX'),
      sealed: await sealJson(key, id, meta),
    });
  }
  await trim(accountKey);
  touchSearchIndex();
}

/** Keeps the newest `MAX_THREADS` headers per account. */
async function trim(accountKey: string): Promise<void> {
  // Through the account index, a key count first (cache rows are only ever purged, never left as tombstones, so the
  // count is exact): the rows are only read when there are too many.
  const ofAccount = threadRepo.table.where('accountKey').equals(accountKey);
  if ((await ofAccount.count()) <= MAX_THREADS) return;
  const rows = (await ofAccount.toArray()).filter(notDeleted);
  rows.sort((a, b) => b.sortKey - a.sortKey);
  await threadRepo.purge(rows.slice(MAX_THREADS).map((r) => r.id));
}

export interface CachedThreadView extends MailThreadSummary {
  /** True for seed rows (invented mails). */
  demo: boolean;
  /** The newest message is the person's own (see `ThreadMeta.lastFromMe`). */
  lastFromMe?: true;
}

/** Cached headers of an account, newest first; optionally only those carrying a label. */
export async function loadThreads(
  accountKey: string,
  opts: { labelId?: string; limit?: number } = {},
): Promise<CachedThreadView[]> {
  // Through the account index: the other accounts' rows are never read.
  const rows = (await threadRepo.table.where('accountKey').equals(accountKey).toArray()).filter(
    (r) => r.deletedAt === null,
  );
  rows.sort((a, b) => b.sortKey - a.sortKey);
  // The key is only fetched for a sealed row: it exists by then, so this stays a plain read (this
  // function also runs inside a Dexie live query, where creating the key would be a forbidden write).
  let key: CryptoKey | undefined;
  const out: CachedThreadView[] = [];
  for (const r of rows) {
    let meta: ThreadMeta | undefined = r.demo;
    if (!meta && r.sealed) {
      try {
        key ??= await getDeviceKey();
        meta = threadMetaSchema.parse(await openJson(key, r.id, r.sealed));
      } catch {
        continue; // sealed with a key this device no longer has: unreadable, so not shown
      }
    }
    if (!meta) continue;
    if (opts.labelId && !meta.labelIds.includes(opts.labelId)) continue;
    out.push({
      id: r.threadId,
      date: r.sortKey,
      unread: r.unread,
      ...meta,
      demo: r.demo !== undefined,
    });
    if (opts.limit && out.length >= opts.limit) break;
  }
  return out;
}

/** A cached header row as the list shows it, read through the device key; undefined when unreadable here. */
async function viewOf(r: Stored<CachedThread>): Promise<CachedThreadView | undefined> {
  let meta: ThreadMeta | undefined = r.demo;
  if (!meta && r.sealed) {
    try {
      meta = threadMetaSchema.parse(await openJson(await getDeviceKey(), r.id, r.sealed));
    } catch {
      return undefined; // sealed with a key this device no longer has
    }
  }
  if (!meta) return undefined;
  return { id: r.threadId, date: r.sortKey, unread: r.unread, ...meta, demo: r.demo !== undefined };
}

/**
 * A thread for its plan row (package 4c): the first of the accounts whose cache holds it, its header and its cached
 * messages, oldest first. Every Dexie read comes before the first decrypt, so a live query around this sees later
 * changes to these rows (an await outside Dexie ends its tracking). Thread ids are the provider's, unique per account;
 * the first account that holds one wins.
 */
export async function loadPlanThread(
  accountKeys: string[],
  thread: string,
): Promise<{ accountKey: string; view: CachedThreadView; messages: MailMessage[] } | undefined> {
  const heads = await Promise.all(accountKeys.map((k) => threadRepo.get(threadId(k, thread))));
  // Through the thread index: a write to another thread's body does not wake this query.
  const bodies = (await bodyRepo.table.where('threadId').equals(thread).toArray()).filter(
    (r) => r.deletedAt === null,
  );
  for (const [i, head] of heads.entries()) {
    if (!head || head.deletedAt !== null) continue;
    const view = await viewOf(head);
    if (!view) continue;
    const accountKey = accountKeys[i]!;
    const messages: MailMessage[] = [];
    for (const r of bodies.filter((b) => b.accountKey === accountKey)) {
      const m = await bodyOf(r);
      if (m) messages.push(m);
    }
    return { accountKey, view, messages: messages.sort((a, b) => a.date - b.date) };
  }
  return undefined;
}

/**
 * After a confirmed change at the service (mark read, archive, label, trash): the same change in the
 * saved header, so the list is right before the next refresh. A thread that left the inbox keeps its row
 * (it still belongs to other labels).
 */
export async function patchCachedThread(
  accountKey: string,
  thread: string,
  change: { addLabelIds?: string[]; removeLabelIds?: string[] },
): Promise<void> {
  const id = threadId(accountKey, thread);
  const row = await threadRepo.get(id);
  if (!row) return;
  let meta: ThreadMeta | undefined = row.demo;
  const key = await getDeviceKey();
  if (!meta && row.sealed) {
    try {
      meta = threadMetaSchema.parse(await openJson(key, id, row.sealed));
    } catch {
      return;
    }
  }
  if (!meta) return;
  const labels = new Set(meta.labelIds);
  for (const l of change.removeLabelIds ?? []) labels.delete(l);
  for (const l of change.addLabelIds ?? []) labels.add(l);
  const next = { ...meta, labelIds: [...labels] };
  await threadRepo.update(id, {
    unread: labels.has('UNREAD'),
    inbox: labels.has('INBOX'),
    ...(row.demo ? { demo: next } : { sealed: await sealJson(key, id, next) }),
  });
  touchSearchIndex();
}

export async function saveBody(accountKey: string, message: MailMessage): Promise<void> {
  const id = threadId(accountKey, message.id);
  const key = await getDeviceKey();
  await bodyRepo.upsert(id, {
    accountKey,
    messageId: message.id,
    threadId: message.threadId,
    sortKey: now(),
    sealed: await sealJson(key, id, message),
  });
  // A key count first (no row is read; cache rows are only ever purged, never left as tombstones); only past the cap
  // the oldest keys, through the `sortKey` index.
  if ((await bodyRepo.table.orderBy('sortKey').count()) > MAX_BODIES) {
    const old = await bodyRepo.table.orderBy('sortKey').reverse().offset(MAX_BODIES).primaryKeys();
    await bodyRepo.purge(old);
  }
  touchSearchIndex();
}

export async function loadBody(
  accountKey: string,
  messageId: string,
): Promise<MailMessage | undefined> {
  const row = await bodyRepo.get(threadId(accountKey, messageId));
  return row ? bodyOf(row) : undefined;
}

/** A cached body row as a message: demo rows as they are, sealed ones through the device key. */
async function bodyOf(row: Stored<CachedBody>): Promise<MailMessage | undefined> {
  if (row.demo)
    return {
      id: row.messageId,
      threadId: row.threadId,
      from: row.demo.from,
      to: row.demo.to,
      cc: [],
      subject: row.demo.subject,
      date: row.demo.date,
      labelIds: [],
      unread: false,
      text: row.demo.text,
      html: row.demo.html,
      attachments: [],
      inline: [],
    };
  if (!row.sealed) return undefined;
  try {
    return (await openJson(await getDeviceKey(), row.id, row.sealed)) as MailMessage;
  } catch {
    return undefined;
  }
}

export async function cacheStats(): Promise<{ threads: number; bodies: number }> {
  const [threads, bodies] = await Promise.all([
    threadRepo
      .active()
      .filter((r) => r.demo === undefined)
      .count(),
    bodyRepo
      .active()
      .filter((r) => r.demo === undefined)
      .count(),
  ]);
  return { threads, bodies };
}

/** Deletes cached mail (all accounts, or one). Seed rows stay. */
export async function clearMailCache(accountKey?: string): Promise<void> {
  const mine = <T extends { accountKey: string; demo?: unknown }>(r: T) =>
    r.demo === undefined && (accountKey === undefined || r.accountKey === accountKey);
  const threads = await threadRepo.table.toCollection().filter(mine).primaryKeys();
  const bodies = await bodyRepo.table.toCollection().filter(mine).primaryKeys();
  await threadRepo.purge(threads as string[]);
  await bodyRepo.purge(bodies as string[]);
  // The search index is built from these rows: its copy in memory goes with them.
  dropSearchIndex();
}

/** Cached bodies of one thread (seed rows and opened messages), oldest first. */
export async function loadThreadBodies(accountKey: string, thread: string): Promise<MailMessage[]> {
  const rows = await bodyRepo
    .active()
    .filter((r) => r.accountKey === accountKey && r.threadId === thread)
    .toArray();
  const out: MailMessage[] = [];
  for (const r of rows) {
    const m = await loadBody(accountKey, r.messageId);
    if (m) out.push(m);
  }
  return out.sort((a, b) => a.date - b.date);
}
