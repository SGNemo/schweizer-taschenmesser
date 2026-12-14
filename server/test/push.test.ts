import { createECDH, randomBytes } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import * as webpush from 'web-push';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPushService,
  ensureVapidKeys,
  generateVapidKeys,
  padPrivateKey,
  MAX_ATTEMPTS,
  requestOptions,
  type PushSender,
} from '../src/push.js';
import { MAX_SUBSCRIPTIONS_PER_OWNER } from '../src/app.js';
import { openStore, type Store } from '../src/store.js';
import { auth, setup } from './helpers.js';

const ENDPOINT = 'https://push.example.test/send/abc123';
const subscription = {
  endpoint: ENDPOINT,
  keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) },
};

/** DNS double: the push service resolves to a public address (the default would hit real DNS). */
const publicDns = {
  resolve: async (host: string) => (host === 'push.example.test' ? ['93.184.216.34'] : []),
  fetch: () => Promise.reject(new Error('not used')),
};

let app: FastifyInstance;
let store: Store;
let sent: { endpoint: string; body: string }[];
let sender: PushSender & { fail?: (e: unknown) => void };
let failWith: unknown;

beforeEach(async () => {
  sent = [];
  failWith = undefined;
  sender = {
    async send(target, body) {
      if (failWith) throw failWith;
      sent.push({ endpoint: target.endpoint, body });
    },
  };
  ({ app, store } = await setup({ pushSender: sender, proxy: publicDns }));
});
afterEach(async () => {
  await app.close();
  store.close();
});

const put = (url: string, payload: unknown, headers: Record<string, string> = auth) =>
  app.inject({ method: 'PUT', url, headers, payload: payload as object });
const post = (url: string, payload: unknown, headers: Record<string, string> = auth) =>
  app.inject({ method: 'POST', url, headers, payload: payload as object });
const subscribe = () => put('/v1/push/subscription', subscription);
const schedule = (items: { key: string; at: number; payload: string }[]) =>
  put('/v1/push/schedule', { endpoint: ENDPOINT, items });

describe('push API', () => {
  it('needs the bearer token', async () => {
    for (const [method, url] of [
      ['GET', '/v1/push/key'],
      ['PUT', '/v1/push/subscription'],
      ['POST', '/v1/push/unsubscribe'],
      ['PUT', '/v1/push/schedule'],
      ['POST', '/v1/push/test'],
    ] as const) {
      const res = await app.inject({ method, url, payload: {} });
      expect(res.statusCode, `${method} ${url}`).toBe(401);
    }
  });

  it('refuses endpoints that resolve to the local network, loopback or nothing at all', async () => {
    const localDns = {
      resolve: async (host: string) =>
        host === 'metadata.example.test'
          ? ['169.254.169.254']
          : host === 'mixed.test'
            ? ['93.184.216.34', '10.0.0.5']
            : [],
      fetch: () => Promise.reject(new Error('not used')),
    };
    const local = await setup({ pushSender: sender, proxy: localDns });
    try {
      for (const endpoint of [
        'https://metadata.example.test/send/1',
        'https://mixed.test/send/1',
        'https://unresolvable.test/send/1',
        'https://127.0.0.1/send/1',
        'https://[::1]/send/1',
        'https://192.168.1.20:8443/send/1',
      ]) {
        const res = await local.app.inject({
          method: 'PUT',
          url: '/v1/push/subscription',
          headers: auth,
          payload: { ...subscription, endpoint },
        });
        expect(res.statusCode, endpoint).toBe(400);
        expect(res.json()).toEqual({ error: 'blocked-endpoint' });
        expect(local.store.getSubscription(endpoint)).toBeUndefined();
      }
      // A literal public address needs no lookup.
      const ok = await local.app.inject({
        method: 'PUT',
        url: '/v1/push/subscription',
        headers: auth,
        payload: { ...subscription, endpoint: 'https://93.184.216.34/send/1' },
      });
      expect(ok.statusCode).toBe(200);
    } finally {
      await local.app.close();
      local.store.close();
    }
  });

  it('hands out the VAPID public key, generated once and kept', async () => {
    const first = (await app.inject({ method: 'GET', url: '/v1/push/key', headers: auth })).json<{
      publicKey: string;
    }>();
    expect(first.publicKey).toMatch(/^[A-Za-z0-9_-]{87}$/); // 65 bytes, base64url
    expect(store.vapid()?.publicKey).toBe(first.publicKey);
    const second = (await app.inject({ method: 'GET', url: '/v1/push/key', headers: auth })).json<{
      publicKey: string;
    }>();
    expect(second.publicKey).toBe(first.publicKey);
    expect(JSON.stringify(first)).not.toContain(store.vapid()!.privateKey);
  });

  it('validates subscriptions', async () => {
    expect((await subscribe()).statusCode).toBe(200);
    expect(store.getSubscription(ENDPOINT)).toMatchObject({ p256dh: subscription.keys.p256dh });
    for (const bad of [
      { ...subscription, endpoint: 'http://push.example.test/x' }, // https only
      { ...subscription, endpoint: 'not a url' },
      { endpoint: ENDPOINT },
      { ...subscription, keys: { p256dh: 'x', auth: 'y' } },
      { ...subscription, extra: 1 },
    ]) {
      expect((await put('/v1/push/subscription', bad)).statusCode, JSON.stringify(bad)).toBe(400);
    }
  });

  it('a resubscribe updates the keys instead of duplicating', async () => {
    await subscribe();
    await put('/v1/push/subscription', {
      ...subscription,
      keys: { p256dh: 'C'.repeat(87), auth: 'b'.repeat(22) },
    });
    expect(store.getSubscription(ENDPOINT)?.auth).toBe('b'.repeat(22));
  });

  it('only accepts a schedule for a known subscription', async () => {
    expect((await schedule([{ key: 'k', at: 1, payload: '{}' }])).statusCode).toBe(404);
  });

  it('replaces the schedule: whatever is no longer listed will not fire', async () => {
    await subscribe();
    expect(
      (
        await schedule([
          { key: 'a', at: 100, payload: 'A' },
          { key: 'b', at: 200, payload: 'B' },
        ])
      ).json(),
    ).toEqual({ stored: 2 });
    await schedule([
      { key: 'b', at: 250, payload: 'B2' },
      { key: 'c', at: 300, payload: 'C' },
    ]);
    expect(store.dueItems(10_000, 10).map((i) => [i.key, i.at, i.payload])).toEqual([
      ['b', 250, 'B2'],
      ['c', 300, 'C'],
    ]);
    await schedule([]);
    expect(store.dueItems(10_000, 10)).toEqual([]);
  });

  it('limits size and count', async () => {
    await subscribe();
    const many = Array.from({ length: 501 }, (_, i) => ({ key: `k${i}`, at: 1, payload: 'x' }));
    expect((await schedule(many)).statusCode).toBe(400);
    expect((await schedule([{ key: 'k', at: 1, payload: 'x'.repeat(4001) }])).statusCode).toBe(400);
    expect((await schedule([{ key: 'k', at: -1, payload: 'x' }])).statusCode).toBe(400);
    expect((await schedule([{ key: 'k', at: 1.5, payload: 'x' }])).statusCode).toBe(400);
  });

  it('unsubscribing removes the subscription and its schedule', async () => {
    await subscribe();
    await schedule([{ key: 'a', at: 1, payload: 'A' }]);
    expect((await post('/v1/push/unsubscribe', { endpoint: ENDPOINT })).statusCode).toBe(200);
    expect(store.getSubscription(ENDPOINT)).toBeUndefined();
    expect(store.dueItems(10, 10)).toEqual([]);
  });

  it('sends a test message right away', async () => {
    expect((await post('/v1/push/test', { endpoint: ENDPOINT })).statusCode).toBe(404);
    await subscribe();
    expect((await post('/v1/push/test', { endpoint: ENDPOINT })).json()).toEqual({ sent: true });
    const message = JSON.parse(sent[0]!.body) as { v: number; key: string; payload: string };
    expect(message).toMatchObject({ v: 1, key: 'test' });
    expect(JSON.parse(message.payload)).toMatchObject({ title: 'Nemo' });

    failWith = Object.assign(new Error('gone'), { statusCode: 410 });
    expect((await post('/v1/push/test', { endpoint: ENDPOINT })).statusCode).toBe(502);
    expect(store.getSubscription(ENDPOINT)).toBeUndefined(); // dead subscription cleaned up
  });

  it('reports that push is unavailable without a sender', async () => {
    const plain = await setup({ proxy: publicDns });
    await plain.app.inject({
      method: 'PUT',
      url: '/v1/push/subscription',
      headers: auth,
      payload: subscription,
    });
    const res = await plain.app.inject({
      method: 'POST',
      url: '/v1/push/test',
      headers: auth,
      payload: { endpoint: ENDPOINT },
    });
    expect(res.statusCode).toBe(503);
    await plain.app.close();
    plain.store.close();
  });

  it('a data reset drops schedules but keeps subscriptions', async () => {
    await subscribe();
    await schedule([{ key: 'a', at: 1, payload: 'A' }]);
    await post('/v1/reset', { confirm: 'RESET' });
    expect(store.dueItems(10, 10)).toEqual([]);
    expect(store.getSubscription(ENDPOINT)).toBeDefined();
  });
});

describe('push service', () => {
  const NOW = 1_000_000_000_000;
  let clock = NOW;
  const service = () => createPushService({ store, sender, now: () => clock });

  beforeEach(async () => {
    clock = NOW;
    await subscribe();
  });

  it('sends what is due exactly once, in order', async () => {
    await schedule([
      { key: 'later', at: NOW + 60_000, payload: 'L' },
      { key: 'due2', at: NOW - 1000, payload: 'D2' },
      { key: 'due1', at: NOW - 5000, payload: 'D1' },
    ]);
    const svc = service();
    expect(await svc.tick()).toBe(2);
    expect(sent.map((s) => JSON.parse(s.body).key)).toEqual(['due1', 'due2']);
    expect(await svc.tick()).toBe(0);
    clock = NOW + 61_000;
    expect(await svc.tick()).toBe(1);
    expect(sent.map((s) => JSON.parse(s.body).key)).toEqual(['due1', 'due2', 'later']);
  });

  it('wraps the opaque payload without looking into it', async () => {
    await schedule([{ key: 'k', at: NOW - 1, payload: 'enc:v1:abc:def' }]);
    await service().tick();
    expect(JSON.parse(sent[0]!.body)).toEqual({ v: 1, key: 'k', payload: 'enc:v1:abc:def' });
  });

  it('does not send an item again when a stale schedule is uploaded afterwards', async () => {
    await schedule([{ key: 'k', at: NOW - 1, payload: 'x' }]);
    await service().tick();
    await schedule([
      { key: 'k', at: NOW - 1, payload: 'x' },
      { key: 'j', at: NOW + 1, payload: 'y' },
    ]);
    expect(store.dueItems(NOW + 10, 10).map((i) => i.key)).toEqual(['j']);
  });

  it('drops a subscription the push service reports as gone (404/410)', async () => {
    await schedule([{ key: 'k', at: NOW - 1, payload: 'x' }]);
    failWith = Object.assign(new Error('gone'), { statusCode: 410 });
    expect(await service().tick()).toBe(0);
    expect(store.getSubscription(ENDPOINT)).toBeUndefined();
    expect(store.dueItems(NOW + 10, 10)).toEqual([]);
  });

  it('retries transient failures a few times, then gives up', async () => {
    await schedule([{ key: 'k', at: NOW - 1, payload: 'x' }]);
    failWith = new Error('temporarily unavailable');
    const svc = service();
    for (let i = 0; i < MAX_ATTEMPTS - 1; i++) {
      await svc.tick();
      expect(store.dueItems(NOW + 10, 10)).toHaveLength(1);
    }
    await svc.tick();
    expect(store.dueItems(NOW + 10, 10)).toEqual([]);
    expect(store.getSubscription(ENDPOINT)).toBeDefined(); // a flaky push service is not a dead subscription

    failWith = undefined;
    await schedule([{ key: 'k2', at: NOW - 1, payload: 'y' }]);
    expect(await svc.tick()).toBe(1);
  });

  it('skips notifications that are more than a day late', async () => {
    await schedule([
      { key: 'old', at: NOW - 25 * 3600_000, payload: 'x' },
      { key: 'recent', at: NOW - 3600_000, payload: 'y' },
    ]);
    expect(await service().tick()).toBe(1);
    expect(sent.map((s) => JSON.parse(s.body).key)).toEqual(['recent']);
  });

  it('start/stop run the timer without blocking shutdown', async () => {
    await schedule([{ key: 'k', at: Date.now() - 1, payload: 'x' }]);
    vi.useFakeTimers();
    try {
      const svc = createPushService({ store, sender, intervalMs: 1000 });
      svc.start();
      svc.start(); // idempotent
      await vi.advanceTimersByTimeAsync(1100);
      svc.stop();
      expect(sent).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('push service with several subscriptions', () => {
  const NOW = 1_000_000_000_000;
  const A = 'https://push.example.test/send/a';
  const B = 'https://push.example.test/send/b';
  const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
  let mem: Store;
  let delivered: string[];
  let failFor: Map<string, unknown>;
  const multiSender: PushSender = {
    async send(target, body) {
      const err = failFor.get(target.endpoint);
      if (err) throw err;
      delivered.push(`${target.endpoint}#${(JSON.parse(body) as { key: string }).key}`);
    },
  };
  const svc = (extra: Partial<Parameters<typeof createPushService>[0]> = {}) =>
    createPushService({ store: mem, sender: multiSender, now: () => NOW, ...extra });
  const items = (...ks: string[]) => ks.map((key) => ({ key, at: NOW - 1000, payload: key }));
  const pending = () =>
    mem
      .dueItems(NOW + 10, 100)
      .map((i) => `${i.endpoint}#${i.key}`)
      .sort();

  beforeEach(() => {
    mem = openStore(':memory:');
    delivered = [];
    failFor = new Map();
    mem.upsertSubscription({ endpoint: A, ...keys }, { id: 'admin', at: 1, keep: 20 });
    mem.upsertSubscription({ endpoint: B, ...keys }, { id: 'admin', at: 2, keep: 20 });
  });
  afterEach(() => mem.close());

  it('a gone subscription (410) drops only its own items', async () => {
    mem.replaceSchedule(A, items('a1', 'a2', 'a3'));
    mem.replaceSchedule(B, items('b1', 'b2', 'b3'));
    failFor.set(A, Object.assign(new Error('gone'), { statusCode: 410 }));
    expect(await svc().tick()).toBe(3);
    expect(delivered.sort()).toEqual([`${B}#b1`, `${B}#b2`, `${B}#b3`]);
    expect(mem.getSubscription(A)).toBeUndefined();
    expect(mem.getSubscription(B)).toBeDefined();
    expect(pending()).toEqual([]);
  });

  it('an item without a subscription does not drop other items that failed before', async () => {
    mem.replaceSchedule(A, items('a1'));
    mem.replaceSchedule(B, items('b1', 'b2'));
    failFor.set(B, new Error('temporarily unavailable'));
    await svc().tick(); // every item has one failed attempt now
    expect(delivered).toEqual([`${A}#a1`]);
    expect(pending()).toEqual([`${B}#b1`, `${B}#b2`]); // one failed attempt each
    // Items left behind for an endpoint whose subscription is gone: the first one is dropped
    // after one try, and that must not take B's items (which have one attempt too) along.
    const C = 'https://push.example.test/send/c';
    mem.replaceSchedule(C, items('c1', 'c2'));
    mem.markFailed(C, 'c1', 1);
    expect(pending()).toEqual([`${B}#b1`, `${B}#b2`, `${C}#c2`]);
    failFor.clear();
    expect(await svc().tick()).toBe(2);
    expect(delivered.sort()).toEqual([`${A}#a1`, `${B}#b1`, `${B}#b2`]);
    expect(pending()).toEqual([]); // c2 dropped after one try, b1, b2 sent
  });

  it('keeps transient failures of one item away from the others', async () => {
    mem.replaceSchedule(A, items('a1'));
    mem.replaceSchedule(B, items('b1'));
    failFor.set(A, new Error('temporarily unavailable'));
    for (let i = 0; i < MAX_ATTEMPTS; i++) await svc().tick();
    expect(delivered).toEqual([`${B}#b1`]);
    expect(pending()).toEqual([]); // a1 exhausted its attempts
    mem.replaceSchedule(B, items('b2'));
    failFor.set(B, new Error('temporarily unavailable'));
    await svc().tick();
    mem.replaceSchedule(A, items('a2'));
    failFor.set(A, new Error('temporarily unavailable'));
    await svc().tick();
    expect(pending()).toEqual([`${A}#a2`, `${B}#b2`]);
  });

  it('sends a few at once, never more', async () => {
    mem.replaceSchedule(A, items(...Array.from({ length: 12 }, (_, i) => `k${i}`)));
    let inFlight = 0;
    let peak = 0;
    const slow: PushSender = {
      async send() {
        inFlight++;
        peak = Math.max(peak, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        inFlight--;
      },
    };
    const service = createPushService({ store: mem, sender: slow, now: () => NOW, concurrency: 3 });
    expect(await service.tick()).toBe(12);
    expect(peak).toBe(3);
  });

  it('starts no new send once the time budget is spent; the rest stays due', async () => {
    mem.replaceSchedule(A, items('k1', 'k2', 'k3'));
    let clock = NOW;
    const slow: PushSender = {
      async send() {
        clock += 40_000; // every send takes 40 s
      },
    };
    const service = createPushService({
      store: mem,
      sender: slow,
      now: () => clock,
      concurrency: 1,
      budgetMs: 60_000,
    });
    expect(await service.tick()).toBe(2);
    expect(mem.dueItems(clock, 10).map((i) => i.key)).toEqual(['k3']);
  });
});

describe('push subscriptions per token', () => {
  it(`keeps at most ${MAX_SUBSCRIPTIONS_PER_OWNER} per owner and drops the one unused the longest`, async () => {
    let clock = 1_000;
    const own = await setup({ pushSender: sender, proxy: publicDns, clock: () => clock });
    const at = (i: number) => `https://push.example.test/send/n${i}`;
    const subscribeAs = (i: number, headers = auth) =>
      own.app.inject({
        method: 'PUT',
        url: '/v1/push/subscription',
        headers,
        payload: { endpoint: at(i), keys: subscription.keys },
      });
    for (let i = 0; i < MAX_SUBSCRIPTIONS_PER_OWNER; i++) {
      clock++;
      expect((await subscribeAs(i)).statusCode).toBe(200);
    }
    // Uploading a schedule counts as use: n0 is now the most recently used one.
    clock++;
    await own.app.inject({
      method: 'PUT',
      url: '/v1/push/schedule',
      headers: auth,
      payload: { endpoint: at(0), items: [{ key: 'k', at: 1, payload: 'x' }] },
    });
    clock++;
    expect((await subscribeAs(MAX_SUBSCRIPTIONS_PER_OWNER)).statusCode).toBe(200);
    expect(own.store.getSubscription(at(0))).toBeDefined();
    expect(own.store.getSubscription(at(1))).toBeUndefined(); // the one unused the longest
    expect(own.store.getSubscription(at(MAX_SUBSCRIPTIONS_PER_OWNER))).toBeDefined();

    // Another token has its own allowance.
    const created = await own.app.inject({
      method: 'POST',
      url: '/v1/devices',
      headers: auth,
      payload: { id: 'phone0000001', name: 'Phone' },
    });
    const device = { authorization: `Bearer ${(created.json() as { token: string }).token}` };
    clock++;
    expect((await subscribeAs(100, device)).statusCode).toBe(200);
    expect(own.store.getSubscription(at(2))).toBeDefined();
    await own.app.close();
    own.store.close();
  });
});

describe('VAPID keys', () => {
  it('are P-256 keys in base64url', () => {
    const keys = generateVapidKeys();
    expect(Buffer.from(keys.publicKey, 'base64url')).toHaveLength(65);
    expect(Buffer.from(keys.publicKey, 'base64url')[0]).toBe(4); // uncompressed point
    expect(Buffer.from(keys.privateKey, 'base64url')).toHaveLength(32);
  });

  it('come from the environment when given, else persist in the database', () => {
    const mem = openStore(':memory:');
    const generated = ensureVapidKeys(mem);
    expect(ensureVapidKeys(mem)).toEqual(generated);
    expect(ensureVapidKeys(mem, { publicKey: 'P', privateKey: 'S' })).toEqual({
      publicKey: 'P',
      privateKey: 'S',
    });
    expect(mem.vapid()).toEqual(generated); // the environment does not overwrite the stored pair
    mem.close();
  });
});

describe('VAPID private key length', () => {
  it('pads a scalar with leading zero bytes to 32 bytes', () => {
    const short = Buffer.from([1, 2, 3]);
    expect(padPrivateKey(short)).toHaveLength(32);
    expect(padPrivateKey(short).subarray(29)).toEqual(short);
    expect(padPrivateKey(Buffer.alloc(32, 7))).toHaveLength(32);
  });
  it('every generated key decodes to 32 bytes', () => {
    for (let i = 0; i < 600; i++)
      expect(Buffer.from(generateVapidKeys().privateKey, 'base64url')).toHaveLength(32);
  });
});

describe('web-push request', () => {
  it('is encrypted for the subscription and signed with VAPID', () => {
    const browser = createECDH('prime256v1');
    browser.generateKeys();
    const details = webpush.generateRequestDetails(
      {
        endpoint: 'https://push.example.test/send/1',
        keys: {
          p256dh: browser.getPublicKey().toString('base64url'),
          auth: randomBytes(16).toString('base64url'),
        },
      },
      JSON.stringify({ v: 1, key: 'k', payload: 'hello' }),
      requestOptions(generateVapidKeys(), 'mailto:test@example.com'),
    ) as { method: string; headers: Record<string, string>; body: Buffer; endpoint: string };
    expect(details.method).toBe('POST');
    expect(details.headers['Content-Encoding']).toBe('aes128gcm');
    expect(details.headers.Authorization).toMatch(/^vapid t=.+, k=.+/);
    expect(Number(details.headers.TTL)).toBe(3600);
    expect(details.body.includes(Buffer.from('hello'))).toBe(false); // ciphertext, not plaintext
  });
});
