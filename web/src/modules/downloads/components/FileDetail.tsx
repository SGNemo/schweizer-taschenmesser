import type { ReactNode } from 'react';
import { DetailPanel, Dialog } from '@/ui';
import styles from './FileDetail.module.css';

export interface DetailFact {
  label: string;
  value: ReactNode;
}

export interface FileDetailContent {
  /** Kind and source ("Dokument · PDF", "BitTorrent · Ordner"). */
  eyebrow: string;
  title: string;
  /** The size, the detail's one figure. */
  figure: string;
  facts: readonly DetailFact[];
  /** Long values (full path, address, checksum): each stacked under its label, so it wraps as a whole line. */
  long: readonly DetailFact[];
  actions: ReactNode;
}

function LongFacts({ facts }: { facts: readonly DetailFact[] }) {
  if (facts.length === 0) return null;
  return (
    <dl className={styles.facts}>
      {facts.map((f) => (
        <div key={f.label} className={styles.fact}>
          <dt>{f.label}</dt>
          <dd>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The detail of a picked tile (P7): beside the tiles in the panel of `SplitView` on a wide page, a dialog (a sheet on
 * the phone) below that width. Checksum, full path and address live here, not on the tile (P5).
 */
export function FileDetail({
  wide,
  content,
  label,
  onClose,
}: {
  wide: boolean;
  content: FileDetailContent | null;
  /** The dialog's title while it has no content (it closes then), "Details". */
  label: string;
  onClose: () => void;
}) {
  if (wide) {
    if (!content) return null;
    return (
      <DetailPanel
        eyebrow={content.eyebrow}
        title={content.title}
        figure={content.figure}
        facts={content.facts}
        actions={content.actions}
        onClose={onClose}
        testId="downloads-detail"
      >
        <LongFacts facts={content.long} />
      </DetailPanel>
    );
  }
  return (
    <Dialog
      open={content !== null}
      onClose={onClose}
      // read first, like a preview: the focus starts on the title, not on "Im Ordner zeigen"
      focusTitle
      title={content?.title ?? label}
      footer={content ? <div className={styles.actions}>{content.actions}</div> : null}
    >
      {content ? (
        <div className={styles.body} data-testid="downloads-detail">
          <p className={styles.eyebrow}>{content.eyebrow}</p>
          <p className={styles.figure}>{content.figure}</p>
          <LongFacts facts={[...content.facts, ...content.long]} />
        </div>
      ) : null}
    </Dialog>
  );
}
