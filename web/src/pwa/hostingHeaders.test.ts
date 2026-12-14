import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  inlineScripts,
  scriptHashes,
  withHashes,
  withNoindex,
} from '../../deploy/pages/add-headers.mjs';

// Pins the headers of the hosted PWA (web/deploy/pages/_headers) to the desktop shell's CSP, so the
// public web app never runs with a looser policy than the installed app, and keeps the cache rules
// that stop a stale service worker from freezing updates.
const headers = readFileSync(new URL('../../deploy/pages/_headers', import.meta.url), 'utf8');
const tauri = JSON.parse(
  readFileSync(new URL('../../src-tauri/tauri.conf.json', import.meta.url), 'utf8'),
) as { app: { security: { csp: string } } };

function directives(csp: string): Map<string, string[]> {
  return new Map(
    csp
      .split(';')
      .map((d) => d.trim().split(/\s+/))
      .filter((parts) => parts[0])
      .map(([name, ...values]) => [name as string, values]),
  );
}

/** Lines under one path block, without comments. */
function block(path: string): string[] {
  const lines = headers.split('\n');
  const start = lines.indexOf(path);
  expect(start, `block ${path}`).toBeGreaterThanOrEqual(0);
  const out: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith('  ')) break;
    out.push(line.trim());
  }
  return out;
}

describe('hosted PWA headers', () => {
  const hostedCsp = block('/*')
    .find((l) => l.startsWith('Content-Security-Policy:'))
    ?.slice('Content-Security-Policy:'.length);

  it('matches the desktop CSP except for the Tauri IPC origins and plain http', () => {
    expect(hostedCsp).toBeDefined();
    const hosted = directives(hostedCsp ?? '');
    const desktop = directives(tauri.app.security.csp);
    for (const [name, values] of desktop) {
      if (name === 'connect-src') continue;
      expect(hosted.get(name), name).toEqual(values);
    }
    expect(hosted.get('connect-src')).toEqual([
      "'self'",
      'https:',
      'http://localhost:*',
      'http://127.0.0.1:*',
    ]);
    expect(hosted.get('frame-ancestors')).toEqual(["'none'"]);
    expect(hosted.get('script-src')).not.toContain("'unsafe-inline'");
  });

  it('never caches the service worker and caches hashed assets for good', () => {
    expect(block('/sw.js')).toContain('Cache-Control: no-cache, no-store, must-revalidate');
    expect(block('/assets/*')).toContain('Cache-Control: public, max-age=31536000, immutable');
    expect(block('/*')).toContain('Cache-Control: no-cache');
  });
});

describe('add-headers.mjs (inline script hashes)', () => {
  it('hashes only inline scripts of the real index.html, like the browser does', () => {
    const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
    const bodies = inlineScripts(html);
    expect(bodies.length).toBeGreaterThan(0);
    expect(bodies.every((b) => !b.includes('import '))).toBe(true);
    expect(scriptHashes(['x'])).toEqual(["'sha256-LXEWQrcmsEQBYnyp+6wy9chTD7GQPMTbAiWHF5IaSIE='"]);
  });

  it('appends hashes to script-src once and keeps the rest of the file', () => {
    const out = withHashes(headers, ["'sha256-a'", "'sha256-b'"]);
    expect(out).toContain("script-src 'self' 'wasm-unsafe-eval' 'sha256-a' 'sha256-b';");
    expect(out.replace(" 'sha256-a' 'sha256-b'", '')).toBe(headers);
    expect(() => withHashes('nothing here', [])).toThrow();
  });

  it('marks the dev web app noindex for every path, once', () => {
    const out = withNoindex(headers);
    expect(out.match(/X-Robots-Tag: noindex/g)).toHaveLength(1);
    expect(out).toContain('\n/*\n  X-Robots-Tag: noindex\n');
  });
});
