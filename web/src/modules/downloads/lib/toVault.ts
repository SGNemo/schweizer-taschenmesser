import { formatBytes } from '@/core/i18n/format';
/**
 * „Zu Unterlagen …“ (L1b): a file that arrived goes into the documents module as a copy, in two clicks. The bytes are
 * read here only after the click (from Rust, by job id or token: never a path), handed over by `document.requested`
 * and held in memory by the documents module, which opens its prefilled „Unterlage eintragen“ dialog; nothing is
 * stored before its button. The file stays where it is (copy, not move). Documents off: offered to switch on first, as the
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
import { whenServicesSettled } from '@/core/modules/servicesReady';
import { useUiStore } from '@/stores/ui';
import { tDownloads } from '@/strings.downloads';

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
  if (code === 'too-large') return words.tooLarge(formatBytes(DOCUMENT_MAX_BYTES));
  if (code === 'gone') return words.gone;
  // the exchange refuses while a phone controls mouse and keyboard: only for now
  if (code === 'busy-controlled') return words.busy;
  return words.notReadable;
}

/** One hand-over at a time: any other click while a file is read does nothing (a read of ≤ 10 MB is short). */
let inFlight = false;

/** Reads, hands over and – once the documents hold the file – goes to their dialog. */
export async function fileToVault(
  name: string,
  read: () => Promise<Blob>,
  navigate: (to: string) => void,
): Promise<void> {
  const { toast } = useUiStore.getState();
  const go = async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      let blob: Blob;
      try {
        blob = await read();
      } catch (e) {
        toast(readFailure(e));
        return;
      }
      const file = new File([blob], name, { type: mimeOfName(name) || blob.type });
      // the documents' service may still be starting (right after the app opened)
      await whenServicesSettled();
      let answer: 'ok' | 'too-large' | undefined;
      await bus.emit('document.requested', {
        title: documentTitle(name),
        file,
        reply: (o) => (answer = o),
      });
      if (answer === 'ok') navigate('/vault?incoming=1');
      else if (answer === 'too-large')
        toast(tDownloads.toVault.failed.tooLarge(formatBytes(DOCUMENT_MAX_BYTES)));
      // no answer although the module is on (it went off in between, or the app locked): said, not offered again,
      // so the switch-on offer never loops
      else toast(tDownloads.toVault.failed.noAnswer);
    } finally {
      inFlight = false;
    }
  };
  const states = await loadModuleStates();
  if (states.vault) await go();
  else offerEnableModule('vault', tDownloads.toVault.needModule, go);
}
