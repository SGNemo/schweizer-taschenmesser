import { describe, expect, it } from 'vitest';
import { EncFormatRequired } from '../types';
import { BlockedError } from '@/core/platform/blocked';
import { normalizeServerUrl, SelfHostedAdapter } from './selfHosted';

const HLC = '1800000000000-0000-aaaa0001';
const goodOp = { collection: 'todos_task', id: 'r1', field: 'title', hlc: HLC, value: 'x' };
const goodPage = { epoch: 'e1', ops: [goodOp], cursor: 1, more: false };

/** An adapter whose server answers every request with `body` (status 200 unless given). */
function adapter(body: unknown, status = 200) {
  const fetchFn: typeof fetch = async () =>
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  return new SelfHostedAdapter('https://sync.example', 'tok', fetchFn);
}

describe('SelfHostedAdapter and the native app', () => {
  it('reports an address the user did not allow as blocked, not as unreachable', async () => {
    const refused: typeof fetch = async () => {
      throw new BlockedError();
    };
    const a = new SelfHostedAdapter('http://192.168.1.10:8787', 'tok', refused);
    await expect(a.pull(0, 100)).rejects.toMatchObject({ code: 'blocked' });
    await expect(a.health()).rejects.toMatchObject({ code: 'blocked' });
    const down: typeof fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    await expect(
      new SelfHostedAdapter('http://192.168.1.10:8787', 'tok', down).health(),
    ).rejects.toMatchObject({ code: 'network' });
  });
});

describe('SelfHostedAdapter validates server responses', () => {
  it('accepts a well-formed pull page', async () => {
    await expect(adapter(goodPage).pull(0, 100)).resolves.toEqual(goodPage);
  });

  it.each([
    ['non-JSON body', 'not json'],
    ['missing cursor', { epoch: 'e1', ops: [], more: false }],
    ['NaN-prone cursor', { ...goodPage, cursor: 'abc' }],
    ['negative cursor', { ...goodPage, cursor: -1 }],
    ['non-array ops', { ...goodPage, ops: {} }],
    ['non-string id', { ...goodPage, ops: [{ ...goodOp, id: 42 }] }],
    ['bad collection', { ...goodPage, ops: [{ ...goodOp, collection: '../x' }] }],
    ['bad hlc', { ...goodPage, ops: [{ ...goodOp, hlc: 'yesterday' }] }],
    ['overlong field', { ...goodPage, ops: [{ ...goodOp, field: 'f'.repeat(65) }] }],
    ['more is not boolean', { ...goodPage, more: 'yes' }],
    ['empty epoch', { ...goodPage, epoch: '' }],
  ])('rejects a pull page with %s as a server error', async (_name, body) => {
    await expect(adapter(body).pull(0, 100)).rejects.toMatchObject({ code: 'server' });
  });

  it('validates push, vault, info, device and status answers', async () => {
    await expect(adapter({ epoch: 'e1' }).push([])).resolves.toEqual({ epoch: 'e1' });
    await expect(adapter({ nope: 1 }).push([])).rejects.toMatchObject({ code: 'server' });

    await expect(adapter({ epoch: 'e1', vault: null }).getVault()).resolves.toEqual({
      epoch: 'e1',
      vault: null,
    });
    await expect(adapter({ epoch: 'e1', vault: { salt: 1 } }).getVault()).rejects.toMatchObject({
      code: 'server',
    });

    await expect(adapter({ protocol: 'two' }).info()).rejects.toMatchObject({ code: 'server' });
    await expect(adapter({}, 404).info()).resolves.toBeUndefined();

    await expect(
      adapter({ token: 7 }).registerDevice({ id: 'a', name: 'A' }),
    ).rejects.toMatchObject({ code: 'server' });
    await expect(adapter({ token: 7 }).rotateDevice('a')).rejects.toMatchObject({ code: 'server' });
    await expect(adapter({ devices: 'none' }).listDevices()).rejects.toMatchObject({
      code: 'server',
    });
    await expect(adapter({ epoch: 'e1', fields: -1 }).status()).rejects.toMatchObject({
      code: 'server',
    });
  });
});

describe('SelfHostedAdapter maps a refused clock', () => {
  it("turns the server's hlc-drift answer into the clock error code", async () => {
    await expect(adapter({ error: 'hlc-drift' }, 400).push([])).rejects.toMatchObject({
      code: 'clock',
    });
  });

  it("turns the server's missing-enc answer (plain push beside a vault) into no-key", async () => {
    await expect(adapter({ error: 'missing-enc' }, 400).push([])).rejects.toMatchObject({
      code: 'no-key',
    });
  });

  it('other 400 answers and 413 are refusals that a retry cannot heal', async () => {
    await expect(adapter({ error: 'bad-request' }, 400).push([])).rejects.toMatchObject({
      code: 'refused',
    });
    await expect(adapter({ error: 'value-too-large' }, 413).push([])).rejects.toMatchObject({
      code: 'refused',
      message: 'value-too-large',
    });
    // a proxy's own 413 page is no JSON: about the request body, not a value
    await expect(adapter('<html>too large</html>', 413).push([])).rejects.toMatchObject({
      code: 'refused',
      message: 'body-too-large',
    });
    await expect(adapter('<html>bad</html>', 400).push([])).rejects.toMatchObject({
      code: 'refused',
      message: 'HTTP 400',
    });
  });

  it('only a push is refused: a 400 elsewhere stays a server error, as before', async () => {
    await expect(adapter({ error: 'bad-request' }, 400).pull(0, 10)).rejects.toMatchObject({
      code: 'server',
    });
    await expect(
      adapter({ error: 'bad-vault' }, 400).putVault({ salt: 's', check: 'c' }),
    ).rejects.toMatchObject({
      code: 'server',
    });
  });

  it('a 5xx stays a server error (retried)', async () => {
    await expect(adapter({ error: 'internal' }, 500).push([])).rejects.toMatchObject({
      code: 'server',
    });
  });
});

/** An adapter that notes every request and answers all of them the same way. */
function recording(status: number, body: unknown = {}) {
  const calls: { url: string; method: string; body: unknown; auth: string | null }[] = [];
  const fetchFn: typeof fetch = async (input, init) => {
    calls.push({
      url: String(input),
      method: init?.method ?? 'GET',
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
      auth: new Headers(init?.headers).get('authorization'),
    });
    return new Response(JSON.stringify(body), { status });
  };
  return { a: new SelfHostedAdapter('https://sync.example/', 'tok', fetchFn), calls };
}

describe('SelfHostedAdapter: access, devices, vault', () => {
  it.each([
    [401, { error: 'revoked' }, 'revoked'],
    [401, { error: 'unauthorized' }, 'unauthorized'],
    [401, {}, 'unauthorized'],
    [429, {}, 'rate-limited'],
  ])('HTTP %i %o is the error code %s', async (status, body, code) => {
    await expect(adapter(body, status).pull(0, 10)).rejects.toMatchObject({ code });
  });

  it('a push the vault refuses asks for the new format; any other 409 is a server error', async () => {
    await expect(adapter({ error: 'enc-v2-required' }, 409).push([])).rejects.toBeInstanceOf(
      EncFormatRequired,
    );
    await expect(adapter('no json', 409).push([])).rejects.toMatchObject({ code: 'server' });
  });

  it('sends the token to the right address', async () => {
    const { a, calls } = recording(200, goodPage);
    await a.pull(5, 100);
    expect(calls).toEqual([
      {
        url: 'https://sync.example/v1/pull?since=5&limit=100',
        method: 'GET',
        body: undefined,
        auth: 'Bearer tok',
      },
    ]);
  });

  it('registering a device: token, id taken, or not allowed', async () => {
    const device = { id: 'd1', name: 'PC' };
    await expect(adapter({ token: 't1' }).registerDevice(device)).resolves.toEqual({ token: 't1' });
    await expect(adapter({}, 409).registerDevice(device)).resolves.toBe('exists');
    await expect(adapter({}, 403).registerDevice(device)).resolves.toBe('forbidden');
  });

  it('a device the server does not know is an answer, not an error', async () => {
    const { a, calls } = recording(404);
    await expect(a.rotateDevice('a/b')).resolves.toBeUndefined();
    await expect(a.revokeDevice('a/b')).resolves.toBe(false);
    await expect(a.restoreDevice('a/b')).resolves.toBe(false);
    expect(calls.map((c) => `${c.method} ${c.url.slice('https://sync.example'.length)}`)).toEqual([
      'POST /v1/devices/a%2Fb/rotate',
      'DELETE /v1/devices/a%2Fb',
      'POST /v1/devices/a%2Fb/restore',
    ]);
    await expect(adapter({}).revokeDevice('d1')).resolves.toBe(true);
    await expect(adapter({}).restoreDevice('d1')).resolves.toBe(true);
    await expect(adapter({}, 403).restoreDevice('d1')).resolves.toBe('forbidden');
  });

  it('says whether the vault was stored or another device was first', async () => {
    const vault = { salt: 's', check: 'c' };
    await expect(adapter({}).putVault(vault)).resolves.toBe(true);
    await expect(adapter({}, 409).putVault(vault)).resolves.toBe(false);
  });

  it('a reset always carries the confirmation, the vault only when given', async () => {
    const { a, calls } = recording(200);
    await a.reset();
    await a.reset({ salt: 's', check: 'c' });
    expect(calls.map((c) => c.body)).toEqual([
      { confirm: 'RESET' },
      { confirm: 'RESET', vault: { salt: 's', check: 'c' } },
    ]);
  });
});

describe('normalizeServerUrl', () => {
  it.each([
    [' https://host:8787/ ', 'https://host:8787'],
    ['http://host/nemo//', 'http://host/nemo'],
    ['https://host/?a=1#b', 'https://host'],
    ['ftp://host', undefined],
    ['host:8787', undefined],
    ['', undefined],
  ])('%j becomes %j', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });
});
