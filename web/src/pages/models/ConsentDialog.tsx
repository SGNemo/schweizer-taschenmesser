import type { CatalogueModel } from '@/core/ai/local/catalogue';
import { tAi } from '@/strings.ai';
import { Button, Dialog } from '@/ui';
import { gib, SPACE_RESERVE } from './format';
import styles from './ConsentDialog.module.css';

/**
 * The consent before a model download (Settings → Lokales Modell and the models page): size, source,
 * checksum, licence, and the free space when the shell reports it. Too little space (the shell's rule:
 * the missing bytes plus 200 MiB) locks the confirm button.
 */
export function ConsentDialog({
  model,
  freeBytes,
  partBytes = 0,
  onConfirm,
  onClose,
}: {
  model: CatalogueModel & { sha256: string };
  /** Free space on the models volume; unknown = no space line, no lock. */
  freeBytes?: number;
  /** Bytes of an unfinished download already on disk. */
  partBytes?: number;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const l = tAi.local;
  const c = l.consent;
  const space = tAi.models.space;
  // As the shell counts it: a part larger than the file is started over.
  const remaining = partBytes > model.bytes ? model.bytes : model.bytes - partBytes;
  const short = freeBytes !== undefined && freeBytes < remaining + SPACE_RESERVE;
  return (
    <Dialog
      open
      onClose={onClose}
      title={c.title(model.label)}
      footer={
        <>
          <Button onClick={onClose}>{l.cancel}</Button>
          <Button
            variant="primary"
            onClick={onConfirm}
            disabled={short}
            data-autofocus
            data-testid="local-consent-confirm"
          >
            {c.confirm}
          </Button>
        </>
      }
    >
      <p>{c.intro}</p>
      <dl className={styles.facts} data-testid="local-consent">
        <dt>{c.size}</dt>
        <dd>{l.size(gib(model.bytes, 2))}</dd>
        <dt>{c.source}</dt>
        <dd>
          huggingface.co/{model.repo} · {model.file}
        </dd>
        <dt>{c.checksum}</dt>
        <dd className={styles.mono}>{model.sha256}</dd>
        <dt>{c.license}</dt>
        <dd>
          <a href={model.license.url} target="_blank" rel="noreferrer">
            {model.license.name}
          </a>
        </dd>
      </dl>
      {freeBytes !== undefined ? (
        short ? (
          <p className={styles.short} role="status" data-testid="local-consent-short">
            {space.short(gib(remaining + SPACE_RESERVE), gib(freeBytes))}
          </p>
        ) : (
          <p data-testid="local-consent-space">
            {space.line(gib(freeBytes), gib(freeBytes - remaining))}
          </p>
        )
      ) : null}
      <p>{c.verify}</p>
    </Dialog>
  );
}
