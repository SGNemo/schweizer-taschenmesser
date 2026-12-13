import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { STATUS_CODES } from 'node:http';
import { isIP } from 'node:net';
import { join } from 'node:path';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyError, type FastifyInstance, type FastifyRequest } from 'fastify';
import {
  createAuthenticator,
  createFailureLimiter,
  hashToken,
  newDeviceToken,
  type AuthResult,
} from './auth.js';
import { ensureVapidKeys, messageFor, type PushSender } from './push.js';
import {
  defaultDeps as defaultProxyDeps,
  isBlockedAddress,
  proxyFetch,
  ProxyError,
  type ProxyDeps,
  type ProxyKind,
} from './proxy.js';
import type { FieldOp, Store, Vault } from './store.js';

declare module 'fastify' {
  interface FastifyRequest {
    /** Who the bearer token belongs to (set for every authenticated `/v1/` request). */
    auth?: AuthResult;
  }
}

/** Protocol level of this server. 2 adds devices, `/v1/info`, `/v1/status` and Argon2id vaults. */
export const PROTOCOL_VERSION = 2;
export const FEATURES = [
  'devices',
  'stats',
  'vault-v2',
  'device-restore',
  'enc-v2',
  'reset-vault',
] as const;

/**
 * The served PWA's Content-Security-Policy: the desktop shell's (`web/src-tauri/tauri.conf.json`)
 * without `ipc:`, plus `frame-ancestors`. Pictures from the net are never loaded by the page itself.
 */
export const pwaCsp = (inlineScriptHashes: readonly string[] = []) =>
  [
    "default-src 'self'",
    [
      "script-src 'self' 'wasm-unsafe-eval'",
      ...inlineScriptHashes.map((h) => `'sha256-${h}'`),
    ].join(' '),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self' https: http:",
    "worker-src 'self' blob:",
    "manifest-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "form-action 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
  ].join('; ');

/**
 * SHA-256 (base64) of every inline `<script>` of the built pages (the theme loader before first
 * paint). Read once at start: after replacing `WEB_DIR`, restart the server.
 */
function inlineScriptHashes(html: string): string[] {
  const hashes: string[] = [];
  for (const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    hashes.push(createHash('sha256').update(m[1]!).digest('base64'));
  }
  return hashes;
}

/** Feed URLs may carry private tokens: never write the query of `/v1/proxy` to the log. */
export const redactUrl = (url: string): string =>
  url.startsWith('/v1/proxy?') ? '/v1/proxy?url=[redacted]' : url;

const DEVICE_ID_PATTERN = '^[a-z0-9]{1,32}$';
const TOUCH_INTERVAL_MS = 60_000;

export interface AppOptions {
  store: Store;
  tokens: readonly string[];
  /**
   * '*' or an allow-list of origins; unset or empty = no cross-origin access (the bundled PWA is
   * same-origin, the native apps do not use CORS).
   */
  corsOrigins?: '*' | string[];
  /** Built PWA (`web/dist`); served with SPA fallback when set. */
  webDir?: string;
  /** Requests per minute and client address. */
  rateLimit?: number;
  logger?: boolean;
  /** Trust `X-Forwarded-For` (set only behind your own reverse proxy), so limits count real clients. */
  trustProxy?: boolean;
  /** Failed logins per client address and minute before it is blocked (default 20). */
  authFailureLimit?: number;
  /** Clock override for tests. */
  clock?: () => number;
  /** Sends Web Push messages. Without one, push routes still work but nothing is delivered. */
  pushSender?: PushSender;
  /** DNS + HTTP used by `/v1/proxy`; tests inject fakes. */
  proxy?: ProxyDeps;
  /** VAPID keys from the environment; otherwise they are generated once and stored. */
  vapid?: { publicKey?: string; privateKey?: string };
}

export const MAX_OPS_PER_PUSH = 5000;
export const MAX_PULL_LIMIT = 5000;
export const MAX_SCHEDULE_ITEMS = 500;
/** Push subscriptions per device token (shared tokens together); past it the one unused the longest is dropped. */
export const MAX_SUBSCRIPTIONS_PER_OWNER = 20;
/** UTF-8 bytes of one op's JSON value (as stored), not UTF-16 characters. */
export const MAX_VALUE_BYTES = 1_000_000;

const HLC_PATTERN = '^\\d{13}-\\d{4}-[a-z0-9]{1,32}$';
/**
 * Ops stamped further ahead of the server clock than this are refused: one far-future stamp would
 * otherwise be adopted by every device for good (same bound as `web/src/core/db/hlc.ts`).
 */
export const MAX_HLC_DRIFT_MS = 60 * 60 * 1000;
const hlcWall = (hlc: string): number => Number(hlc.slice(0, 13));
/** Client-side ciphertext markers (`web/src/core/sync/crypto.ts`; v2 also binds the HLC); the server never reads further. */
const ENC_PREFIX = 'enc:v1:';
const ENC_V2_PREFIX = 'enc:v2:';

/** A vault as `PUT /v1/vault` and `POST /v1/reset` (feature `reset-vault`) take it. */
const VAULT_SCHEMA = {
  type: 'object',
  required: ['salt', 'check'],
  additionalProperties: false,
  properties: {
    salt: { type: 'string', minLength: 8, maxLength: 256 },
    check: { type: 'string', minLength: 8, maxLength: 1024 },
    v: { enum: [2, 3] },
    kdf: {
      type: 'object',
      required: ['alg', 'm', 't', 'p'],
      additionalProperties: false,
      properties: {
        alg: { const: 'argon2id' },
        m: { type: 'integer', minimum: 8, maximum: 1_048_576 },
        t: { type: 'integer', minimum: 1, maximum: 32 },
        p: { type: 'integer', minimum: 1, maximum: 16 },
      },
    },
  },
} as const;

/** A v2/v3 vault needs its KDF parameters and the other way round. */
const vaultShapeOk = (v: Vault): boolean => (v.v !== undefined) === Boolean(v.kdf);

/**
 * A device's module version row (`_settings/device.<id>`, web `core/db/schema.ts`): every device uploads
 * its own on connect and it holds module versions only, so it does not keep a vault off the server.
 */
const isDeviceVersionRow = (op: Pick<FieldOp, 'collection' | 'id'>): boolean =>
  op.collection === '_settings' && op.id.startsWith('device.');

/** Whether the store holds plain data other than device version rows (read in pages, stops at the first). */
function hasPlainData(store: Store): boolean {
  let since = 0;
  for (;;) {
    const page = store.pull(since, 200);
    if (page.ops.some((op) => !isDeviceVersionRow(op))) return true;
    if (!page.more) return false;
    if (page.cursor <= since) return true;
    since = page.cursor;
  }
}
const isEncrypted = (value: unknown): boolean =>
  typeof value === 'string' && (value.startsWith(ENC_PREFIX) || value.startsWith(ENC_V2_PREFIX));
const isEncryptedV2 = (value: unknown): boolean =>
  typeof value === 'string' && value.startsWith(ENC_V2_PREFIX);

const opSchema = {
  type: 'object',
  required: ['collection', 'id', 'field', 'hlc', 'value'],
  additionalProperties: false,
  properties: {
    collection: { type: 'string', pattern: '^[A-Za-z_][A-Za-z0-9_]{0,63}$' },
    id: { type: 'string', minLength: 1, maxLength: 128 },
    field: { type: 'string', minLength: 1, maxLength: 64 },
    hlc: { type: 'string', pattern: HLC_PATTERN },
    value: {},
  },
} as const;

/** Async because plugins (rate limit!) must be loaded before the routes they protect are added. */
export async function buildApp(opts: AppOptions): Promise<FastifyInstance> {
  const { store } = opts;
  const clock = opts.clock ?? Date.now;
  const authenticate = createAuthenticator(opts.tokens, (h) => {
    const d = store.deviceByTokenHash(h);
    return d && { id: d.id, revoked: d.revoked };
  });
  const failures = createFailureLimiter(opts.authFailureLimit ?? 20, 60_000, clock);
  const lastTouch = new Map<string, number>();
  const app = Fastify({
    logger: opts.logger
      ? {
          serializers: {
            req: (req: FastifyRequest) => ({
              method: req.method,
              url: redactUrl(req.url),
              host: req.host,
              remoteAddress: req.ip,
            }),
          },
        }
      : false,
    trustProxy: opts.trustProxy ?? false,
    bodyLimit: 8 * 1024 * 1024,
    // Reject unknown properties instead of silently stripping them (Fastify's default).
    ajv: { customOptions: { removeAdditional: false } },
  });

  // Unexpected failures never leak `error.message` (paths, SQL, library text); the cause goes to the log
  // (url query redacted by the serializer). Client errors (bad JSON, schema, size) keep Fastify's shape.
  app.setErrorHandler((error: FastifyError, req, reply) => {
    const status = error.statusCode && error.statusCode >= 400 ? error.statusCode : 500;
    if (status >= 500) {
      req.log.error({ err: error }, 'unhandled error');
      return reply.code(500).send({ error: 'internal-error' });
    }
    return reply
      .code(status)
      .send({ statusCode: status, error: STATUS_CODES[status] ?? 'Error', message: error.message });
  });

  await app.register(cors, {
    origin: opts.corsOrigins?.length ? opts.corsOrigins : false,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['authorization', 'content-type', 'if-none-match', 'if-modified-since'],
    exposedHeaders: ['etag', 'last-modified'],
    maxAge: 600,
  });
  await app.register(rateLimit, { max: opts.rateLimit ?? 600, timeWindow: '1 minute' });

  app.addHook('onRequest', async (req, reply) => {
    if (!req.url.startsWith('/v1/')) return;
    reply.header('cache-control', 'no-store');
    reply.header('x-content-type-options', 'nosniff');
    // CORS preflight carries no credentials; the cors plugin answers it before this hook matters.
    if (req.method === 'OPTIONS' || req.url === '/v1/health') return;
    // Valid credentials always pass: the failure limit only slows down wrong guesses, so a client
    // that shares an address with a noisy one (reverse proxy, LAN) is never locked out by it.
    // Guessing stays capped by the per-address request limit above and the token length.
    const who = authenticate(req.headers.authorization);
    if (!who) {
      const wait = failures.blockedFor(req.ip);
      if (wait > 0) {
        return reply.code(429).header('retry-after', wait).send({ error: 'too-many-failures' });
      }
      failures.fail(req.ip);
      return reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'unauthorized' });
    }
    if (who.role === 'revoked') {
      return reply.code(401).header('www-authenticate', 'Bearer').send({ error: 'revoked' });
    }
    req.auth = who;
    if (who.role === 'device') {
      const at = clock();
      if (at - (lastTouch.get(who.deviceId) ?? 0) >= TOUCH_INTERVAL_MS) {
        lastTouch.set(who.deviceId, at);
        store.touchDevice(who.deviceId, at, 'seen');
      }
    }
  });

  app.get('/v1/health', async () => ({ ok: true }));

  app.get('/v1/vault', async () => ({ epoch: store.epoch(), vault: store.vault() }));

  app.put(
    '/v1/vault',
    {
      schema: {
        body: VAULT_SCHEMA,
      },
    },
    async (req, reply) => {
      const body = req.body as Vault;
      if (!vaultShapeOk(body)) return reply.code(400).send({ error: 'bad-vault' });
      // Encryption starts on an empty server only (device version rows aside). The client asks first,
      // but a push can land between its question and this request; plain data beside a vault must not
      // come to exist.
      if (!store.vault() && hasPlainData(store)) {
        return reply.code(409).send({ error: 'not-empty' });
      }
      const created = store.setVault(body);
      if (!created) return reply.code(409).send({ error: 'vault-exists', vault: store.vault() });
      return reply.code(201).send({ epoch: store.epoch() });
    },
  );

  app.post(
    '/v1/push',
    {
      schema: {
        body: {
          type: 'object',
          required: ['ops'],
          additionalProperties: false,
          properties: { ops: { type: 'array', maxItems: MAX_OPS_PER_PUSH, items: opSchema } },
        },
      },
    },
    async (req, reply) => {
      const { ops } = req.body as { ops: FieldOp[] };
      if (ops.some((op) => Buffer.byteLength(JSON.stringify(op.value ?? null)) > MAX_VALUE_BYTES)) {
        return reply.code(413).send({ error: 'value-too-large' });
      }
      // With a vault the server holds ciphertext only: a device without the key (or an old client)
      // must not add plain values. Whole batch, like the LAN hub (`missing-enc`).
      const vault = store.vault();
      if (vault && !ops.every((op) => isEncrypted(op.value))) {
        return reply.code(400).send({ error: 'missing-enc' });
      }
      // A v3 vault holds values bound to their stamps only: an `enc:v1:` value (an app before
      // enc:v2) is refused as a whole. 409, not 400: older clients treat it as a retryable server
      // error and keep their data queued instead of setting records aside.
      if (vault?.v === 3 && !ops.every((op) => isEncryptedV2(op.value))) {
        return reply.code(409).send({ error: 'enc-v2-required' });
      }
      const latest = clock() + MAX_HLC_DRIFT_MS;
      if (ops.some((op) => hlcWall(op.hlc) > latest)) {
        return reply.code(400).send({ error: 'hlc-drift' });
      }
      const { accepted, cursor } = store.push(ops);
      if (req.auth?.role === 'device') store.touchDevice(req.auth.deviceId, clock(), 'push');
      return { epoch: store.epoch(), accepted, cursor };
    },
  );

  app.get(
    '/v1/pull',
    {
      schema: {
        querystring: {
          type: 'object',
          properties: {
            since: { type: 'integer', minimum: 0, default: 0 },
            limit: { type: 'integer', minimum: 1, maximum: MAX_PULL_LIMIT, default: 1000 },
          },
        },
      },
    },
    async (req) => {
      const { since = 0, limit = 1000 } = req.query as { since?: number; limit?: number };
      if (req.auth?.role === 'device') store.touchDevice(req.auth.deviceId, clock(), 'pull');
      return { epoch: store.epoch(), ...store.pull(since, limit) };
    },
  );

  app.post(
    '/v1/reset',
    {
      schema: {
        body: {
          type: 'object',
          required: ['confirm'],
          additionalProperties: false,
          properties: { confirm: { const: 'RESET' }, vault: VAULT_SCHEMA },
        },
      },
    },
    async (req, reply) => {
      // Wiping the data set is an admin action; a device token (possibly stolen) must not do it.
      if (req.auth?.role !== 'admin') return reply.code(403).send({ error: 'forbidden' });
      // With a vault (feature `reset-vault`) the new data set starts encrypted at once: nothing can
      // be pushed between the wipe and the vault ("Verschlüsselung erneuern" re-creates the same
      // vault as `v: 3`, so no `enc:v1:` op ever lands on it).
      const { vault } = req.body as { vault?: Vault };
      if (vault && !vaultShapeOk(vault)) return reply.code(400).send({ error: 'bad-vault' });
      return { epoch: store.reset(vault) };
    },
  );

  /* ---- Protocol info, size and devices (protocol 2) ---- */
  app.get('/v1/info', async (req) => ({
    protocol: PROTOCOL_VERSION,
    features: FEATURES,
    role: req.auth?.role ?? 'admin',
    deviceId: req.auth?.role === 'device' ? req.auth.deviceId : null,
  }));

  app.get('/v1/status', async () => ({
    epoch: store.epoch(),
    ...store.stats(),
    devices: store.listDevices().filter((d) => d.revokedAt === null).length,
  }));

  const deviceView = (d: ReturnType<Store['listDevices']>[number], current?: string) => ({
    ...d,
    current: d.id === current,
  });

  app.get('/v1/devices', async (req) => ({
    devices: store
      .listDevices()
      .map((d) => deviceView(d, req.auth?.role === 'device' ? req.auth.deviceId : undefined)),
  }));

  app.post(
    '/v1/devices',
    {
      schema: {
        body: {
          type: 'object',
          required: ['id', 'name'],
          additionalProperties: false,
          properties: {
            id: { type: 'string', pattern: DEVICE_ID_PATTERN },
            name: { type: 'string', minLength: 1, maxLength: 64 },
          },
        },
      },
    },
    async (req, reply) => {
      // Only the shared (admin) token registers devices; the device then works with its own token.
      if (req.auth?.role !== 'admin') return reply.code(403).send({ error: 'forbidden' });
      const { id, name } = req.body as { id: string; name: string };
      const token = newDeviceToken();
      if (!store.createDevice({ id, name, tokenHash: hashToken(token), at: clock() })) {
        return reply.code(409).send({ error: 'device-exists' });
      }
      return reply.code(201).send({ id, name, token });
    },
  );

  const idParams = {
    type: 'object',
    required: ['id'],
    properties: { id: { type: 'string', pattern: DEVICE_ID_PATTERN } },
  } as const;

  // Token rotation: admin for any device, a device for itself. The old token stops working at once.
  app.post('/v1/devices/:id/rotate', { schema: { params: idParams } }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const own = req.auth?.role === 'device' && req.auth.deviceId === id;
    if (req.auth?.role !== 'admin' && !own) return reply.code(403).send({ error: 'forbidden' });
    const token = newDeviceToken();
    if (!store.rotateDeviceToken(id, hashToken(token))) {
      return reply.code(404).send({ error: 'unknown-device' });
    }
    return { id, token };
  });

  // Locks a device out. Any authenticated device may do it, so a lost phone can be locked from the
  // laptop; devices cannot create devices or reset the server.
  app.delete('/v1/devices/:id', { schema: { params: idParams } }, async (req, reply) => {
    const { id } = req.params as { id: string };
    if (!store.revokeDevice(id, clock())) return reply.code(404).send({ error: 'unknown-device' });
    return { ok: true };
  });

  // Undoes a lock-out: the device's token works again. Only the shared token may do it, so a stolen
  // device token can lock others out but cannot keep them out, nor bring back a locked token.
  app.post('/v1/devices/:id/restore', { schema: { params: idParams } }, async (req, reply) => {
    if (req.auth?.role !== 'admin') return reply.code(403).send({ error: 'forbidden' });
    const { id } = req.params as { id: string };
    if (!store.restoreDevice(id)) return reply.code(404).send({ error: 'unknown-device' });
    return { ok: true };
  });

  const vapid = ensureVapidKeys(store, opts.vapid);
  const subscriptionBody = {
    type: 'object',
    required: ['endpoint', 'keys'],
    additionalProperties: false,
    properties: {
      endpoint: { type: 'string', format: 'uri', pattern: '^https://', maxLength: 1024 },
      keys: {
        type: 'object',
        required: ['p256dh', 'auth'],
        additionalProperties: false,
        properties: {
          p256dh: { type: 'string', minLength: 16, maxLength: 256 },
          auth: { type: 'string', minLength: 8, maxLength: 128 },
        },
      },
    },
  } as const;
  const endpointBody = {
    type: 'object',
    required: ['endpoint'],
    additionalProperties: false,
    properties: { endpoint: { type: 'string', maxLength: 1024 } },
  } as const;

  app.get('/v1/push/key', async () => ({ publicKey: vapid.publicKey }));

  /** The server later connects to the endpoint: it must not point into the local network. */
  async function endpointBlocked(endpoint: string): Promise<boolean> {
    let host: string;
    try {
      host = new URL(endpoint).hostname.replace(/^\[|\]$/g, '');
    } catch {
      return true;
    }
    const resolve = (opts.proxy ?? defaultProxyDeps).resolve;
    const addresses = isIP(host) ? [host] : await resolve(host).catch(() => []);
    return addresses.length === 0 || addresses.some(isBlockedAddress);
  }

  /**
   * Whose subscription this is, for the cap: a device token counts per device (stable across token
   * rotation); the shared tokens count together, so nothing derived from them is stored.
   */
  const subscriptionOwner = (req: FastifyRequest): string =>
    req.auth?.role === 'device' ? `device:${req.auth.deviceId}` : 'admin';

  app.put('/v1/push/subscription', { schema: { body: subscriptionBody } }, async (req, reply) => {
    const { endpoint, keys } = req.body as {
      endpoint: string;
      keys: { p256dh: string; auth: string };
    };
    if (await endpointBlocked(endpoint)) return reply.code(400).send({ error: 'blocked-endpoint' });
    store.upsertSubscription(
      { endpoint, p256dh: keys.p256dh, auth: keys.auth },
      { id: subscriptionOwner(req), at: clock(), keep: MAX_SUBSCRIPTIONS_PER_OWNER },
    );
    return { ok: true };
  });

  app.post('/v1/push/unsubscribe', { schema: { body: endpointBody } }, async (req) => {
    store.removeSubscription((req.body as { endpoint: string }).endpoint);
    return { ok: true };
  });

  app.put(
    '/v1/push/schedule',
    {
      schema: {
        body: {
          type: 'object',
          required: ['endpoint', 'items'],
          additionalProperties: false,
          properties: {
            endpoint: { type: 'string', maxLength: 1024 },
            items: {
              type: 'array',
              maxItems: MAX_SCHEDULE_ITEMS,
              items: {
                type: 'object',
                required: ['key', 'at', 'payload'],
                additionalProperties: false,
                properties: {
                  key: { type: 'string', minLength: 1, maxLength: 200 },
                  at: { type: 'integer', minimum: 0 },
                  payload: { type: 'string', minLength: 1, maxLength: 4000 },
                },
              },
            },
          },
        },
      },
    },
    async (req, reply) => {
      const { endpoint, items } = req.body as {
        endpoint: string;
        items: { key: string; at: number; payload: string }[];
      };
      if (!store.getSubscription(endpoint)) {
        return reply.code(404).send({ error: 'unknown-subscription' });
      }
      return { stored: store.replaceSchedule(endpoint, items, clock()) };
    },
  );

  // Lets the settings page verify the whole chain (server → push service → browser) right away.
  app.post('/v1/push/test', { schema: { body: endpointBody } }, async (req, reply) => {
    const sub = store.getSubscription((req.body as { endpoint: string }).endpoint);
    if (!sub) return reply.code(404).send({ error: 'unknown-subscription' });
    if (!opts.pushSender) return reply.code(503).send({ error: 'push-disabled' });
    try {
      await opts.pushSender.send(
        sub,
        messageFor({
          key: 'test',
          payload: JSON.stringify({
            title: 'Nemo',
            body: 'Push funktioniert.',
            url: '/settings',
          }),
        }),
      );
      return { sent: true };
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) store.removeSubscription(sub.endpoint);
      return reply.code(502).send({ error: 'push-failed', status: status ?? null });
    }
  });

  const PROXY_STATUS: Record<string, number> = {
    'invalid-url': 400,
    blocked: 403,
    'unsupported-type': 415,
    'too-large': 413,
    'too-many-redirects': 502,
    timeout: 504,
    'upstream-error': 502,
  };
  app.get(
    '/v1/proxy',
    {
      // Stricter than the global limit: this route makes the server open outgoing connections.
      config: { rateLimit: { max: 60, timeWindow: '1 minute' } },
      schema: {
        querystring: {
          type: 'object',
          required: ['url'],
          additionalProperties: false,
          properties: {
            url: { type: 'string', minLength: 8, maxLength: 2048 },
            kind: { type: 'string', enum: ['feed', 'page', 'image'] },
          },
        },
      },
    },
    async (req, reply) => {
      const { url, kind: asked } = req.query as { url: string; kind?: string };
      // Only the three known kinds get through, as constants (the schema checks it as well; nothing the
      // caller typed reaches the request options).
      const kind: ProxyKind = asked === 'page' ? 'page' : asked === 'image' ? 'image' : 'feed';
      try {
        const r = await proxyFetch(
          url,
          {
            ifNoneMatch: req.headers['if-none-match'],
            ifModifiedSince: req.headers['if-modified-since'],
          },
          opts.proxy ?? defaultProxyDeps,
          kind,
        );
        if (r.etag) reply.header('etag', r.etag);
        if (r.lastModified) reply.header('last-modified', r.lastModified);
        if (r.status === 304) return reply.code(304).send();
        // Never let a fetched page run as HTML/script on our origin.
        reply.header('content-security-policy', "default-src 'none'; sandbox");
        reply.header('x-content-type-options', 'nosniff');
        return reply
          .code(200)
          .type(r.contentType ?? 'text/plain')
          .send(r.body);
      } catch (e) {
        const code = e instanceof ProxyError ? e.code : 'upstream-error';
        // The status stays 502; the body adds what the host answered (e.g. 404/410 = gone, 5xx = down).
        const upstreamStatus = e instanceof ProxyError ? e.upstreamStatus : undefined;
        return reply
          .code(PROXY_STATUS[code] ?? 502)
          .send(upstreamStatus === undefined ? { error: code } : { error: code, upstreamStatus });
      }
    },
  );

  if (opts.webDir && existsSync(join(opts.webDir, 'index.html'))) {
    // R6 (launch review 2026-11): the served app gets the desktop shell's CSP (without its `ipc:`
    // parts), cannot be framed and is not sniffed; the API keeps its own headers above.
    const pages = readdirSync(opts.webDir).filter((f) => f.endsWith('.html'));
    const csp = pwaCsp([
      ...new Set(
        pages.flatMap((f) => inlineScriptHashes(readFileSync(join(opts.webDir!, f), 'utf8'))),
      ),
    ]);
    app.addHook('onSend', async (req, reply) => {
      if (req.url.startsWith('/v1/')) return;
      reply.header('content-security-policy', csp);
      reply.header('x-content-type-options', 'nosniff');
      reply.header('referrer-policy', 'no-referrer');
    });
    await app.register(fastifyStatic, { root: opts.webDir });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/v1/')) return reply.sendFile('index.html');
      return reply.code(404).send({ error: 'not-found' });
    });
  }

  return app;
}
