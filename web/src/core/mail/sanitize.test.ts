// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  cleanStyle,
  fetchRemoteImages,
  mailDocument,
  sanitizeMailHtml,
  textToHtml,
} from './sanitize';

const clean = (html: string, opts = {}) => sanitizeMailHtml(html, opts);

describe('sanitizeMailHtml', () => {
  it('removes scripts, event handlers, frames, forms, style blocks and javascript links', () => {
    const { html } = clean(
      '<p onclick="x()">Hi</p><script>alert(1)</script><iframe src="https://evil.example"></iframe>' +
        '<form action="https://evil.example"><input name="a"></form><style>p{background:url(https://t.example/x)}</style>' +
        '<a href="javascript:alert(1)">klick</a><img src="https://img.example/a.png" onerror="x()">',
    );
    expect(html).not.toMatch(/<script|onclick|onerror|<iframe|<form|<input|<style|javascript:/i);
    expect(html).toContain('Hi');
    expect(html).toContain('klick');
  });

  it('withholds remote images and lists them; tracking pixels vanish without being listed', () => {
    const r = clean(
      '<img src="https://cdn.example/logo.png" width="120">' +
        '<img src="https://track.example/p.gif" width="1" height="1">' +
        '<img src="https://track.example/q.gif" style="display:none">',
    );
    expect(r.html).not.toContain('https://cdn.example/logo.png');
    expect(r.html).not.toContain('track.example');
    expect(r.remoteImages).toEqual(['https://cdn.example/logo.png']);
    expect(r.blocked).toBe(1);
    expect(r.trackers).toBe(2);
  });

  it('shows a remote image only when its downloaded data URL is handed in', () => {
    const data = 'data:image/png;base64,AAAA';
    const r = clean('<img src="https://cdn.example/logo.png" width="120">', {
      images: { 'https://cdn.example/logo.png': data },
    });
    expect(r.html).toContain(data);
    expect(r.html).not.toContain('https://cdn.example');
    expect(r.blocked).toBe(0);
  });

  it('never keeps a tracking pixel, even when images are allowed', () => {
    const r = clean('<img src="https://t.example/p.gif" width="1" height="1">', {
      images: { 'https://t.example/p.gif': 'data:image/gif;base64,AAAA' },
    });
    expect(r.html).not.toContain('t.example');
    expect(r.html).not.toContain('data:image/gif');
  });

  it('resolves cid images and drops unknown ones', () => {
    const r = clean('<img src="cid:logo@x" width="80"><img src="cid:other" width="80">', {
      cid: { 'logo@x': 'data:image/png;base64,BBBB' },
    });
    expect(r.html).toContain('data:image/png;base64,BBBB');
    expect(r.html).not.toContain('cid:');
  });

  it('keeps safe links with rel, drops other schemes', () => {
    const { html } = clean(
      '<a href="https://example.org/a" target="_blank">ok</a><a href="data:text/html,x">bad</a><a href="mailto:a@example.org">mail</a>',
    );
    expect(html).toContain('href="https://example.org/a"');
    expect(html).toContain('rel="noopener noreferrer nofollow"');
    expect(html).not.toContain('target=');
    expect(html).not.toContain('data:text/html');
    expect(html).toContain('mailto:a@example.org');
    // a web address without `//` is no link the platform would open
    expect(clean('<a href="https:example.org">x</a>').html).not.toContain('href=');
  });

  it('strips CSS that could load or run something but keeps layout', () => {
    const { html } = clean(
      '<div style="color: red; background: url(https://t.example/b.png); width: expression(alert(1))">x</div>',
    );
    expect(html).toContain('color: red');
    expect(html).not.toMatch(/url\(|expression|t\.example/);
    expect(cleanStyle('a:b;@import url(x);c:d')).toBe('a:b; c:d');
    expect(cleanStyle('a:b; background: src("https://t.example/c.png")')).toBe('a:b');
  });

  it('removes svg, srcset, background attributes and ids', () => {
    const { html } = clean(
      '<svg onload="x()"><circle/></svg><img srcset="https://a.example/1.png 1x" src="data:image/png;base64,CC"><table background="https://a.example/bg.png" id="x"><tr><td>c</td></tr></table>',
    );
    expect(html).not.toMatch(/<svg|srcset|background=|id="x"|a\.example/);
  });

  it('drops image maps: an <area href> must not become a link past the link check', () => {
    const { html } = clean(
      '<img src="data:image/png;base64,CC" usemap="#m" width="80">' +
        '<map name="m"><area shape="rect" coords="0,0,80,80" href="https://evil.example/x"></map>' +
        '<area href="javascript:alert(1)">',
    );
    expect(html).not.toMatch(/<map|<area|usemap|evil\.example|javascript:/i);
    expect(html).toContain('data:image/png;base64,CC');
  });

  it('drops a CSS declaration written with escapes, which the word filter could not see', () => {
    const { html } = clean(
      '<div style="color: blue; background: u\\72l(https://t.example/b.png); width: 10px">x</div>' +
        '<p style="background-image: \\75 rl(https://t.example/c.png)">y</p>',
    );
    expect(html).toContain('color: blue');
    expect(html).toContain('width: 10px');
    expect(html).not.toMatch(/t\.example|\\/);
    expect(cleanStyle('a:b; c: \\65 xpression(1); d:e')).toBe('a:b; d:e');
    expect(cleanStyle('content: "\\201C"')).toBe('');
  });
});

describe('mailDocument / textToHtml', () => {
  it('wraps the body in a document with a locked-down CSP', () => {
    const doc = mailDocument('<p>x</p>');
    expect(doc).toContain("default-src 'none'");
    expect(doc).toContain('img-src data:');
    expect(doc).not.toMatch(/script-src|connect-src https/);
  });

  it('escapes plain text and links http(s) addresses only', () => {
    const html = textToHtml('<b>hi</b> https://example.org/x?y=1. javascript:alert(1)');
    expect(html).toContain('&lt;b&gt;hi&lt;/b&gt;');
    expect(html).toContain('<a href="https://example.org/x?y=1"');
    expect(html).not.toContain('<a href="javascript');
  });
});

describe('fetchRemoteImages', () => {
  const png = new Uint8Array([137, 80, 78, 71]);
  it('returns data URLs for images, skips other types, big files and failures', async () => {
    const seen: RequestInit[] = [];
    const fetchFn = (async (url: string, init?: RequestInit) => {
      seen.push(init!);
      if (url.endsWith('ok.png'))
        return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } });
      if (url.endsWith('page.html'))
        return new Response('<html>', { status: 200, headers: { 'content-type': 'text/html' } });
      if (url.endsWith('big.png'))
        return new Response(new Uint8Array(20), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        });
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const out = await fetchRemoteImages(
      [
        'https://a.example/ok.png',
        'https://a.example/page.html',
        'https://a.example/big.png',
        'https://a.example/x.png',
      ],
      fetchFn,
      { maxBytes: 10 },
    );
    expect(Object.keys(out)).toEqual(['https://a.example/ok.png']);
    expect(out['https://a.example/ok.png']).toMatch(/^data:image\/png;base64,/);
    expect(seen[0]).toMatchObject({
      referrerPolicy: 'no-referrer',
      credentials: 'omit',
      redirect: 'manual',
    });
  });

  it('asks only public https hosts: no http, no LAN, loopback or metadata address, no credentials', async () => {
    const asked: string[] = [];
    const fetchFn = (async (url: string) => {
      asked.push(url);
      return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } });
    }) as unknown as typeof fetch;
    const out = await fetchRemoteImages(
      [
        'http://a.example/plain.png',
        'https://192.168.1.1/cgi-bin/reboot',
        'http://127.0.0.1:8787/x.png',
        'https://169.254.169.254/latest',
        'https://router.lan/x.png',
        'https://fritz.box/x.png',
        'https://user:pw@a.example/x.png',
        'https://a.example/ok.png',
      ],
      fetchFn,
    );
    expect(asked).toEqual(['https://a.example/ok.png']);
    expect(Object.keys(out)).toEqual(['https://a.example/ok.png']);
  });
  it('does not read a body whose declared length is over the limit', async () => {
    let read = false;
    const fetchFn = (async () => {
      const res = new Response(png, {
        status: 200,
        headers: { 'content-type': 'image/png', 'content-length': '5000000' },
      });
      res.arrayBuffer = () => {
        read = true;
        return Promise.resolve(png.buffer);
      };
      return res;
    }) as unknown as typeof fetch;
    expect(await fetchRemoteImages(['https://a.example/huge.png'], fetchFn)).toEqual({});
    expect(read).toBe(false);
  });
  it('follows a redirect only to another public https address, and only a few times', async () => {
    const asked: string[] = [];
    const hops: Record<string, string> = {
      'https://a.example/moved.png': 'https://cdn.example/real.png',
      'https://a.example/lan.png': 'http://192.168.1.1/cgi-bin/reboot',
      'https://a.example/lan2.png': 'https://router.lan/x.png',
      'https://a.example/loop.png': 'https://a.example/loop.png',
      'https://a.example/bare.png': '//10.0.0.1/x.png',
      'https://a.example/cred.png': 'https://user:pw@cdn.example/x.png',
      'https://a.example/router.png': 'https://fritz.box/x.png',
      'https://a.example/rel.png': '/real2.png',
    };
    const fetchFn = (async (url: string) => {
      asked.push(url);
      const to = hops[url];
      if (to) return new Response(null, { status: 302, headers: { location: to } });
      return new Response(png, { status: 200, headers: { 'content-type': 'image/png' } });
    }) as unknown as typeof fetch;
    const out = await fetchRemoteImages(Object.keys(hops), fetchFn);
    expect(Object.keys(out)).toEqual(['https://a.example/moved.png', 'https://a.example/rel.png']);
    expect(asked).toContain('https://a.example/real2.png');
    for (const never of [
      'https://10.0.0.1/x.png',
      'https://user:pw@cdn.example/x.png',
      'https://fritz.box/x.png',
    ])
      expect(asked, never).not.toContain(never);
    expect(asked).not.toContain('http://192.168.1.1/cgi-bin/reboot');
    expect(asked).not.toContain('https://router.lan/x.png');
    expect(asked.filter((u) => u === 'https://a.example/loop.png')).toHaveLength(4);
  });
});

describe('sanitizeMailHtml: which remote images are offered', () => {
  it('offers only public https images; http and home-network sources are withheld and counted as such', () => {
    const out = sanitizeMailHtml(
      '<p>x</p><img src="https://a.example/ok.png" width="200" height="100">' +
        '<img src="http://a.example/plain.png" width="200" height="100">' +
        '<img src="https://192.168.1.1/cgi-bin/reboot" width="200" height="100">',
    );
    expect(out.remoteImages).toEqual(['https://a.example/ok.png']);
    expect(out.blocked).toBe(1);
    expect(out.withheld).toBe(2);
    expect(out.html).not.toContain('192.168.1.1');
    expect(out.html).not.toContain('plain.png');
  });
  it('keeps the description of an image it will not fetch', () => {
    const out = sanitizeMailHtml(
      '<img src="http://a.example/logo.png" alt="Stadtwerke Musterstadt">',
    );
    expect(out.html).toContain('Stadtwerke Musterstadt');
    expect(out.html).not.toContain('<img');
    expect(out.blocked).toBe(0);
    expect(out.withheld).toBe(1);
    // two in a row do not run together, and text around them keeps its distance
    const two = sanitizeMailHtml(
      'a<img src="http://a.example/1.png" alt="eins"><img src="http://a.example/2.png" alt="zwei">b',
    );
    expect(two.html).toContain('a eins  zwei b');
  });
});
