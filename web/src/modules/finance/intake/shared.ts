/**
 * Bank files shared from another app (finance & saving package 4b): Android hands them over through the core hand-off
 * (`core/handoff/bankFile.ts`), the installed PWA through its service worker (`pwa/shareTarget.ts`). Each becomes a
 * quiet import line marked „geteilt“; nothing is written before "Übernehmen". The Android copy is deleted once the
 * line is answered.
 */
import { onSharedBankFile, takeSharedBankFiles } from '@/core/handoff/bankFile';
import { SHARE_FILE_PATH } from '@/pwa/shareTarget';
import { addBankFile } from './line';

async function drain(): Promise<void> {
  for (const f of takeSharedBankFiles())
    await addBankFile(
      { name: f.name, size: f.size, arrayBuffer: f.read },
      { source: 'share', release: f.release },
    ).catch(() => undefined);
}

/** Runs while finance is on: takes every shared file now and whenever one is offered. */
export function startSharedIntake(): () => void {
  void drain();
  return onSharedBankFile(() => void drain());
}

/** What the PWA's service worker refused before keeping anything (extension or size). */
export type PwaRefusal = 'unknown' | 'tooLarge';

/**
 * The PWA: `/finance?…&intake=<token>` – the page fetches the file once (`GET /share-file/<token>`, which the
 * service worker serves and forgets). A file the worker lost (it was stopped) is no line: sharing again is the way.
 */
export async function takePwaShare(token: string, fetcher: typeof fetch = fetch): Promise<void> {
  if (!/^[\w-]{8,64}$/.test(token)) return;
  const res = await fetcher(`${SHARE_FILE_PATH}${token}`, { cache: 'no-store' }).catch(
    () => undefined,
  );
  if (!res?.ok) return;
  const name = decodeURIComponent(res.headers.get('x-file-name') ?? '') || 'datei.csv';
  const bytes = await res.arrayBuffer();
  await addBankFile(
    { name, size: bytes.byteLength, arrayBuffer: async () => bytes },
    { source: 'pwa' },
  );
}

/** A refusal the worker passed on (`intakeRefused=<reason>`): only the sentence, nothing was kept. */
export async function showPwaRefusal(reason: string): Promise<void> {
  if (reason !== 'unknown' && reason !== 'tooLarge') return;
  await addBankFile(
    {
      // Only the sentence: the checks see a name without extension ("unknown") or an oversize; nothing is read.
      name: reason === 'unknown' ? 'datei' : 'datei.csv',
      size: reason === 'tooLarge' ? Number.MAX_SAFE_INTEGER : 0,
      arrayBuffer: () => Promise.reject(new Error('refused')),
    },
    { source: 'pwa' },
  );
}
