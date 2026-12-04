import { useEffect, useRef, useState } from 'react';
import { suggestCaptureLine } from '@/core/mail/localAssist';
import { mailPrefill, type MailLinkType } from '@/core/mail/prefill';
import type { MailAccountRef, MailMessage } from '@/core/mail/types';
import { today } from '@/core/time/now';
import type { SavedCapture } from '@/quickCapture/targets';
import { CaptureForm } from '@/quickCapture/ui/CaptureForm';
import { announceSaved } from '@/quickCapture/ui/announceSaved';
import { t } from '@/strings';
import { Button, Checkbox, Dialog } from '@/ui';
import { sheetInvoiceId } from '../invoiceRow';
import { linkInvoiceToThread, mailDay, saveLink } from '../links';
import { useUiStore } from '@/stores/ui';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

/**
 * Create something from a mail: the capture sheet opens prefilled (what the mail's text suggests) and
 * saves only after "Speichern". The link to the mail is stored with the entry and listed here first,
 * so nothing is saved along unseen; the start of the mail text only goes into a note when ticked.
 */
export function LinkDialog({
  account,
  threadId,
  message,
  link,
  localAi = false,
  type,
  onClose,
}: {
  account: MailAccountRef;
  threadId: string;
  message: MailMessage;
  /** Address that opens the mail, without the account's address (`forStorage`); absent for sample mail. */
  link?: string;
  /** The local model may read mail (module setting): offers a suggestion for the line. */
  localAi?: boolean;
  type: MailLinkType | undefined;
  onClose: () => void;
}) {
  const [excerpt, setExcerpt] = useState(false);
  // An invoice from this message gets the id the mail list's „Anlegen“ uses (Kopf leer, Nachlese): the sheet
  // and the row find the same invoice, also on another device once it has synced. Not while a deleted invoice
  // sits under that id: bringing it back would write its old values, not the ones this sheet shows – the sheet
  // then saves a new one under its own id (the row knows it through the link). The sheet opens once this is
  // settled, so a quick save never misses the id.
  const [invoiceId, setInvoiceId] = useState<{ message: string; id?: string }>();
  useEffect(() => {
    let alive = true;
    void sheetInvoiceId(message.id).then(
      (id) => alive && setInvoiceId({ message: message.id, ...(id ? { id } : {}) }),
    );
    return () => {
      alive = false;
    };
  }, [message.id]);
  const idReady = invoiceId?.message === message.id;
  const idFor = idReady && invoiceId.id ? { invoice: invoiceId.id } : undefined;
  const [suggestion, setSuggestion] = useState<
    { phase: 'idle' } | { phase: 'working' } | { phase: 'done'; text: string } | { phase: 'none' }
  >({ phase: 'idle' });
  const [applied, setApplied] = useState<string | undefined>();

  /** After the sheet saved: the link back, and the right words for an invoice that was there already. */
  async function filed(saved: SavedCapture) {
    // An invoice also gets the synced link row invoice → this thread (thread id, cleaned subject, the mail's
    // day; planner hub S1): `dunning` when the sheet noted a reminder on an open invoice, else `origin`. Not for
    // a sample mail (the sheet says „kein Link“ there) and not when nothing was written. One undo takes entry
    // and link back.
    const unlink =
      saved.type === 'invoice' && link && saved.existed !== 'tombstone'
        ? await linkInvoiceToThread(
            saved.id,
            threadId,
            message.subject,
            mailDay(message.date),
            saved.amended ? 'dunning' : 'origin',
          )
        : undefined;
    if (saved.existed === true) {
      await saveLink(account.key, threadId, message.id, saved).catch(() => undefined);
      useUiStore
        .getState()
        .toast(saved.amended ? tMail.invoice.alreadyNoted : tMail.invoice.already);
      return;
    }
    // Not expected (the sheet saves the shown values anew over a deleted entry); if ever, nothing was written.
    if (saved.existed === 'tombstone')
      return void useUiStore.getState().toast(tMail.invoice.failed);
    await saveLink(account.key, threadId, message.id, saved).catch(() => undefined);
    await announceSaved(
      unlink
        ? {
            ...saved,
            // Both parts on their own: a failing entry undo must not leave the link row behind.
            undo: async () => {
              await Promise.allSettled([saved.undo(), unlink()]);
            },
          }
        : saved,
    );
  }

  // Saving ends in `close()` only after the link, the link row and the toast are written; by then the
  // thread view may be gone (another thread, another page). Nothing to reset or close then.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // A fresh start for the next time the dialog opens (another destination, another mail).
  const close = () => {
    if (!mounted.current) return;
    setSuggestion({ phase: 'idle' });
    setApplied(undefined);
    setExcerpt(false);
    onClose();
  };

  async function suggest(forType: MailLinkType) {
    setSuggestion({ phase: 'working' });
    try {
      const answer = await suggestCaptureLine(forType, message);
      setSuggestion(answer ? { phase: 'done', text: answer.text } : { phase: 'none' });
    } catch {
      setSuggestion({ phase: 'none' });
    }
  }
  const prefill = type
    ? mailPrefill(type, message, { link, threadId, today: today(), withExcerpt: excerpt })
    : undefined;

  return (
    <Dialog
      open={type !== undefined}
      onClose={close}
      title={type ? tMail.link.title(t.quickCapture.type[type]) : ''}
      size="roomy"
      askAfterTyping
    >
      {prefill && type ? (
        <div className={styles.panel}>
          <p className={styles.hint}>{tMail.link.intro}</p>
          {type === 'note' && prefill.excerpt ? (
            <>
              <Checkbox
                label={tMail.link.excerpt}
                checked={excerpt}
                onChange={(e) => setExcerpt(e.target.checked)}
              />
              {excerpt ? (
                <blockquote className={styles.excerpt}>{prefill.excerpt}</blockquote>
              ) : null}
            </>
          ) : null}
          {localAi ? (
            <div className={styles.panel} data-testid="mail-local-suggest">
              {suggestion.phase === 'done' ? (
                <>
                  <p>
                    <strong>{tMail.local.suggestion}:</strong> {suggestion.text}
                  </p>
                  <div className={styles.row}>
                    <Button
                      variant="primary"
                      onClick={() => {
                        setApplied(suggestion.text);
                        setSuggestion({ phase: 'idle' });
                      }}
                    >
                      {tMail.local.apply}
                    </Button>
                    <Button onClick={() => setSuggestion({ phase: 'idle' })}>
                      {tMail.local.discard}
                    </Button>
                  </div>
                </>
              ) : (
                <div className={styles.row}>
                  <Button
                    disabled={suggestion.phase === 'working'}
                    onClick={() => void suggest(type)}
                  >
                    {suggestion.phase === 'working' ? tMail.local.working : tMail.local.suggest}
                  </Button>
                  <span className={styles.hint}>
                    {suggestion.phase === 'none' ? tMail.local.none : tMail.local.privacy}
                  </span>
                </div>
              )}
            </div>
          ) : null}
          {idReady ? (
            <CaptureForm
              key={`${type}-${message.id}-${applied ?? ''}`}
              initialText={applied ?? prefill.text}
              initialType={type}
              extra={prefill.extra}
              onCancel={close}
              idFor={idFor}
              editFields
              onSaved={(saved) => void filed(saved).finally(close)}
            />
          ) : null}
          <p className={styles.hint}>{link ? tMail.link.stores : tMail.link.storesNothing}</p>
        </div>
      ) : null}
    </Dialog>
  );
}
