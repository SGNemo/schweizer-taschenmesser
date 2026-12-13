import { formatBytes } from '@/core/i18n/format';
import { NoticeField } from '@/core/deadline/NoticeField';
import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { t } from '@/strings';
import { tDraft } from '@/strings.draft';
import { deleteWithUndo } from '@/core/undo/withToast';
import {
  AdvancedFields,
  Button,
  DayField,
  Dialog,
  FileField,
  Form,
  FormActions,
  SelectField,
  Split,
  TextArea,
  TextField,
  useFormDraft,
} from '@/ui';
import { endOf, MAX_FILE_BYTES } from '../logic';
import { deleteDocument, saveDocument } from '../repo';
import { canPreview, FilePreview } from './FilePreview';
import type { Incoming } from '../incoming';
import { categoryLabel, categoryOfDoc, type ResolvedCategory } from '../categories';
import { documentSchema, NO_CATEGORY, type DocCategory, type VaultDocument } from '../schema';
import { tVault } from '@/strings.vault';

export type DocumentTarget = Stored<VaultDocument> | { draft: true } | null;

export function DocumentEditor({
  target,
  onClose,
  cats,
  defaultCategory,
  incoming,
}: {
  target: DocumentTarget;
  onClose: () => void;
  /** The live folders (`useCategories`). */
  cats: readonly ResolvedCategory[];
  /** A new document starts in this folder (the one the page is filtered to). */
  defaultCategory?: DocCategory;
  /** A new document from Downloads (L1b): its title and file prefilled, „Ohne Kategorie“. */
  incoming?: Incoming;
}) {
  const existing = target && 'id' in target ? target : null;
  return (
    <Dialog
      open={target !== null}
      onClose={onClose}
      title={existing ? tVault.edit : tVault.add}
      // a file from Downloads is gone with the dialog: Esc or a tap beside it asks first („Abbrechen“ does not)
      dirty={Boolean(incoming) && !existing}
    >
      {target ? (
        <Fields
          key={existing?.id ?? (incoming ? `incoming-${incoming.id}` : 'new')}
          existing={existing}
          onClose={onClose}
          cats={cats}
          defaultCategory={defaultCategory}
          incoming={existing ? undefined : incoming}
        />
      ) : null}
    </Dialog>
  );
}

function Fields({
  existing,
  onClose,
  cats,
  defaultCategory,
  incoming,
}: {
  existing: Stored<VaultDocument> | null;
  onClose: () => void;
  cats: readonly ResolvedCategory[];
  defaultCategory?: DocCategory;
  incoming?: Incoming;
}) {
  const live = new Set(cats.map((c) => c.id));
  // Typed text survives Esc or a tap beside the dialog (in memory, 30 minutes); "Abbrechen" and
  // saving drop it. A file from Downloads has a draft of its own hand-over: an older title never covers it.
  const dr = tDraft.use();
  const draft = useFormDraft(
    `vault:document:${existing?.id ?? (incoming ? `incoming-${incoming.id}` : 'new')}`,
    {
      title: existing?.title ?? incoming?.title ?? '',
      // A document whose folder is gone opens under "Ohne Kategorie", as the list shows it.
      category: existing
        ? categoryOfDoc(existing, live)
        : !incoming && defaultCategory && live.has(defaultCategory)
          ? defaultCategory
          : NO_CATEGORY,
      provider: existing?.provider ?? '',
      startDate: existing?.startDate ?? '',
      endDate: (existing && endOf(existing)) ?? '',
      notice: existing?.noticeDays as number | undefined,
      noticeMonths: existing?.noticeMonths as number | undefined,
      note: existing?.note ?? '',
    },
  );
  const { title, category, provider, startDate, endDate, notice, noticeMonths, note } =
    draft.values;
  const setTitle = (v: string) => draft.set('title', v);
  const setCategory = (v: DocCategory) => draft.set('category', v);
  const setProvider = (v: string) => draft.set('provider', v);
  const setStartDate = (v: string) => draft.set('startDate', v);
  const setEndDate = (v: string) => draft.set('endDate', v);
  const setNotice = (v: number | undefined, months?: number) => {
    draft.set('notice', v);
    draft.set('noticeMonths', months);
  };
  const setNote = (v: string) => draft.set('note', v);
  const [dateError, setDateError] = useState('');
  const [file, setFile] = useState<File | 'remove' | undefined>(incoming?.file);
  const [error, setError] = useState('');

  async function save() {
    const parsed = documentSchema.safeParse({
      title: title.trim(),
      // Left as it opened on a document whose folder is gone: keep its stored id (the folder may come back with an
      // undo or a late sync). A folder that went while the dialog was open: never into nowhere.
      category:
        existing && category === NO_CATEGORY && !live.has(existing.category)
          ? existing.category
          : live.has(category)
            ? category
            : NO_CATEGORY,
      provider: provider.trim() || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      noticeDays: notice,
      noticeMonths: notice === undefined ? undefined : noticeMonths,
      note: note.trim() || undefined,
      fileName: existing?.fileName,
      fileType: existing?.fileType,
      fileSize: existing?.fileSize,
    });
    if (!parsed.success) return setDateError(tVault.invalid);
    await saveDocument(existing?.id ?? null, parsed.data, file);
    draft.clear();
    onClose();
  }
  const cancel = () => {
    draft.clear();
    onClose();
  };

  const noticeInBasis = category === 'contract' || category === 'insurance';
  const shownFile =
    file instanceof File
      ? `${file.name} (${formatBytes(file.size)})`
      : file === 'remove' || !existing?.fileName
        ? undefined
        : `${existing.fileName}${existing.fileSize !== undefined ? ` (${formatBytes(existing.fileSize)})` : ''}`;

  return (
    <Form onSubmit={save}>
      {draft.restored ? (
        <p role="status" data-testid="draft-restored">
          {dr.restored}{' '}
          <Button variant="ghost" onClick={draft.discard}>
            {dr.discard}
          </Button>
        </p>
      ) : null}
      <TextField
        label={t.form.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        required
        data-autofocus
      />
      {/* Basis (0b-8 follow-up 7): title, kind and the date the deadlines follow; the rest is behind "Mehr Felder"
          and opens by itself once one of those fields holds something. */}
      <Split>
        <SelectField
          label={tVault.category}
          value={category}
          onChange={(e) => setCategory(e.target.value)}
        >
          {cats.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryLabel(c, tVault.categories)}
            </option>
          ))}
        </SelectField>
        <DayField
          label={tVault.endDate}
          value={endDate}
          onChange={(next) => {
            setEndDate(next);
            setDateError('');
          }}
          error={dateError}
        />
      </Split>
      {/* A contract or an insurance is filed for its cancellation deadline ("Jetzt wichtig", calendar): there the
          notice period stays in Basis; for a passport or a receipt it waits behind "Mehr Felder". */}
      {noticeInBasis ? (
        <NoticeField days={notice} months={noticeMonths} onChange={setNotice} max={730} />
      ) : null}
      <FileField
        label={tVault.file}
        hint={tVault.localOnly}
        error={error}
        fileName={shownFile ?? null}
        onFiles={(files) => {
          const picked = files[0];
          if (!picked) return;
          if (picked.size > MAX_FILE_BYTES)
            return setError(tVault.tooLarge(formatBytes(MAX_FILE_BYTES)));
          setError('');
          setFile(picked);
        }}
        onRemove={() => setFile('remove')}
        removeLabel={tVault.removeFile}
      />
      <AdvancedFields
        moduleId="vault"
        hasData={Boolean(provider || startDate || (notice !== undefined && !noticeInBasis) || note)}
      >
        <Split>
          <TextField
            label={tVault.provider}
            value={provider}
            onChange={(e) => setProvider(e.target.value)}
          />
          <DayField
            label={tVault.startDate}
            value={startDate}
            onChange={(next) => {
              setStartDate(next);
              setDateError('');
            }}
          />
        </Split>
        {noticeInBasis ? null : (
          <NoticeField days={notice} months={noticeMonths} onChange={setNotice} max={730} />
        )}
        <TextArea label={t.form.note} value={note} onChange={(e) => setNote(e.target.value)} />
      </AdvancedFields>
      {/* Below the wide layout a folder opens this dialog, not the panel: the preview is reached here. */}
      {existing?.fileName && file === undefined && canPreview(existing.fileType) ? (
        <FilePreview
          key={`${existing.id}:${existing.fileName}:${existing.fileSize}:${existing.updatedAt}`}
          id={existing.id}
          fileName={existing.fileName}
        />
      ) : null}
      <FormActions
        start={
          existing ? (
            <Button
              variant="danger"
              onClick={async () => {
                // No question: the toast offers "Rückgängig"; the file stays until it is restorable no more.
                await deleteWithUndo(() => deleteDocument(existing.id));
                draft.clear();
                onClose();
              }}
            >
              {t.actions.delete}
            </Button>
          ) : undefined
        }
      >
        <Button onClick={cancel}>{t.actions.cancel}</Button>
        <Button type="submit" variant="primary">
          {existing ? t.actions.save : tVault.add}
        </Button>
      </FormActions>
    </Form>
  );
}
