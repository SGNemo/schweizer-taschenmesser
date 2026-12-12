/**
 * Web Push: the app uploads its upcoming notifications (time + opaque payload); this service sends
 * each one to the browser's push service at its time, so reminders arrive while the app is closed.
 * The payload is opaque to the server – with end-to-end encryption the client encrypts it.
 */
import { createECDH } from 'node:crypto';
import * as webpush from 'web-push';
import type { ScheduledPush, Store } from './store.js';
import { lookup as dnsLookup } from 'node:dns';
import { Agent } from 'node:https';
import { isBlockedAddress } from './proxy.js';

export interface VapidKeys {
  publicKey: string;
  privateKey: string;
}

/** Left-pads a P-256 private scalar to 32 bytes. */
export function padPrivateKey(key: Buffer): Buffer {
  return key.length >= 32 ? key : Buffer.concat([Buffer.alloc(32 - key.length), key]);
}

/** A P-256 key pair in the base64url form the Web Push protocol (VAPID) uses. */
export function generateVapidKeys(): VapidKeys {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  return {
    publicKey: ecdh.getPublicKey().toString('base64url'),
    // getPrivateKey() drops leading zero bytes (1 in 256 keys); VAPID needs exactly 32 bytes.
    privateKey: padPrivateKey(ecdh.getPrivateKey()).toString('base64url'),
  };
}

/** Keys from the environment win; otherwise they are generated once and kept in the database. */
export function ensureVapidKeys(
  store: Store,
  fromEnv?: { publicKey?: string; privateKey?: string },
): VapidKeys {
  if (fromEnv?.publicKey && fromEnv.privateKey) {
    return { publicKey: fromEnv.publicKey, privateKey: fromEnv.privateKey };
  }
  const existing = store.vapid();
  if (existing) return existing;
  const keys = generateVapidKeys();
  store.setVapid(keys);
  return keys;
}

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushSender {
  /** Rejects with an error carrying `statusCode` (404/410 = the subscription is gone). */
  send(target: PushTarget, body: string): Promise<void>;
}

type LookupAddress = { address: string; family: number };
type LookupCallback = (
  err: NodeJS.ErrnoException | null,
  address?: string | LookupAddress[],
  family?: number,
) => void;
type LookupFn = (host: string, options: object, callback: LookupCallback) => void;

/**
 * R8 (launch review 2026-11): the endpoint was checked for private addresses only when it was
 * stored, so a name that resolves differently later (DNS rebinding) reached the home network at
 * send time. This lookup sits in the push agent's connection: every answer must be public, or the
 * connection is not made. (An IP literal was checked when it was stored; an IPv6 literal reaches this
 * lookup in brackets since web-push 4 and fails here, closed.)
 */
export function publicOnlyLookup(lookup: LookupFn = dnsLookup as unknown as LookupFn) {
  return (host: string, options: { all?: boolean } | undefined, callback: LookupCallback) => {
    lookup(host, { ...(options ?? {}), all: true }, (err, addresses) => {
      if (err) return callback(err);
      const list = (addresses ?? []) as LookupAddress[];
      if (list.length === 0 || list.some((a) => isBlockedAddress(a.address))) {
        return callback(Object.assign(new Error('blocked-address'), { code: 'EBLOCKED' }));
      }
      if (options?.all) return callback(null, list);
      return callback(null, list[0]!.address, list[0]!.family);
    });
  };
}

const pushAgent = new Agent({ lookup: publicOnlyLookup() as never });

export function requestOptions(keys: VapidKeys, subject: string): webpush.RequestOptions {
  return {
    vapidDetails: { subject, ...keys },
    TTL: 60 * 60,
    urgency: 'normal',
    timeout: 10_000,
    agent: pushAgent,
  };
}

export function createWebPushSender(keys: VapidKeys, subject: string): PushSender {
  const options = requestOptions(keys, subject);
  return {
    async send(target, body) {
      await webpush.sendNotification(
        { endpoint: target.endpoint, keys: { p256dh: target.p256dh, auth: target.auth } },
        body,
        options,
      );
    },
  };
}

/** What the service worker receives. */
export function messageFor(item: Pick<ScheduledPush, 'key' | 'payload'>): string {
  return JSON.stringify({ v: 1, key: item.key, payload: item.payload });
}

const STALE_MS = 24 * 60 * 60 * 1000;
const SENT_MEMORY_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_ATTEMPTS = 5;
/** Sends in flight at once: one slow push service must not hold back everybody else. */
export const SEND_CONCURRENCY = 5;
/** No new send starts after this much of a tick; the rest stays due for the next tick. */
export const TICK_BUDGET_MS = 60_000;

export interface PushService {
  /** Sends everything that is due; returns the number of notifications delivered. */
  tick(): Promise<number>;
  start(): void;
  stop(): void;
}

export function createPushService(opts: {
  store: Store;
  sender: PushSender;
  now?: () => number;
  intervalMs?: number;
  onError?: (e: unknown) => void;
  concurrency?: number;
  budgetMs?: number;
}): PushService {
  const { store, sender } = opts;
  const now = opts.now ?? Date.now;
  const concurrency = opts.concurrency ?? SEND_CONCURRENCY;
  const budgetMs = opts.budgetMs ?? TICK_BUDGET_MS;
  let timer: NodeJS.Timeout | undefined;
  let running = false;

  async function tick(): Promise<number> {
    if (running) return 0;
    running = true;
    try {
      const at = now();
      // Notifications that are more than a day late are not worth showing any more.
      store.purgePush(at, at - STALE_MS, at - SENT_MEMORY_MS);
      let delivered = 0;
      const queue = store.dueItems(at, 100);
      const deadline = at + budgetMs;
      const sendOne = async (item: ScheduledPush) => {
        const sub = store.getSubscription(item.endpoint);
        if (!sub) {
          // Only this item: other subscriptions' items are none of its business.
          store.markFailed(item.endpoint, item.key, 1);
          return;
        }
        try {
          await sender.send(sub, messageFor(item));
          store.markSent(item.endpoint, item.key, at);
          delivered++;
        } catch (e) {
          const status = (e as { statusCode?: number }).statusCode;
          if (status === 404 || status === 410) store.removeSubscription(item.endpoint);
          else store.markFailed(item.endpoint, item.key, MAX_ATTEMPTS);
          opts.onError?.(e);
        }
      };
      // A few workers take items in due order; each item is handled by exactly one of them.
      const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          await sendOne(item);
          if (now() >= deadline) return;
        }
      };
      // allSettled: a store error in one worker must not end the tick while others still send.
      const results = await Promise.allSettled(
        Array.from({ length: Math.min(concurrency, queue.length) }, worker),
      );
      const failed = results.find((r) => r.status === 'rejected');
      if (failed) throw failed.reason;
      return delivered;
    } finally {
      running = false;
    }
  }

  return {
    tick,
    start() {
      if (timer) return;
      timer = setInterval(
        () => void tick().catch((e) => opts.onError?.(e)),
        opts.intervalMs ?? 30_000,
      );
      timer.unref();
    },
    stop() {
      if (timer) clearInterval(timer);
      timer = undefined;
    },
  };
}
