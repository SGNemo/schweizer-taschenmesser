import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * SC1: the stable signing secrets live only in the GitHub environment `release-signing` (deployment refs: main and
 * tags v*.*.*), never as repository secrets, so a workflow pushed on any other branch cannot read them. This pins the
 * workflow half: every job that names one of them binds that environment, and no other workflow names them.
 */
const root = resolve(__dirname, '../../..');
const workflows = resolve(root, '.github/workflows');
const STABLE = [
  'TAURI_SIGNING_PRIVATE_KEY',
  'TAURI_SIGNING_PRIVATE_KEY_PASSWORD',
  'ANDROID_KEYSTORE_BASE64',
  'ANDROID_KEYSTORE_PASSWORD',
  'ANDROID_KEY_ALIAS',
  'ANDROID_KEY_PASSWORD',
  'CF_PAGES_DEPLOY_HOOK',
];
const usesStable = (text: string) =>
  STABLE.some((name) => new RegExp(`secrets\\.${name}\\b`).test(text));

/** The jobs of a workflow as name → text (two-space keys under `jobs:`). */
function jobs(text: string): Map<string, string> {
  const body = text.slice(text.indexOf('\njobs:\n') + 7);
  const out = new Map<string, string>();
  const parts = body.split(/\n(?= {2}[a-z][\w-]*:\s*$)/m);
  for (const part of parts) {
    const name = /^ {2}([a-z][\w-]*):/m.exec(part)?.[1];
    if (name) out.set(name, part);
  }
  return out;
}

describe('stable signing secrets only in release-signing (SC1)', () => {
  const release = readFileSync(resolve(workflows, 'release.yml'), 'utf8');

  it('every release job that reads one binds the environment', () => {
    const readers = [...jobs(release)].filter(([, text]) => usesStable(text));
    expect(readers.map(([name]) => name).sort()).toEqual([
      'android',
      'prepare',
      'release',
      'windows',
    ]);
    for (const [name, text] of readers) {
      expect(/^ {4}environment:.*'?release-signing'?/m.test(text), name).toBe(true);
    }
  });

  it('no other workflow names a stable secret', () => {
    const others = readdirSync(workflows).filter((f) => /\.ya?ml$/.test(f) && f !== 'release.yml');
    for (const file of others) {
      expect(usesStable(readFileSync(resolve(workflows, file), 'utf8')), file).toBe(false);
    }
  });
});
