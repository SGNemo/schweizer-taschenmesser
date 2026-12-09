/**
 * „Zu Unterlagen …“ (L1b): a file that arrived goes into the documents module as a copy, in two clicks. The bytes are
 * read here only after the click (from Rust, by job id or token: never a path), handed over by `document.requested`
 * and held in memory by the documents module, which opens its prefilled „Neuer Eintrag“ dialog; nothing is stored
 * before „Speichern“. The file stays where it is (copy, not move). Documents off: offered to switch on first, as the
 * browser does for Downloads.
 */
import { bus } from '@/core/events';
import {
  DOCUMENT_MAX_BYTES,
  documentRefusal,
  documentTitle,
  mimeOfName,
  type DocumentRefusal,
} from '@/core/io/documentFile';
import type { DownloadJob } from '@/core/platform/downloads';
import { loadModuleStates } from '@/core/modules/activation';
import { offerEnableModule } from '@/core/modules/offerEnable';
import { useUiStore } from '@/stores/ui';
import { tDownloads } from '@/strings.downloads';
import { formatBytes } from './format';

/** Why a finished download may not go into the documents; `null` when it may (and while it is not done: no entry). */
export function jobRefusal(job: DownloadJob): DocumentRefusal | null {
  return documentRefusal(job.fileName, job.total ?? job.done);
}

/** Whether „Zu Unterlagen …“ is offered for a download. */
export function jobCanFile(job: DownloadJob): boolean {
  return job.state === 'done' && jobRefusal(job) === null;
}

/** The detail's line on why there is no „Zu Unterlagen …“ for a done file; `null` when there is one. */
export function refusalWords(name: string, size: number): string | null {
  const why = documentRefusal(name, size);
  if (why === 'type') return tDownloads.toVault.notPlain;
  if (why === 'too-large') return tDownloads.toVault.tooLarge(formatBytes(DOCUMENT_MAX_BYTES));
  return null;
}

/** The reason for a refused read in words; a code the page does not know reads as „not readable“. */
export function readFailure(e: unknown): string {
  const code = e instanceof Error ? e.message : '';
  const words = tDownloads.toVault.failed;
  return code === 'too-large' ? words.tooLarge : code === 'gone' ? words.gone : words.notReadable;
}

/** Reads, hands over and – once the documents hold the file – goes to their dialog. */
export async function fileToVault(
  name: string,
  read: () => Promise<Blob>,
  navigate: (to: string) => void,
): Promise<void> {
  const { toast } = useUiStore.getState();
  const go = async () => {
    let blob: Blob;
    try {
      blob = await read();
    } catch (e) {
      toast(readFailure(e));
      return;
    }
    const file = new File([blob], name, { type: mimeOfName(name) || blob.type });
    let answer: 'ok' | 'too-large' | undefined;
    await bus.emit('document.requested', {
      title: documentTitle(name),
      file,
      reply: (o) => (answer = o),
    });
    if (answer === 'ok') navigate('/vault?incoming=1');
    else if (answer === 'too-large') toast(tDownloads.toVault.failed.tooLarge);
    // no answer: the documents went off in between
    else offerEnableModule('vault', tDownloads.toVault.needModule, go);
  };
  const states = await loadModuleStates();
  if (states.vault) await go();
  else offerEnableModule('vault', tDownloads.toVault.needModule, go);
}
