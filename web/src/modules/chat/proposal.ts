/**
 * A stored proposal of `propose_actions` (`message.proposal.intent`, JSON) checked again and prepared for its card:
 * validated like the access loop does (`validateWrite`, only modules visible in the chat and allowed to write), then
 * resolved on the device (`prepareProposal`). Called when the card renders and again right before writing; nothing
 * here writes.
 */
import { validateWrite } from '@/core/ai/access/loop';
import { WRITE_TOOL } from '@/core/ai/access/tools';
import { visibleSet } from '@/core/ai/access/visible';
import { writableModules } from '@/core/ai/prompt';
import { prepareProposal } from '@/core/ai/write/prepare';
import type { PreparedOp } from '@/core/ai/write/types';
import { loadAiWriteSettings } from '@/core/ai/write/settings';
import { loadModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { activeManifests } from '@/core/modules/contributions';
import { today } from '@/core/time/now';
import { messageRepo } from './repo';
import type { Thread } from './schema';

/** Operations a card shows at most (the write schema caps a proposal there too). */
export const PROPOSAL_OPS_MAX = 8;

type Database = Parameters<typeof prepareProposal>[1]['database'];

/**
 * The app database for resolving targets. STOPGAP (open point of PR 2): modules never import `@/core/db/db`, and
 * `prepareProposal` takes the database as a required argument (unlike `commitOps`, where it is optional); the repo's
 * Dexie table knows its database. Reads only. Replace with an optional `database` in core once decided.
 */
const database = (): Database => (messageRepo.table as unknown as { db: Database }).db;

/** `ops`: ready to write; `stale`: the proposal no longer fits (a target is gone, a module is hidden or invalid). */
export type PreparedProposal = { ok: true; ops: PreparedOp[] } | { ok: false };

export async function prepareStored(
  intent: unknown,
  thread: Pick<Thread, 'contextModules'>,
): Promise<PreparedProposal> {
  try {
    const states = await loadModuleStates();
    const manifests = activeManifests(states);
    const set = await visibleSet(manifests, thread.contextModules);
    const write = await loadAiWriteSettings();
    const writable = writableModules(set.query, write.modulesOff).map((m) => m.id);
    const checked = validateWrite({ name: WRITE_TOOL, input: intent }, writable);
    if (!checked || checked.ops.length === 0 || checked.ops.length > PROPOSAL_OPS_MAX)
      return { ok: false };
    const ops = await prepareProposal(checked.ops, {
      manifests,
      known: availableManifests(),
      database: database(),
      today: today(),
      visible: set.ids,
    });
    if (ops.some((op) => !op.ready || op.needsTarget || op.error)) return { ok: false };
    return { ok: true, ops };
  } catch {
    return { ok: false };
  }
}
