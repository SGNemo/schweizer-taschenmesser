import { describe, expect, it } from 'vitest';
import {
  BUDGET_LABEL,
  type Budget,
  budgetGate,
  budgetLimit,
  compareBudget,
  criticalPath,
  entries,
  forbiddenInPrecache,
  formatBudget,
  isStale,
  labelOf,
  lazyFiles,
  makeBudget,
  MIN_REASON_LENGTH,
  precacheUrls,
  type ViteManifest,
} from './bundleReport';

const manifest: ViteManifest = {
  'index.html': {
    file: 'assets/main.js',
    src: 'index.html',
    isEntry: true,
    imports: ['_react.js', '_db.js'],
    dynamicImports: ['src/tools/pdf/Tool.tsx'],
    css: ['assets/main.css'],
  },
  'capture.html': { file: 'assets/capture.js', isEntry: true, imports: ['_react.js'] },
  '_react.js': { file: 'assets/react.js' },
  '_db.js': { file: 'assets/db.js', imports: ['_react.js'] },
  'src/tools/pdf/Tool.tsx': {
    file: 'assets/Tool.js',
    src: 'src/tools/pdf/Tool.tsx',
    isDynamicEntry: true,
    imports: ['_db.js'],
    css: ['assets/Tool.css'],
  },
};
const sizes: Record<string, number> = {
  'assets/main.js': 100,
  'assets/main.css': 10,
  'assets/react.js': 50,
  'assets/db.js': 40,
  'assets/capture.js': 5,
  'assets/Tool.js': 300,
  'assets/Tool.css': 3,
};
const sizeOf = (f: string) => ({ bytes: sizes[f]! * 3, gzip: sizes[f]! });

describe('criticalPath', () => {
  it('follows static imports transitively, adds CSS, never dynamic imports', () => {
    const p = criticalPath(manifest, 'index.html', sizeOf);
    expect(p.files.map((f) => f.file)).toEqual([
      'assets/main.js',
      'assets/react.js',
      'assets/db.js',
      'assets/main.css',
    ]);
    expect(p.gzip).toBe(200);
    expect(p.bytes).toBe(600);
    expect(p.requests).toBe(4);
  });
  it('counts a shared chunk once', () => {
    expect(criticalPath(manifest, 'capture.html', sizeOf).files.map((f) => f.file)).toEqual([
      'assets/react.js',
      'assets/capture.js',
    ]);
  });
});

describe('entries / lazyFiles / labelOf', () => {
  it('lists the HTML entries', () => {
    expect(entries(manifest)).toEqual(['capture.html', 'index.html']);
  });
  it('lazy = every JS/CSS file on no critical path', () => {
    const critical = [
      'assets/main.js',
      'assets/react.js',
      'assets/db.js',
      'assets/main.css',
      'assets/capture.js',
    ];
    expect(lazyFiles(manifest, critical, sizeOf).map((f) => f.file)).toEqual([
      'assets/Tool.js',
      'assets/Tool.css',
    ]);
  });
  it('names a file by its source', () => {
    expect(labelOf(manifest, 'assets/Tool.js')).toBe('src/tools/pdf/Tool.tsx');
    expect(labelOf(manifest, 'assets/react.js')).toBe('_react.js');
    expect(labelOf(manifest, 'unknown.js')).toBe('unknown.js');
  });
});

describe('precacheUrls / forbiddenInPrecache', () => {
  const sw =
    'precacheAndRoute([{"revision":null,"url":"assets/main.js"},{"revision":"ab","url":"index.html"}]);';
  it('reads the injected precache list', () => {
    expect(precacheUrls(sw)).toEqual(['assets/main.js', 'index.html']);
  });
  it('reports online-only files that leaked into the precache', () => {
    expect(
      forbiddenInPrecache(['assets/main.js', 'assets/Tool.js'], ['assets/Tool.js', 'assets/x.js']),
    ).toEqual(['assets/Tool.js']);
  });
});

describe('budget', () => {
  const measured = {
    criticalGzip: 1000,
    criticalRequests: 20,
    precacheFiles: 100,
    precacheBytes: 50_000,
  };
  const budget = makeBudget(measured, 5);
  it('same numbers: all ok', () => {
    expect(compareBudget(budget, measured).every((l) => !l.over)).toBe(true);
  });
  it('at the limit passes, above warns', () => {
    const lines = compareBudget(budget, { ...measured, criticalGzip: 1050, precacheFiles: 106 });
    expect(lines.find((l) => l.metric === 'criticalGzip')).toMatchObject({
      limit: 1050,
      over: false,
    });
    expect(lines.find((l) => l.metric === 'precacheFiles')).toMatchObject({
      limit: 105,
      over: true,
    });
    expect(formatBudget(lines)).toMatch(/precacheFiles\s+106\s+105\s+OVER/);
  });
  it('a smaller bundle is never a warning', () => {
    expect(compareBudget(budget, { ...measured, criticalGzip: 10 }).some((l) => l.over)).toBe(
      false,
    );
  });
});

describe('budgetGate', () => {
  const measured = {
    criticalGzip: 1000,
    criticalRequests: 20,
    precacheFiles: 100,
    precacheBytes: 50_000,
  };
  const base: Budget = { ...makeBudget(measured, 5), reason: 'initial budget of the cold start' };
  const raised: Budget = {
    ...base,
    criticalGzip: 1200,
    reason: 'new chart library on the start page',
  };
  const gate = (over: Partial<Parameters<typeof budgetGate>[0]>) =>
    budgetGate({ budget: base, measured, accepted: false, ...over });

  it('inside the limit, no base: no errors', () => {
    expect(gate({})).toEqual([]);
  });

  it.each(['criticalGzip', 'criticalRequests'] as const)(
    '%s: exactly at the limit passes, one above fails and names the metric',
    (metric) => {
      const limit = budgetLimit(base, metric);
      expect(gate({ measured: { ...measured, [metric]: limit } })).toEqual([]);
      const errors = gate({ measured: { ...measured, [metric]: limit + 1 } });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain(metric);
    },
  );

  it('the precache file count over the limit is a warning only', () => {
    expect(gate({ measured: { ...measured, precacheFiles: 1000 } })).toEqual([]);
  });

  it('the precache size over the limit blocks', () => {
    const errors = gate({ measured: { ...measured, precacheBytes: 999_999 } });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('precacheBytes');
  });

  it('over the limit still fails with the label', () => {
    const errors = gate({ measured: { ...measured, criticalGzip: 5000 }, accepted: true });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('criticalGzip');
  });

  it('base given, budget unchanged: no errors with and without the label', () => {
    expect(gate({ base })).toEqual([]);
    expect(gate({ base, accepted: true })).toEqual([]);
  });

  describe('raising a blocking metric', () => {
    it('without the label: error names the label', () => {
      const errors = gate({ budget: raised, base });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain(BUDGET_LABEL);
    });
    it('with the label but no reason: reason error', () => {
      const { reason: _reason, ...noReason } = raised;
      const errors = gate({ budget: noReason, base, accepted: true });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('reason');
    });
    it('with the label and a too short reason: reason error', () => {
      const short = 'x'.repeat(MIN_REASON_LENGTH - 1);
      const errors = gate({ budget: { ...raised, reason: short }, base, accepted: true });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('reason');
      // whitespace does not count
      const padded = gate({
        budget: { ...raised, reason: `  ${short}  ` },
        base,
        accepted: true,
      });
      expect(padded).toHaveLength(1);
    });
    it('with the label and the reason of the base: reason error', () => {
      const errors = gate({ budget: { ...raised, reason: base.reason }, base, accepted: true });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('reason');
    });
    it('with the label and a new reason: no errors', () => {
      expect(gate({ budget: raised, base, accepted: true })).toEqual([]);
    });
    it('criticalRequests counts as well', () => {
      const errors = gate({
        budget: { ...raised, criticalGzip: base.criticalGzip, criticalRequests: 30 },
        base,
      });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain(BUDGET_LABEL);
    });
  });

  it('a higher tolerancePercent alone counts as a raise', () => {
    const errors = gate({ budget: { ...base, tolerancePercent: 10 }, base });
    expect(errors.some((e) => e.includes(BUDGET_LABEL))).toBe(true);
    expect(
      gate({
        budget: { ...raised, criticalGzip: base.criticalGzip, tolerancePercent: 10 },
        base,
        accepted: true,
      }),
    ).toEqual([]);
  });

  it('lowering the budget needs neither label nor reason', () => {
    const { reason: _reason, ...lowered } = { ...base, criticalGzip: 900, criticalRequests: 18 };
    expect(
      gate({
        budget: lowered,
        base,
        measured: { ...measured, criticalGzip: 900, criticalRequests: 18 },
      }),
    ).toEqual([]);
    expect(gate({ budget: { ...base, tolerancePercent: 2 }, base })).toEqual([]);
  });

  it('raising only the precache file count needs neither label nor reason', () => {
    expect(gate({ budget: { ...base, precacheFiles: 500 }, base })).toEqual([]);
  });

  it('raising the precache size needs the label and a new reason', () => {
    const errors = gate({ budget: { ...base, precacheBytes: 900_000 }, base });
    expect(errors.some((e) => e.includes('no label'))).toBe(true);
    expect(errors.every((e) => e.includes('precacheBytes'))).toBe(true);
  });

  it('a budget with a non-finite blocking field is an error, not a pass', () => {
    for (const bad of [Number.NaN, undefined as unknown as number]) {
      const errors = gate({ budget: { ...base, criticalGzip: bad } });
      expect(errors).toHaveLength(1);
      expect(errors[0]).toContain('criticalGzip');
    }
    expect(gate({ budget: { ...base, tolerancePercent: Number.NaN } })).toHaveLength(1);
  });

  it('a base budget with a non-finite field is an error', () => {
    const errors = gate({ base: { ...base, criticalRequests: Number.NaN } });
    expect(errors).toHaveLength(1);
    expect(errors[0]).toContain('base budget');
    expect(errors[0]).toContain('criticalRequests');
  });

  it('regression 2026-12: the settings leak (185 requests, 960.3 KB) fails both critical metrics', () => {
    const leakBudget: Budget = {
      version: 1,
      tolerancePercent: 5,
      criticalGzip: 728318,
      criticalRequests: 104,
      precacheFiles: 766,
      precacheBytes: 7971257,
    };
    const errors = budgetGate({
      budget: leakBudget,
      measured: {
        criticalGzip: 983388,
        criticalRequests: 185,
        precacheFiles: 790,
        precacheBytes: 8311055,
      },
      accepted: false,
    });
    expect(errors).toHaveLength(2);
    expect(errors.some((e) => e.includes('criticalGzip'))).toBe(true);
    expect(errors.some((e) => e.includes('criticalRequests'))).toBe(true);
  });
});

describe('isStale', () => {
  it('no build yet, or a source newer than the build: rebuild', () => {
    expect(isStale(undefined, [1])).toBe(true);
    expect(isStale(100, [50, 101])).toBe(true);
  });
  it('every source older than the build: reuse it', () => {
    expect(isStale(100, [50, 100])).toBe(false);
    expect(isStale(100, [])).toBe(false);
  });
});
