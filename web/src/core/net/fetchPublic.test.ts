// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import { fetchPublic, MAX_PUBLIC_BYTES } from './fetchPublic';

/** A native platform whose fetch answers with the given response. */
function nativeWith(answer: (url: string) => Response | Promise<Response>) {
  const web = createWebPlatform();
  setPlatform({
    ...web,
    kind: 'desktop',
    isNative: true,
    fetch: (async (input: RequestInfo | URL) => answer(String(input))) as typeof fetch,
  });
}

/** A body delivered as a stream of several chunks (no content-length header). */
function streamed(chunks: string[], type: string): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { 'content-type': type } });
}

const FEED = 'BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n';

afterEach(() => setPlatform(undefined));

describe('fetchPublic (native branch)', () => {
  it('passes a calendar of an allowed type through unchanged', async () => {
    nativeWith(
      () =>
        new Response(FEED, {
          status: 200,
          headers: { 'content-type': 'text/calendar; charset=utf-8' },
        }),
    );
    const res = await fetchPublic('https://cal.example.test/x.ics');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(FEED);
  });

  it.each(['text/plain', 'application/octet-stream', 'application/rss+xml', 'text/xml'])(
    'accepts %s like the server proxy',
    async (type) => {
      nativeWith(() => new Response(FEED, { status: 200, headers: { 'content-type': type } }));
      expect((await fetchPublic('https://cal.example.test/x.ics')).status).toBe(200);
    },
  );

  it.each(['text/html', 'application/json', 'image/png', ''])(
    'rejects content type "%s" the way the proxy does (415, { error })',
    async (type) => {
      nativeWith(
        () => new Response('<html>hi</html>', { status: 200, headers: { 'content-type': type } }),
      );
      const res = await fetchPublic('https://cal.example.test/x.ics');
      expect(res.ok).toBe(false);
      expect(res.status).toBe(415);
      expect(await res.json()).toEqual({ error: 'unsupported-type' });
    },
  );

  it('rejects a body that announces more than 2 MB in content-length', async () => {
    nativeWith(
      () =>
        new Response(FEED, {
          status: 200,
          headers: {
            'content-type': 'text/calendar',
            'content-length': String(MAX_PUBLIC_BYTES + 1),
          },
        }),
    );
    const res = await fetchPublic('https://cal.example.test/x.ics');
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'too-large' });
  });

  it('stops reading a streamed body once it exceeds 2 MB', async () => {
    const chunk = 'X'.repeat(512 * 1024);
    nativeWith(() => streamed(Array<string>(5).fill(chunk), 'text/calendar')); // 2.5 MB
    const res = await fetchPublic('https://cal.example.test/x.ics');
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ error: 'too-large' });
  });

  it('keeps a streamed body that fits', async () => {
    nativeWith(() => streamed(['BEGIN:VCALENDAR\r\n', 'END:VCALENDAR\r\n'], 'text/calendar'));
    const res = await fetchPublic('https://cal.example.test/x.ics');
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(FEED);
  });

  it('leaves error responses alone so the caller can read the status', async () => {
    nativeWith(
      () => new Response('nope', { status: 404, headers: { 'content-type': 'text/html' } }),
    );
    expect((await fetchPublic('https://cal.example.test/x.ics')).status).toBe(404);
    nativeWith(() => new Response(null, { status: 429, headers: { 'retry-after': '90' } }));
    const limited = await fetchPublic('https://cal.example.test/x.ics');
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('90');
  });

  it('wraps a failing fetch as a network error', async () => {
    nativeWith(() => {
      throw new TypeError('offline');
    });
    await expect(fetchPublic('https://cal.example.test/x.ics')).rejects.toMatchObject({
      name: 'PublicFetchError',
      code: 'network',
    });
  });
});

describe('fetchPublic limits', () => {
  it('ends with a timeout error when the host never answers', async () => {
    nativeWith(() => new Promise<Response>(() => undefined));
    await expect(
      fetchPublic('https://cal.example.test/x.ics', undefined, 30),
    ).rejects.toMatchObject({ code: 'timeout' });
  });

  it("ends the request when the caller's own signal aborts", async () => {
    nativeWith(() => new Promise<Response>(() => undefined));
    const ctl = new AbortController();
    const pending = fetchPublic('https://cal.example.test/x.ics', { signal: ctl.signal }, 60_000);
    ctl.abort();
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
  });

  it('refuses local and private targets before any request is made', async () => {
    let called = false;
    nativeWith(() => {
      called = true;
      return new Response(FEED, { status: 200, headers: { 'content-type': 'text/calendar' } });
    });
    for (const url of [
      'http://127.0.0.1:8788/v1/health',
      'http://169.254.169.254/latest/meta-data',
      'https://localhost/x.ics',
      'https://192.168.1.5/x.ics',
    ])
      await expect(fetchPublic(url)).rejects.toMatchObject({ code: 'network' });
    expect(called).toBe(false);
  });
});

describe('fetchPublic kinds', () => {
  const html = (body = '<title>x</title>') =>
    new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } });
  const png = (bytes: number) =>
    new Response(new Uint8Array(bytes), { status: 200, headers: { 'content-type': 'image/png' } });

  it('refuses HTML for the default kind and takes it for kind page', async () => {
    nativeWith(() => html());
    const feed = await fetchPublic('https://example.org/a');
    expect(feed.status).toBe(415);
    const page = await fetchPublic('https://example.org/a', undefined, undefined, 'page');
    expect(page.status).toBe(200);
    expect(await page.text()).toContain('<title>');
  });

  it('refuses feed types for kind page', async () => {
    nativeWith(
      () => new Response(FEED, { status: 200, headers: { 'content-type': 'text/calendar' } }),
    );
    expect((await fetchPublic('https://example.org/a', undefined, undefined, 'page')).status).toBe(
      415,
    );
  });

  it('images: raster only, capped at 512 KB, never SVG', async () => {
    nativeWith(() => png(1000));
    expect((await fetchPublic('https://example.org/i', undefined, undefined, 'image')).status).toBe(
      200,
    );
    nativeWith(() => png(512 * 1024 + 1));
    expect((await fetchPublic('https://example.org/i', undefined, undefined, 'image')).status).toBe(
      413,
    );
    nativeWith(
      () => new Response('<svg/>', { status: 200, headers: { 'content-type': 'image/svg+xml' } }),
    );
    expect((await fetchPublic('https://example.org/i', undefined, undefined, 'image')).status).toBe(
      415,
    );
  });

  it('pages are capped at 1 MB', async () => {
    nativeWith(() => html('x'.repeat(1024 * 1024 + 1)));
    expect((await fetchPublic('https://example.org/a', undefined, undefined, 'page')).status).toBe(
      413,
    );
  });

  it('still refuses non-https addresses for every kind', async () => {
    nativeWith(() => html());
    for (const kind of ['feed', 'page', 'image'] as const)
      await expect(
        fetchPublic('http://example.org/a', undefined, undefined, kind),
      ).rejects.toMatchObject({ code: 'network' });
  });
});
