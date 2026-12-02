import { describe, expect, it } from 'vitest';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import type { PlanState } from '../planState';
import { rowPlanEntry } from '../rowPlan';

const mark = { kind: 'day', date: '2026-12-03', rowKey: 'todos:a' } as unknown as PlanMarkState;
const states: PlanState[] = [
  { kind: 'none' },
  { kind: 'unplanned' },
  { kind: 'excluded' },
  { kind: 'planned', date: '2026-12-03', locked: false },
  { kind: 'passed', date: '2026-12-01', locked: true },
];
const noop = () => undefined;

describe('rowPlanEntry (QA 7 T9)', () => {
  it('never offers two plan entries, whatever the state', () => {
    for (const plan of states)
      for (const m of [undefined, mark])
        expect(
          rowPlanEntry({ mark: m, plan, onPlanShow: noop, onPlanChoose: noop }).length,
        ).toBeLessThanOrEqual(1);
  });

  it('„Im Planer zeigen“ once the mark stands, else „In den Plan …“, none without the planner', () => {
    expect(rowPlanEntry({ mark, plan: states[3], onPlanShow: noop, onPlanChoose: noop })).toEqual([
      expect.objectContaining({ id: 'in-planner', label: 'Im Planer zeigen' }),
    ]);
    expect(rowPlanEntry({ plan: states[1], onPlanShow: noop, onPlanChoose: noop })).toEqual([
      expect.objectContaining({ id: 'to-plan', label: 'In den Plan …' }),
    ]);
    expect(rowPlanEntry({ plan: states[0], onPlanShow: noop, onPlanChoose: noop })).toEqual([]);
  });
});
