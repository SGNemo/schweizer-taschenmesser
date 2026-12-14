// Copies the hosting headers into a built PWA and allows its inline scripts by hash, as the Tauri shell does
// for the desktop app (the theme script in index.html runs before first paint). Usage:
//   node add-headers.mjs <dist-dir>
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const dist = process.argv[2];
  if (!dist) throw new Error('usage: node add-headers.mjs <dist-dir>');
  const bodies = readdirSync(dist)
    .filter((f) => f.endsWith('.html'))
    .flatMap((f) => inlineScripts(readFileSync(join(dist, f), 'utf8')));
  const hashes = scriptHashes(bodies);
  const headers = readFileSync(new URL('./_headers', import.meta.url), 'utf8');
  writeFileSync(join(dist, '_headers'), withHashes(headers, hashes));
  console.log(`_headers written with ${hashes.length} inline script hash(es)`);
}
