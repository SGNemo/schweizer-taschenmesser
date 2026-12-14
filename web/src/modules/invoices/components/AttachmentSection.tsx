import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { getBlob } from '@/core/blobs';
import { formatBytes } from '@/core/i18n/format';
import { getPlatform } from '@/core/platform';
import { Button, FileField } from '@/ui';
import {
  asPdf,
  ATTACHMENT_ACCEPT,
  attachmentKey,
  isAttachable,
  isInlineImage,
  MAX_ATTACHMENT_BYTES,
} from '../pay';
import type { Invoice } from '../schema';
import styles from '../routes/invoices.module.css';
import { tInvoices } from '@/strings.invoices';

export type AttachmentChoice = { kind: 'keep' } | { kind: 'remove' } | { kind: 'new'; file: File };

/**
 * The file of an invoice (PDF or photo). It stays in the device-local blob store: the note about it
 * is synced, the file is not, and the text says so. A photo is shown inline; a PDF opens or is saved.
 * Choices apply when the dialog is saved.
 */
export function AttachmentSection({
  invoiceId,
  meta,
  choice,
  onChoice,
}: {
  invoiceId: string | null;
  meta: Invoice['attachment'];
  choice: AttachmentChoice;
  onChoice: (c: AttachmentChoice) => void;
}) {
  const [error, setError] = useState('');
  const e = tInvoices.ext.attachment;

  // The file to show: the one just chosen, else the stored one (none on another device).
  const stored = useLiveQuery(
    async () =>
      choice.kind === 'keep' && meta && invoiceId ? getBlob(attachmentKey(invoiceId)) : undefined,
    [choice.kind, meta, invoiceId],
  );
  const blob = choice.kind === 'new' ? choice.file : choice.kind === 'keep' ? stored : undefined;
  const shown =
    choice.kind === 'new'
      ? { name: choice.file.name, mime: choice.file.type }
      : choice.kind === 'keep' && meta
        ? meta
        : undefined;
  // the synced note and the stored bytes must both say "photo"
  const isImage = isInlineImage(shown?.mime ?? '') && (!blob?.type || isInlineImage(blob.type));
  // An object URL lives as long as its file is shown. A photo (never SVG) goes only into an <img>; a PDF
  // only to „Öffnen“, and there always as `asPdf`, whatever the stored bytes really are.
  const url = useMemo(
    () => (blob ? URL.createObjectURL(isImage ? blob : asPdf(blob)) : undefined),
    [blob, isImage],
  );
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );

  function pick(files: FileList) {
    const file = files[0];
    if (!file) return;
    if (!isAttachable(file.type)) return setError(e.wrongType);
    if (file.size > MAX_ATTACHMENT_BYTES)
      return setError(e.tooBig(formatBytes(MAX_ATTACHMENT_BYTES)));
    setError('');
    onChoice({ kind: 'new', file });
  }

  return (
    <section className={styles.attachBox} aria-label={e.label}>
      <h3 className={styles.sectionTitle}>{e.label}</h3>
      {shown ? (
        <>
          <p>{e.previewOf(shown.name)}</p>
          {url && isImage ? (
            <img
              className={styles.attachImage}
              src={url}
              alt={e.previewOf(shown.name)}
              decoding="async"
            />
          ) : null}
          {url ? (
            <div className={styles.attachActions}>
              {shown.mime === 'application/pdf' ? (
                <Button variant="ghost" onClick={() => window.open(url, '_blank', 'noopener')}>
                  {e.open}
                </Button>
              ) : null}
              <Button
                variant="ghost"
                onClick={() =>
                  void blob?.arrayBuffer().then((data) =>
                    getPlatform().saveFile({
                      fileName: shown.name,
                      data: new Uint8Array(data),
                      mime: shown.mime,
                    }),
                  )
                }
              >
                {e.save}
              </Button>
            </div>
          ) : (
            <p className={styles.muted}>{choice.kind === 'keep' ? e.otherDevice : ''}</p>
          )}
        </>
      ) : null}
      <FileField
        label={e.label}
        labelHidden
        hint={e.localOnly}
        error={error || undefined}
        accept={ATTACHMENT_ACCEPT}
        buttonLabel={shown ? e.replace : e.add}
        fileName={shown?.name ?? null}
        onFiles={pick}
        onRemove={() => onChoice({ kind: 'remove' })}
        removeLabel={e.remove}
      />
    </section>
  );
}
