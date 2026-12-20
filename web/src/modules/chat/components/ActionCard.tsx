import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { commitOps, undoGroup } from '@/core/ai/write/commit';
import { useAiWriteSettings } from '@/core/ai/write/settings';
import type { PreparedOp } from '@/core/ai/write/types';
import type { Stored } from '@/core/db/types';
import { availableManifests } from '@/core/modules/available';
import { settingsPath } from '@/core/settings/registry/paths';
import { useUiStore } from '@/stores/ui';
import { tAi } from '@/strings.ai';
import { tChat } from '@/strings.chat';
import { Button, Icon } from '@/ui';
import styles from '../chat.module.css';
import { setProposalState } from '../engine';
import { PROPOSAL_OPS_MAX, prepareStored, type PreparedProposal } from '../proposal';
import type { Message } from '../schema';

/**
 * The lines a new entry shows: only the fields the proposal set and those the module filled in (required ones end up
 * in one of the two, else the proposal is stale), not untouched schema defaults („Erledigt: Nein“). Other kinds: all.
 */
export function shownLines(op: PreparedOp): PreparedOp['lines'] {
  if (op.kind !== 'create') return op.lines;
  const set = new Set(
    [...Object.keys(op.source.data ?? {}), ...op.defaulted].map((k) => k.toLowerCase()),
  );
  const lines = op.lines.filter((l) => set.has(l.field.toLowerCase()));
  return lines.length > 0 ? lines : op.lines;
}

/** One operation as the card shows it: what, where, before → after; a delete says so. */
function OpView({ op }: { op: PreparedOp }) {
  const lines = shownLines(op);
  return (
    <li className={styles.actionOp} data-testid="chat-action-op">
      <p className={styles.lookupHeading}>
        {op.actionLabel} · {op.moduleName}
        {op.targetTitle && op.kind !== 'create' ? ` · ${op.targetTitle}` : ''}
      </p>
      {lines.length > 0 ? (
        <dl className={styles.actionLines}>
          {lines.map((l) => (
            <div key={l.field}>
              <dt>{l.label}</dt>
              <dd>
                {l.from !== undefined && l.to !== undefined ? (
                  <>
                    <del>{l.from}</del>
                    <span aria-hidden="true"> → </span>
                    <ins>{l.to}</ins>
                  </>
                ) : (
                  (l.to ?? l.from)
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {op.kind === 'delete' ? (
        <p className={styles.actionDelete}>
          <Icon name="trash" size={14} />
          {tAi.write.willDelete}
        </p>
      ) : null}
    </li>
  );
}

/**
 * Under an answer that proposes changes (`propose_actions`): the preview of every operation, and nothing is written
 * before „Übernehmen“. The stored proposal is checked and prepared again when the card renders and right before
 * writing; one that no longer fits writes nothing. With AI writing switched off there is no confirm button.
 */
export function ActionCard({
  message,
  visible,
}: {
  message: Stored<Message>;
  /** The chat's visible module ids now. */
  visible: readonly string[];
}) {
  const proposal = message.proposal!;
  const [write] = useAiWriteSettings();
  const navigate = useNavigate();
  const [prepared, setPrepared] = useState<PreparedProposal>();
  const writing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const card = useRef<HTMLElement>(null);
  const key = visible.join(',');
  const open = proposal.state === 'open';

  useEffect(() => {
    if (!open) return;
    let live = true;
    void prepareStored(proposal.intent, { contextModules: key ? key.split(',') : [] }).then((p) => {
      if (live) setPrepared(p);
    });
    return () => {
      live = false;
    };
  }, [open, proposal.intent, key]);

  // After a choice on this card its buttons are gone: the focus stays on the card. Its new title („Übernommen …“) is
  // announced once, by the message list's live region (the card has no live region of its own).
  useEffect(() => {
    if (!open && writing.current) card.current?.focus();
  }, [open]);

  const loading = write === undefined;
  const off = !loading && !write.enabled;
  const ops = prepared?.ok ? prepared.ops.slice(0, PROPOSAL_OPS_MAX) : [];
  const deletes = ops.some((op) => op.kind === 'delete');

  async function confirm() {
    // One write per card: a double click or a second tap does nothing.
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    setFailed(false);
    try {
      // Checked again right before writing: the data may have changed since the card was shown.
      const again = await prepareStored(proposal.intent, {
        contextModules: key ? key.split(',') : [],
      });
      if (!again.ok) {
        setPrepared(again);
        writing.current = false;
        return;
      }
      const list = again.ops.slice(0, PROPOSAL_OPS_MAX);
      const manifests = availableManifests();
      const res = await commitOps(list, {
        manifests,
        source: list.map((o) => o.actionLabel).join(', '),
      });
      await setProposalState(message.id, 'confirmed', res.written);
      const { toast } = useUiStore.getState();
      const note = res.conflicts > 0 ? ` ${tAi.write.conflicts(res.conflicts)}` : '';
      toast(
        `${tChat.access.appliedToast(res.written)}${note}`,
        {
          label: tChat.access.undo,
          run: () => {
            void undoGroup(res.groupId, { manifests }).then((u) =>
              toast(
                u.kept > 0 ? `${tAi.write.undone} ${tAi.write.undoKept(u.kept)}` : tAi.write.undone,
              ),
            );
          },
        },
        'check',
      );
    } catch (e) {
      console.error('[chat] write failed', e);
      setFailed(true);
      writing.current = false;
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    if (writing.current) return;
    writing.current = true;
    await setProposalState(message.id, 'cancelled');
  }

  const title =
    proposal.state === 'confirmed'
      ? tChat.access.applied(proposal.confirmed ?? 0)
      : proposal.state === 'cancelled'
        ? tChat.access.discarded
        : prepared?.ok
          ? tChat.access.actionTitle(ops.length)
          : prepared
            ? tChat.access.stale
            : '';

  return (
    <section
      ref={card}
      tabIndex={-1}
      className={styles.proposal}
      aria-label={tChat.access.actionTitle(ops.length || 1)}
      data-testid="chat-action-card"
    >
      <p className={styles.proposalTitle}>
        {proposal.state === 'confirmed' ? <Icon name="check" size={16} /> : null}
        {title}
      </p>
      {open && prepared?.ok ? (
        <>
          <p className={styles.usage}>{tChat.access.actionNothing}</p>
          <ul className={styles.lookupList}>
            {ops.map((op) => (
              <OpView key={`${op.index}-${op.action}`} op={op} />
            ))}
          </ul>
          {failed ? (
            <p role="alert" className={styles.usage}>
              {tAi.write.failed}
            </p>
          ) : null}
          {loading ? null : off ? (
            <>
              <p className={styles.usage}>{tChat.context.writeOff}</p>
              <div>
                <Button
                  variant="ghost"
                  onClick={() => void navigate(settingsPath('ki', 'ai-write'))}
                >
                  {tChat.errorCard.openAiSettings}
                </Button>
              </div>
            </>
          ) : (
            <div className={styles.previewActions}>
              <Button disabled={busy} onClick={() => void cancel()}>
                {tChat.access.discard}
              </Button>
              <Button
                variant="primary"
                disabled={busy}
                aria-busy={busy || undefined}
                onClick={() => void confirm()}
              >
                {deletes ? tChat.access.applyDelete : tChat.access.apply}
              </Button>
            </div>
          )}
        </>
      ) : null}
    </section>
  );
}
