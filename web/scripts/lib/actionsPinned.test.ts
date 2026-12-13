import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Every third-party GitHub Action is pinned to a full commit SHA (a moving tag could be re-pointed
 * at malicious code and would run in the jobs that hold the signing keys). Local reusable
 * workflows and composite actions (`./.github/...`) are exempt. Dependabot keeps the pins fresh
 * (`github-actions` ecosystem in `.github/dependabot.yml`, composite actions included).
 * Every checkout also sets `persist-credentials: false`: no job pushes with git (releases and the
 * Dev-Preview tag go through the API with GH_TOKEN), so the token must not stay in `.git/config`
 * for every later step to read.
 */
const githubDir = resolve(__dirname, '../../../.github');
const workflowsDir = join(githubDir, 'workflows');
const actionsDir = join(githubDir, 'actions');

/** Workflows and composite actions, as paths relative to `.github/`. */
function files(): string[] {
  const workflows = readdirSync(workflowsDir)
    .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
    .map((f) => `workflows/${f}`);
  const actions = readdirSync(actionsDir)
    .filter((d) => existsSync(join(actionsDir, d, 'action.yml')))
    .map((d) => `actions/${d}/action.yml`);
  return [...workflows, ...actions];
}

function lines(): { file: string; line: number; text: string }[] {
  return files().flatMap((file) =>
    readFileSync(join(githubDir, file), 'utf8')
      .split('\n')
      .map((text, i) => ({ file, line: i + 1, text: text.replace(/#.*$/, '').trimEnd() })),
  );
}

function usesLines(): { file: string; line: number; ref: string }[] {
  return lines()
    .map((l) => ({ ...l, text: l.text.trim() }))
    .filter((l) => /^(- )?uses:\s/.test(l.text))
    .map((l) => ({ file: l.file, line: l.line, ref: l.text.replace(/^(- )?uses:\s*/, '') }));
}

describe('GitHub Actions pinning', () => {
  it('finds the workflows', () => {
    expect(usesLines().length).toBeGreaterThan(10);
  });

  it('pins every external action to a 40-hex commit SHA', () => {
    const unpinned = usesLines().filter(
      (u) => !u.ref.startsWith('./') && !/^[\w.-]+\/[\w.-]+(\/[\w./-]+)?@[0-9a-f]{40}$/.test(u.ref),
    );
    expect(unpinned.map((u) => `${u.file}:${u.line} ${u.ref}`)).toEqual([]);
  });

  it('reads the composite actions too', () => {
    expect(files().some((f) => f.startsWith('actions/'))).toBe(true);
  });

  it('sets persist-credentials: false on every checkout', () => {
    const all = lines();
    const missing = all
      .map((l, i) => ({ ...l, i }))
      .filter((l) => /^\s*(- )?uses:\s*actions\/checkout@/.test(l.text))
      .filter((l) => {
        // Indent of the step's keys: `- uses:` starts the step, a bare `uses:` sits among its keys.
        const lead = /^(\s*)(- )?/.exec(l.text)!;
        const keys = lead[1]!.length + (lead[2] ? 2 : 0);
        // The step's keys follow until a shallower line or the next `- ` item at the same level.
        for (let j = l.i + 1; j < all.length && all[j]!.file === l.file; j++) {
          const t = all[j]!.text;
          if (t.trim() === '') continue;
          const indent = /^\s*/.exec(t)![0].length;
          if (indent < keys || (indent === keys && t.trim().startsWith('- '))) break;
          if (/^\s*persist-credentials:\s*false\s*$/.test(t)) return false;
        }
        return true;
      });
    expect(missing.map((l) => `${l.file}:${l.line}`)).toEqual([]);
  });
});
