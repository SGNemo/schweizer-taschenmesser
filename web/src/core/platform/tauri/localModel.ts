import { Channel, invoke } from '@tauri-apps/api/core';
import { assertNetworkAllowed } from '@/core/net/netlog';
import type {
  LocalGenerateResult,
  LocalModelImport,
  LocalModelInfo,
  LocalModelService,
  LocalModelStatus,
} from '../localModel';
import { noLocalModel } from '../localModel';

type ProgressEvent = { event: 'progress'; data: { done: number; total: number } };
type TokenEvent = { event: 'piece'; data: { text: string } };

/** `llm_status` as Rust sends it: optional fields arrive as `null`. */
type RawStatus = Omit<LocalModelStatus, 'freeBytes' | 'partials'> & {
  freeBytes?: number | null;
  partials?: LocalModelStatus['partials'] | null;
};

/** `null` → missing, so the rest of the app only sees `undefined` for "not known". */
function toStatus(raw: RawStatus): LocalModelStatus {
  const { freeBytes, partials, ...rest } = raw;
  return {
    ...rest,
    ...(freeBytes != null ? { freeBytes } : {}),
    ...(partials != null ? { partials } : {}),
  };
}

/** Rust errors arrive as plain strings (`checksum`, `network`, …); keep them as the message. */
const asError = (e: unknown): Error => (e instanceof Error ? e : new Error(String(e)));

/** Bridge to `src-tauri/src/local_llm.rs`: the desktop shell and the Android app (no `llm_import` there). */
export function createLocalModel(supported: boolean): LocalModelService {
  if (!supported) return noLocalModel;
  return {
    supported: true,
    status: () => invoke<RawStatus>('llm_status').then(toStatus),
    async download(spec, onProgress, signal) {
      assertNetworkAllowed(new URL(spec.url).host, 'download');
      const channel = new Channel<ProgressEvent>();
      channel.onmessage = (m) => onProgress(m.data.done, m.data.total);
      const cancel = () => void invoke('llm_download_cancel');
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        // only the file name: the shell takes source, checksum and size from its own catalogue
        await invoke('llm_download', { file: spec.file, onEvent: channel });
      } catch (e) {
        throw asError(e);
      } finally {
        signal?.removeEventListener('abort', cancel);
      }
    },
    remove: (file) =>
      invoke<void>('llm_remove', { file }).catch((e: unknown) => Promise.reject(asError(e))),
    async importFile(onProgress, signal) {
      const channel = new Channel<ProgressEvent>();
      channel.onmessage = (m) => onProgress(m.data.done, m.data.total);
      const cancel = () => void invoke('llm_download_cancel');
      signal?.addEventListener('abort', cancel, { once: true });
      try {
        return (
          (await invoke<LocalModelImport | null>('llm_import', { onEvent: channel })) ?? undefined
        );
      } catch (e) {
        throw asError(e);
      } finally {
        signal?.removeEventListener('abort', cancel);
      }
    },
    load: (file, options) =>
      invoke<LocalModelInfo>('llm_load', {
        file,
        gpu: options.gpu,
        context: options.context,
      }).catch((e: unknown) => Promise.reject(asError(e))),
    unload: () => invoke<void>('llm_unload'),
    async generate(request, options) {
      const channel = new Channel<TokenEvent>();
      channel.onmessage = (m) => options?.onToken?.(m.data.text);
      const cancel = () => void invoke('llm_cancel');
      options?.signal?.addEventListener('abort', cancel, { once: true });
      try {
        return await invoke<LocalGenerateResult>('llm_generate', {
          prompt: request.prompt,
          grammar: request.grammar ?? null,
          maxTokens: request.maxTokens,
          sampling: request.sampling ?? null,
          onToken: channel,
        });
      } catch (e) {
        throw asError(e);
      } finally {
        options?.signal?.removeEventListener('abort', cancel);
      }
    },
  };
}
