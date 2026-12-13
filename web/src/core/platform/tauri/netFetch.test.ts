// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const invoke = vi.hoisted(() => vi.fn());
vi.mock('@tauri-apps/api/core', () => ({ invoke }));

import { BlockedError } from '../blocked';
import { netFetch } from './netFetch';

const head = { status: 200, statusText: 'OK', url: 'http://x/', headers: [['a', 'b']], rid: 7 };
const chunk = (text: string, last: 0 | 1) => {
  const bytes = new TextEncoder().encode(text);
  const out = new Uint8Array(bytes.length + 1);
  out.set(bytes);
  out[bytes.length] = last;
  return out.buffer;
};

/** A shell that answers `net_fetch` with `start` and serves one body chunk. */
function shell(start: () => Promise<number>, allow = 'refused') {
  const reads = [chunk('hel', 0), chunk('lo', 0), new Uint8Array([1]).buffer];
  invoke.mockImplementation(async (cmd: string, args?: unknown) => {
    if (cmd === 'net_fetch') return start();
    if (cmd === 'net_fetch_send') return head;
    if (cmd === 'net_fetch_read_body') return reads.shift();
    if (cmd === 'net_allow') return allow;
    return args;
  });
}

const calls = (cmd: string) => invoke.mock.calls.filter(([c]) => c === cmd);

describe('netFetch (the shell decides what may be reached)', () => {
  beforeEach(() => invoke.mockReset());

  it('sends method, URL and headers to the shell and streams the body back', async () => {
    shell(async () => 1);
    const res = await netFetch('https://api.example.com/x', {
      method: 'POST',
      body: 'hi',
      headers: { Authorization: 'Bearer t' },
      maxRedirections: 0,
    } as RequestInit);
    expect(await res.text()).toBe('hello');
    expect(res.headers.get('a')).toBe('b');
    const [, body, options] = calls('net_fetch')[0] as [
      string,
      Uint8Array,
      { headers: Record<string, string> },
    ];
    expect(new TextDecoder().decode(body)).toBe('hi');
    const config = JSON.parse(decodeURIComponent(options.headers['client-config'] ?? '')) as {
      method: string;
      url: string;
      headers: [string, string][];
      maxRedirections: number;
    };
    expect(config.method).toBe('POST');
    expect(config.url).toBe('https://api.example.com/x');
    expect(config.maxRedirections).toBe(0);
    expect(new Map(config.headers).get('authorization')).toBe('Bearer t');
  });

  it('asks the shell once for a blocked home-network address and retries after "Erlauben"', async () => {
    let first = true;
    shell(async () => {
      if (first) {
        first = false;
        throw 'blocked';
      }
      return 2;
    }, 'allowed');
    const res = await netFetch('http://192.168.1.10:8787/v1/sync');
    expect(await res.text()).toBe('hello');
    expect(calls('net_allow')).toHaveLength(1);
    expect(calls('net_allow')[0]?.[1]).toMatchObject({ url: 'http://192.168.1.10:8787/v1/sync' });
    expect(calls('net_fetch')).toHaveLength(2);
  });

  it('keeps the refusal, as a BlockedError, when the user does not allow it', async () => {
    shell(async () => {
      throw 'blocked';
    }, 'refused');
    await expect(netFetch('http://10.0.0.2/')).rejects.toBeInstanceOf(BlockedError);
    expect(calls('net_fetch')).toHaveLength(1);
  });

  it('is an ordinary network failure when no question was shown', async () => {
    for (const outcome of ['busy', 'not-offered']) {
      invoke.mockReset();
      shell(async () => {
        throw 'blocked';
      }, outcome);
      const err = await netFetch('http://10.0.0.2/').catch((e: unknown) => e);
      expect(err).toBeInstanceOf(TypeError);
      expect(err).not.toBeInstanceOf(BlockedError);
    }
  });

  it('never asks for other errors', async () => {
    shell(async () => {
      throw 'network';
    }, 'allowed');
    await expect(netFetch('https://example.org/')).rejects.toBe('network');
    expect(calls('net_allow')).toHaveLength(0);
  });

  it('drops the body of an answer without one', async () => {
    shell(async () => 3);
    invoke.mockImplementation(async (cmd: string) =>
      cmd === 'net_fetch' ? 3 : cmd === 'net_fetch_send' ? { ...head, status: 204 } : undefined,
    );
    const res = await netFetch('https://example.org/');
    expect(res.status).toBe(204);
    expect(calls('net_fetch_cancel_body')).toEqual([['net_fetch_cancel_body', { rid: 7 }]]);
  });
});
