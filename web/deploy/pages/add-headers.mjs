// Copies the hosting headers into a built PWA and allows its inline scripts by hash, as the Tauri shell does
// for the desktop app (the theme script in index.html runs before first paint). Usage:
//   node add-headers.mjs <dist-dir> [--noindex]
// --noindex (dev web app): adds `X-Robots-Tag: noindex` for every path, so search engines skip the preview.
// Only for web/deploy/pages (Cloudflare Pages); the app's own build is not touched.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SCRIPT_SRC = "script-src 'self' 'wasm-unsafe-eval'";

/** Bodies of inline <script> elements (no src attribute) in one HTML document. */
export function inlineScripts(html) {
  return [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)]
    .map((m) => m[1])
    .filter((body) => body.trim() !== '');
}

/** CSP source expressions for the given script bodies, sorted and without duplicates. */
export function scriptHashes(bodies) {
  const hashes = bodies.map((b) => `'sha256-${createHash('sha256').update(b).digest('base64')}'`);
  return [...new Set(hashes)].sort();
}

/** The headers file with the hashes appended to script-src (exactly one occurrence expected). */
export function withHashes(headers, hashes) {
  if (headers.split(SCRIPT_SRC).length !== 2)
    throw new Error(`expected exactly one "${SCRIPT_SRC}"`);
  return hashes.length ? headers.replace(SCRIPT_SRC, `${SCRIPT_SRC} ${hashes.join(' ')}`) : headers;
}

/** Adds `X-Robots-Tag: noindex` to the catch-all block. */
export function withNoindex(headers) {
  if (!headers.includes('\n/*\n')) throw new Error('expected a "/*" block');
  return headers.replace('\n/*\n', '\n/*\n  X-Robots-Tag: noindex\n');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dist = process.argv[2];
  if (!dist) throw new Error('usage: node add-headers.mjs <dist-dir> [--noindex]');
  const noindex = process.argv.includes('--noindex');
  const bodies = readdirSync(dist)
    .filter((f) => f.endsWith('.html'))
    .flatMap((f) => inlineScripts(readFileSync(join(dist, f), 'utf8')));
  const hashes = scriptHashes(bodies);
  const headers = readFileSync(new URL('./_headers', import.meta.url), 'utf8');
  const out = withHashes(headers, hashes);
  writeFileSync(join(dist, '_headers'), noindex ? withNoindex(out) : out);
  console.log(
    `_headers written with ${hashes.length} inline script hash(es)${noindex ? ', noindex' : ''}`,
  );
}
