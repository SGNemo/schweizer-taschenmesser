// Manual tooling (not part of `npm test`): micro-benchmarks of pure data logic, `npm run measure:micro`.
import { defineConfig } from 'vitest/config';
import base from './vitest.config';

// Without the unit-test projects of the base config: they would bring their own file lists.
const { projects: _projects, ...test } = base.test!;

export default defineConfig({
  ...base,
  test: { ...test, include: ['src/perf/**/*.perf.ts'], testTimeout: 600_000 },
});
