/**
 * Stand-in for the native local model in tests and E2E builds: a scripted answer, a tiny "download"
 * that keeps a part when it is aborted and resumes it like the shell. Invented values only; it never
 * touches the disk.
 */
import type {
  LocalGenerateRequest,
  LocalGenerateResult,
  LocalModelFile,
  LocalModelInfo,
  LocalModelService,
  LocalModelStatus,
} from './localModel';
import { samplingError } from './localModel';

export interface FakeLocalModelOptions {
  /** Produces the answer text for a prompt; default: an empty proposal. */
  answer?: (request: LocalGenerateRequest) => string;
  /** Models that are already "downloaded". */
  models?: LocalModelFile[];
  gpu?: boolean;
  /** Make the next download fail with this code. */
  downloadError?: string;
  /** Free space on the "models volume"; default 200 GB. Downloads follow the shell's `no-space` rule. */
  freeBytes?: number;
  /** Pause between the download's progress steps (ms), so a test can pause it; default none. */
  stepMs?: number;
  /**
   * What the next "Eigene GGUF-Datei" pick returns: the picked file's name and size, an error code
   * (`not-gguf`, …) or nothing (dialog closed); default a 2 GB `Mein-Modell.gguf`.
   */
  pick?: { name: string; bytes: number } | { error: string } | null;
}

/** Head room the shell keeps free on the volume (`local_llm.rs`, `SPACE_RESERVE`). */
const SPACE_RESERVE = 200 * 1024 ** 2;

export interface FakeLocalModel extends LocalModelService {
  /** Every request seen, in order (tests assert on prompt and grammar). */
  readonly requests: LocalGenerateRequest[];
  readonly downloads: string[];
}

export function createFakeLocalModel(options: FakeLocalModelOptions = {}): FakeLocalModel {
  const models = [...(options.models ?? [])];
  /** Unfinished downloads: file → bytes already "on disk". */
  const partials = new Map<string, number>();
  const freeBytes = options.freeBytes ?? 200 * 1024 ** 3;
  let loaded: { file: string; info: LocalModelInfo } | undefined;
  const requests: LocalGenerateRequest[] = [];
  const downloads: string[] = [];
  const answer = options.answer ?? (() => JSON.stringify({ ops: [], confidence: 0, question: '' }));
  return {
    supported: true,
    requests,
    downloads,
    async status(): Promise<LocalModelStatus> {
      return {
        models: [...models],
        loaded,
        devices: [
          {
            name: 'CPU',
            description: 'Beispiel-Prozessor',
            backend: 'CPU',
            memoryTotal: 0,
            memoryFree: 0,
            gpu: false,
          },
          ...(options.gpu
            ? [
                {
                  name: 'Vulkan0',
                  description: 'Beispiel-Grafik 4000',
                  backend: 'Vulkan',
                  memoryTotal: 8 * 1024 ** 3,
                  memoryFree: 7 * 1024 ** 3,
                  gpu: true,
                },
              ]
            : []),
        ],
        folder: '/beispiel/daten/models',
        freeBytes,
        partials: [...partials].map(([file, bytes]) => ({ file, bytes })),
      };
    },
    async download(spec, onProgress, signal) {
      if (options.downloadError) throw new Error(options.downloadError);
      const part = partials.get(spec.file) ?? 0;
      const have = part > spec.bytes ? 0 : part;
      if (freeBytes < spec.bytes - have + SPACE_RESERVE) throw new Error('no-space');
      downloads.push(spec.file);
      let done = have;
      for (const step of [0, 0.5, 1]) {
        if (options.stepMs) await new Promise((r) => setTimeout(r, options.stepMs));
        if (signal?.aborted) {
          partials.set(spec.file, done); // the part stays, like the shell's `.part`
          throw new Error('cancelled');
        }
        done = have + Math.round((spec.bytes - have) * step);
        onProgress(done, spec.bytes);
      }
      partials.delete(spec.file);
      models.push({ file: spec.file, bytes: spec.bytes });
    },
    async remove(file) {
      partials.delete(file);
      const i = models.findIndex((m) => m.file === file);
      if (i >= 0) models.splice(i, 1);
      if (loaded?.file === file) loaded = undefined;
    },
    async importFile(onProgress, signal) {
      const pick =
        options.pick === undefined
          ? { name: 'Mein-Modell.gguf', bytes: 2 * 1024 ** 3 }
          : options.pick;
      if (pick === null) return undefined;
      if ('error' in pick) throw new Error(pick.error);
      if (freeBytes < pick.bytes + SPACE_RESERVE) throw new Error('no-space');
      onProgress(0, pick.bytes);
      if (signal?.aborted) throw new Error('cancelled');
      onProgress(pick.bytes, pick.bytes);
      const stem =
        pick.name
          .replace(/\.gguf$/i, '')
          .replace(/[^\w.]+/g, '-')
          .slice(0, 40) || 'model';
      let file = `own-${stem}.gguf`;
      for (let n = 2; models.some((m) => m.file === file); n++) file = `own-${stem}-${n}.gguf`;
      models.push({ file, bytes: pick.bytes });
      return { file, bytes: pick.bytes, sha256: 'e'.repeat(64), name: pick.name };
    },
    async load(file, opts) {
      if (!models.some((m) => m.file === file)) throw new Error('not-downloaded');
      const info: LocalModelInfo = {
        parameters: 4_000_000_000,
        fileBytes: models.find((m) => m.file === file)!.bytes,
        trainContext: 32768,
        layers: 36,
        recurrent: false,
        backend: opts.gpu && options.gpu ? 'gpu' : 'cpu',
        loadMs: 1200,
      };
      loaded = { file, info };
      return info;
    },
    async unload() {
      loaded = undefined;
    },
    async generate(request, opts): Promise<LocalGenerateResult> {
      if (!loaded) throw new Error('not-loaded');
      const bad = samplingError(request.sampling);
      if (bad) throw new Error(`params: ${bad} out of range`); // like the shell
      requests.push(request);
      if (opts?.signal?.aborted) throw new Error('cancelled');
      const text = answer(request);
      opts?.onToken?.(text);
      return {
        text,
        promptTokens: 900,
        cachedTokens: requests.length > 1 ? 850 : 0,
        generatedTokens: Math.ceil(text.length / 4),
        promptMs: 400,
        generateMs: 900,
        stop: 'done',
      };
    },
  };
}
