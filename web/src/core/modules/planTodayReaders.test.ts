/**
 * Planner day room 4 (CONCEPT-LINKS L7): `planToday` carries the next step's title, so it has one reader of the title –
 * the overview's „Heute“ card – and one provider – the planner. The overview reads the same query for the step's key
 * only (QA 8 T2: the head's line „Fällig“ does not name the ToDo under „Jetzt dran“ again; `home/dayLines.ts`). The agenda, the tray and the assistant read `calendarItems`
 * and never this kind. A source scan pins it; `collectPlanToday` takes the first provider and survives a failing one.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { collectPlanToday } from './contributions';
import { getManifest } from './registry';
import type { ModuleManifest } from './types';

const SRC = join(__dirname, '..', '..');
// The contribution kind, its type and its readers – not the ToDos editor's own words `tTodos.planToday`.
const NAMES =
  /usePlanToday|collectPlanToday|\bPlanToday(Source)?\b|planToday:\s*\(\)|(?<![tT]odos)\.planToday\b|'planToday'/;
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : files(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe('who touches `planToday`', () => {
  it('the planner provides it, the „Heute“ card reads it, the overview its key – nothing else names it', () => {
    const users = files(SRC)
      .filter((f) => NAMES.test(readFileSync(f, 'utf8')))
      .map((f) => relative(SRC, f).replaceAll('\\', '/'))
      .sort();
    expect(users).toEqual([
      'core/modules/contributions.ts',
      'core/modules/types.ts',
      'home/Home.tsx',
      'home/dayLines.ts',
      'modules/planner/manifest.ts',
      'modules/planner/today.ts',
      'modules/todos/widgets/NextWidget.tsx',
    ]);
  });

  it('the assistant’s agenda and the tray never call it', () => {
    for (const f of ['core/ai/query/executor.ts', 'core/platform/tauri/traySnapshot.ts'])
      expect(readFileSync(join(SRC, f), 'utf8')).not.toMatch(NAMES);
  });

  it('only the planner manifest provides it', () => {
    expect(getManifest('planner')?.contributions?.planToday).toBeTypeOf('function');
    for (const id of ['todos', 'calendar', 'invoices', 'routines', 'accounts', 'vault'])
      expect(getManifest(id)?.contributions ?? {}).not.toHaveProperty('planToday');
  });
});

describe('collectPlanToday', () => {
  const fake = (id: string, fn: () => Promise<unknown>): ModuleManifest =>
    ({
      id,
      contributions: { planToday: async () => ({ default: fn }) },
    }) as unknown as ModuleManifest;

  it('no provider: undefined', async () => {
    expect(await collectPlanToday([{ id: 'todos' } as ModuleManifest])).toBeUndefined();
  });

  it('a failing provider means no plan, and only its error’s name is logged', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const out = await collectPlanToday([
      fake('planner', async () => {
        throw new Error('Steuer sortieren');
      }),
    ]);
    expect(out).toBeUndefined();
    expect(JSON.stringify(log.mock.calls)).not.toContain('Steuer');
    log.mockRestore();
  });
});
