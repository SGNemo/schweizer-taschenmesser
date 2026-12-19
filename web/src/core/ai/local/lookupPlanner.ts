/**
 * Seam for the local model's lookup flow in a chat (`core/ai/access/loop.ts` calls it when the engine is local).
 * One-step stub for now: no special plan, so the loop behaves exactly as with a cloud engine. The two-step flow
 * (pick a module from the index, then one call with that module's schema) replaces this body later.
 */
import type { VisibleSet } from '@/core/ai/access/visible';

export type LookupPlan = { kind: 'none' };

export interface LookupPlanInput {
  question: string;
  set: VisibleSet;
  today: string;
}

/** The plan for a question; `none` = run the ordinary loop. */
export function planLookups(_input: LookupPlanInput): Promise<LookupPlan> {
  return Promise.resolve({ kind: 'none' });
}
