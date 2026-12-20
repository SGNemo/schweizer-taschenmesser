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
import { cloudAllowed, loadAiWriteSettings } from '@/core/ai/write/settings';
import { loadModuleStates } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { activeManifests } from '@/core/modules/contributions';
import { today } from '@/core/time/now';
import type { Thread } from './schema';

/** Operations a card shows at most (the write schema caps a proposal there too). */
export const PROPOSAL_OPS_MAX = 8;

/** `ops`: ready to write; `stale`: the proposal no longer fits (a target is gone, a module is hidden or invalid). */
export type PreparedProposal = { ok: true; ops: PreparedOp[] } | { ok: false };

/** What the card shows of one operation: kind, action, module, target and its lines. */
const shownKey = (op: PreparedOp) =>
  JSON.stringify([op.kind, op.action, op.module, op.targetId ?? null, op.lines]);

/** The fresh preparation shows the same as the card did (else a second confirm is needed). Pure. */
export function sameOps(shown: readonly PreparedOp[], fresh: readonly PreparedOp[]): boolean {
  return (
    shown.length === fresh.length && shown.every((op, i) => shownKey(op) === shownKey(fresh[i]!))
  );
}

/**
 * Writing is still allowed at commit time: AI writing on and, for a router chat, the cloud allowed for it (as the
 * access loop's `writeOf`).
 */
export async function writeAllowedNow(router: boolean): Promise<boolean> {
  try {
    const settings = await loadAiWriteSettings();
    return settings.enabled && (!router || cloudAllowed(settings, false));
  } catch {
    return false;
  }
}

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
      today: today(),
      visible: set.ids,
    });
    if (ops.some((op) => !op.ready || op.needsTarget || op.error)) return { ok: false };
    return { ok: true, ops };
  } catch {
    return { ok: false };
  }
}
