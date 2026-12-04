import { useState } from 'react';
import { Link } from 'react-router';
import { settingsPath } from '@/core/settings/registry/paths';
import { hasFeature, mailSaveDraft } from '@/core/mail/service';
import type { MailAccountRef } from '@/core/mail/types';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Button, Dialog, Icon, IconButton, TextArea, TextField } from '@/ui';
import { toDraft, toOutgoing, type ComposeProblem, type ComposeState } from '../composeState';
import { pickAttachments } from '../pickAttachments';
import { queueSend } from '../pendingSend';
import {
  addSnippet,
  insertSnippet,
  ownText,
  readSnippets,
  removeSnippet,
  restoreSnippet,
  SNIPPETS_MAX,
  type Snippet,
} from '../snippets';
import { MailError } from './MailError';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

const size = (n: number) =>
  n >= 1_048_576 ? `${(n / 1_048_576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

function problemText(p: ComposeProblem): string {
  if (p.code === 'bad-address') return tMail.write.compose.invalidAddress(p.invalid.join(', '));
  return p.code === 'no-recipient' ? tMail.write.compose.noRecipient : tMail.write.compose.tooLarge;
}

/**
 * The compose window (new mail, reply, forward, draft). Two steps on purpose: the fields, then a review
 * ("Vor dem Senden prüfen") where the user confirms; only that confirmation starts the send window
 * (`pendingSend.ts`), and the window can still be withdrawn. Saving a draft needs the manage permission.
 */
export function ComposeDialog({
  account,
  initial,
  title,
  onClose,
}: {
  account: MailAccountRef;
  initial: ComposeState;
  title: string;
  onClose: () => void;
}) {
  const toast = useUiStore((st) => st.toast);
  const canSend = hasFeature(account, 'mail-send');
  const canDraft = hasFeature(account, 'mail-modify');
  const [s, setS] = useState(initial);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [draftError, setDraftError] = useState(false);
  const [snippets, setSnippets] = useState(readSnippets);
  const [snippetNote, setSnippetNote] = useState<
    { text: string; undo?: { snippet: Snippet; at: number } } | undefined
  >();
  const set = (patch: Partial<ComposeState>) => setS((old) => ({ ...old, ...patch }));
  const dirty = s.to + s.cc + s.subject + s.text !== '' || s.attachments.length > 0;

  function review() {
    const built = toOutgoing(s);
    if ('problem' in built) return setProblem(problemText(built.problem));
    setProblem(undefined);
    setStep('review');
  }

  function confirmSend() {
    if (queueSend(account, s) !== undefined) onClose();
  }

  async function saveDraft() {
    const mail = toDraft(s);
    if (!mail) return;
    setBusy(true);
    setDraftError(false);
    try {
      const saved = await mailSaveDraft(account, mail, s.draftId);
      set({ draftId: saved.id });
      toast(tMail.write.compose.draftSaved);
      onClose();
    } catch {
      setDraftError(true);
    } finally {
      setBusy(false);
    }
  }

  async function attach() {
    const { files, tooLarge } = await pickAttachments();
    if (files.length > 0)
      set({ attachments: [...s.attachments, ...files], forwardNote: undefined });
    setProblem(
      tooLarge.length > 0 ? tMail.write.compose.fileTooLarge(tooLarge.join(', ')) : undefined,
    );
  }

  const built = step === 'review' ? toOutgoing(s) : undefined;
  const mail = built && 'mail' in built ? built.mail : undefined;

  return (
    <Dialog
      open
      onClose={onClose}
      title={step === 'review' ? tMail.write.review.title : title}
      size="roomy"
      askAfterTyping={step === 'edit' && dirty}
    >
      {step === 'review' && mail ? (
        <div className={styles.panel} data-testid="mail-review">
          <dl className={styles.review}>
            <dt>{tMail.write.compose.to}</dt>
            <dd>
              {[...mail.to, ...mail.cc, ...mail.bcc]
                .map((a) => (a.name ? `${a.name} <${a.email}>` : a.email))
                .join(', ')}
            </dd>
            <dt>{tMail.write.compose.subject}</dt>
            <dd>{mail.subject || tMail.write.review.noSubject}</dd>
            <dt>{tMail.write.compose.body}</dt>
            <dd className={styles.reviewBody}>
              {mail.text.trim() || tMail.write.review.emptyBody}
            </dd>
            {mail.attachments.length > 0 ? (
              <>
                <dt>{tMail.write.compose.attachments}</dt>
                <dd>{mail.attachments.map((a) => a.filename).join(', ')}</dd>
              </>
            ) : null}
          </dl>
          <p className={styles.hint}>{tMail.write.review.hint}</p>
          <div className={styles.row}>
            <Button onClick={() => setStep('edit')}>{tMail.write.review.back}</Button>
            <Button variant="primary" data-autofocus onClick={confirmSend}>
              {tMail.write.review.confirm}
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.panel}>
          <TextField
            label={tMail.write.compose.to}
            value={s.to}
            onChange={(e) => set({ to: e.target.value })}
            data-autofocus={!s.to}
          />
          <TextField
            label={tMail.write.compose.cc}
            value={s.cc}
            onChange={(e) => set({ cc: e.target.value })}
          />
          <details>
            <summary>{tMail.write.compose.moreRecipients}</summary>
            <TextField
              label={tMail.write.compose.bcc}
              value={s.bcc}
              onChange={(e) => set({ bcc: e.target.value })}
            />
          </details>
          <TextField
            label={tMail.write.compose.subject}
            value={s.subject}
            onChange={(e) => set({ subject: e.target.value })}
          />
          <TextArea
            label={tMail.write.compose.body}
            rows={10}
            value={s.text}
            onChange={(e) => set({ text: e.target.value })}
            data-autofocus={!!s.to}
          />
          {/* Folded: a quiet way to the user's own texts; nothing is inserted by itself. */}
          <details className={styles.snippets}>
            <summary>{tMail.write.compose.snippets}</summary>
            {snippets.length === 0 ? (
              <p className={styles.hint}>{tMail.write.compose.snippetsEmpty}</p>
            ) : (
              <ul className={styles.attachments}>
                {snippets.map((sn, i) => (
                  <li key={sn.text} className={styles.attachment}>
                    <span className={styles.savedText} title={sn.text}>
                      {sn.name}
                    </span>
                    <span className={styles.row}>
                      <Button
                        aria-label={tMail.write.compose.snippetInsert(sn.name)}
                        onClick={() => {
                          set({ text: insertSnippet(s.text, sn, s.prefill) });
                          setSnippetNote(undefined);
                        }}
                      >
                        {tMail.write.compose.snippetInsertLabel}
                      </Button>
                      <IconButton
                        label={tMail.write.compose.snippetRemove(sn.name)}
                        onClick={() => {
                          setSnippets(removeSnippet(sn.text));
                          setSnippetNote({
                            text: tMail.write.compose.snippetRemoved(sn.name),
                            undo: { snippet: sn, at: i },
                          });
                        }}
                      >
                        <Icon name="close" size={16} />
                      </IconButton>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <Button
              variant="ghost"
              // Only the user's own words: never the quote or a forwarded mail.
              disabled={s.fromDraft || ownText(s.text, s.prefill).trim() === ''}
              onClick={() => {
                if (snippets.length >= SNIPPETS_MAX)
                  return setSnippetNote({ text: tMail.write.compose.snippetsFull });
                const { list, added } = addSnippet(ownText(s.text, s.prefill));
                setSnippets(list);
                setSnippetNote({
                  text: added ? tMail.write.compose.snippetSaved : tMail.write.compose.snippetKnown,
                });
              }}
            >
              {tMail.write.compose.snippetSave}
            </Button>
            {/* Said here, not in a toast: the compose window is modal and would cover it. */}
            <p className={styles.hint} aria-live="polite">
              {snippetNote ? (
                <>
                  {snippetNote.text}{' '}
                  {snippetNote.undo ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        const { snippet, at } = snippetNote.undo!;
                        const list = restoreSnippet(snippet, at);
                        setSnippets(list);
                        // The list filled up meanwhile: say so instead of losing it without a word.
                        setSnippetNote(
                          list.some((x) => x.text === snippet.text)
                            ? undefined
                            : { text: tMail.write.compose.snippetsFull },
                        );
                      }}
                    >
                      {tMail.write.undo}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </p>
            <p className={styles.hint}>{tMail.write.compose.snippetsHint}</p>
          </details>
          <div>
            {s.attachments.length > 0 ? (
              <ul className={styles.attachments}>
                {s.attachments.map((a, i) => (
                  <li key={`${a.filename}-${i}`} className={styles.attachment}>
                    <span>
                      {a.filename} <span className={styles.meta}>({size(a.data.length)})</span>
                    </span>
                    <Button
                      aria-label={tMail.write.compose.removeAttachment(a.filename)}
                      onClick={() =>
                        set({
                          attachments: s.attachments.filter((_, j) => j !== i),
                          forwardNote: undefined,
                        })
                      }
                    >
                      {t.actions.delete}
                    </Button>
                  </li>
                ))}
              </ul>
            ) : null}
            {s.forwardNote ? (
              <p className={styles.hint} role="status">
                {s.forwardNote}
              </p>
            ) : null}
            <Button onClick={() => void attach()}>{tMail.write.compose.attach}</Button>
            <p className={styles.hint}>{tMail.write.compose.attachNote}</p>
          </div>
          {problem ? (
            <p className={styles.problem} role="alert">
              {problem}
            </p>
          ) : null}
          {draftError ? <MailError code="denied" /> : null}
          {!canSend ? (
            <p className={styles.hint}>
              {tMail.write.compose.noSendPermission}{' '}
              <Link to={settingsPath('verbindungen', 'connectors')} onClick={onClose}>
                {t.mail.panel.manage}
              </Link>
            </p>
          ) : null}
          <div className={styles.row}>
            <Button onClick={onClose}>{tMail.write.compose.discard}</Button>
            {canDraft ? (
              <Button disabled={busy} onClick={() => void saveDraft()}>
                {tMail.write.compose.saveDraft}
              </Button>
            ) : null}
            {canSend ? (
              <Button variant="primary" onClick={review}>
                {tMail.write.compose.send}
              </Button>
            ) : null}
          </div>
        </div>
      )}
    </Dialog>
  );
}
