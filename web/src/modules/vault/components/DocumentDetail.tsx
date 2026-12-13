import { formatBytes } from '@/core/i18n/format';
import type { Stored } from '@/core/db/types';
import { formatDay, relativeDayLabel } from '@/core/time/dates';
import { t } from '@/strings';
import { tDeadline } from '@/strings.deadline';
import { PlanMark } from '@/core/entitylinks/PlanMark';
import { Button, DetailPanel } from '@/ui';
import { cancelDeadline, endOf, statusOf } from '../logic';
import type { VaultDocument } from '../schema';
import { canPreview, FilePreview } from './FilePreview';
import { tVault } from '@/strings.vault';

/**
 * The document picked in the list, in the panel of the wide page (master–detail): what the folder's small print
 * says, as a list of facts, and the note; a picture that was filed shows only after a tap on "Vorschau zeigen".
 * Changing it is the dialog behind "Bearbeiten"; renewing and downloading stay the row's own buttons.
 */
export function DocumentDetail({
  doc: d,
  day,
  hasFile,
  categoryName,
  onEdit,
  onClose,
}: {
  doc: Stored<VaultDocument>;
  day: string;
  hasFile: boolean;
  /** The folder it is shown in ("Ohne Kategorie" when its own is gone). */
  categoryName: string;
  onEdit: () => void;
  onClose: () => void;
}) {
  const state = statusOf(d, day);
  const end = endOf(d);
  const deadline = cancelDeadline(d);
  const long = (date: string) => formatDay(date, 'd. MMMM yyyy');
  const facts = [
    ...(d.provider ? [{ label: tVault.provider, value: d.provider }] : []),
    ...(d.startDate ? [{ label: tVault.startDate, value: long(d.startDate) }] : []),
    ...(end ? [{ label: tVault.endLabel, value: long(end) }] : []),
    ...(deadline
      ? [
          {
            label: tVault.deadlineLabel,
            value:
              state === 'missed'
                ? tDeadline.get().missedOn(long(deadline))
                : deadline >= day
                  ? `${long(deadline)} · ${relativeDayLabel(deadline, day)}`
                  : long(deadline),
          },
        ]
      : []),
    ...(d.fileName
      ? [
          {
            label: tVault.file,
            value: [
              d.fileName,
              d.fileSize !== undefined ? formatBytes(d.fileSize) : '',
              hasFile ? '' : tVault.fileElsewhere,
            ]
              .filter(Boolean)
              .join(' · '),
          },
        ]
      : []),
    ...(d.note ? [{ label: t.form.note, value: d.note }] : []),
  ];
  return (
    <DetailPanel
      testId="document-detail"
      eyebrow={categoryName}
      title={d.title}
      facts={facts}
      // „Im Plan · Mi“ (planner hub 2, 10b): its cancel or end occurrence's day; it names a day, not the document.
      mark={<PlanMark module="vault" id={d.id} variant="detail" />}
      onClose={onClose}
      actions={
        <Button onClick={onEdit} data-row-edit>
          {t.actions.edit}
        </Button>
      }
    >
      {facts.length === 0 ? <p>{tVault.detail.bare}</p> : null}
      {hasFile && d.fileName && canPreview(d.fileType) ? (
        <FilePreview key={`${d.id}:${d.fileName}:${d.fileSize}`} id={d.id} fileName={d.fileName} />
      ) : null}
    </DetailPanel>
  );
}
