/**
 * The built-in local language model (desktop only). The Rust side (`src-tauri/src/local_llm.rs`,
 * `crates/local-llm`) runs llama.cpp in-process and downloads model files after the user confirmed;
 * nothing leaves the device. The frontend passes file names, never paths.
 */

/** A model file on disk; only files whose download was verified are listed. */
export interface LocalModelFile {
  file: string;
  bytes: number;
}

export interface LocalModelInfo {
  parameters: number;
  fileBytes: number;
  trainContext: number;
  layers: number;
  recurrent: boolean;
  /** What the weights actually run on. */
  backend: 'cpu' | 'gpu';
  loadMs: number;
}

export interface LocalModelDevice {
  name: string;
  description: string;
  backend: string;
  memoryTotal: number;
  memoryFree: number;
  gpu: boolean;
}

export interface LocalModelStatus {
  /** Why the model cannot be used here: not the desktop app, built without it, CPU too old. */
  unavailable?: 'platform' | 'build' | 'cpu';
  models: LocalModelFile[];
  loaded?: { file: string; info: LocalModelInfo };
  /** ggml devices of this build; a GPU entry means the GPU backend is built in and a driver exists. */
  devices: LocalModelDevice[];
  /** The models folder (inside the data folder). */
  folder?: string;
  /** Free space on the volume of the models folder; missing when the shell cannot read it. */
  freeBytes?: number;
  /**
   * Unfinished downloads (`<name>.gguf.part` on disk) as the model file with the bytes so far; a
   * second `download` of the same file resumes there.
   */
  partials?: LocalModelFile[];
}

/** What is downloaded: size and SHA-256 come from the catalogue and are checked by the shell. */
export interface LocalModelDownload {
  file: string;
  url: string;
  sha256: string;
  bytes: number;
}

/** A file the user added from their own disk ("Eigene GGUF-Datei hinzufügen"). */
export interface LocalModelImport {
  /** Name in the models folder: `own-<name>.gguf`, never a catalogue file. */
  file: string;
  bytes: number;
  /** SHA-256 the shell computed while copying (lower-case hex); also stored as the sidecar. */
  sha256: string;
  /** The picked file's own name (no folder), for the label. */
  name: string;
}

export interface LocalGenerateRequest {
  /** The fully formatted prompt (chat template applied). */
  prompt: string;
  /** GBNF grammar; the answer can only be text the grammar allows. */
  grammar?: string;
  maxTokens: number;
  /** How the next token is picked (chat profiles). Left out: greedy, as the entry pipeline runs. */
  sampling?: LocalSampling;
}

/**
 * Optional sampling parameters, the same ranges as the shell (`local-llm` crate, `Sampling`). Without
 * a `temperature` (or with 0) the model stays greedy; `topP` and `seed` only take effect when
 * `temperature` > 0.
 */
export interface LocalSampling {
  /** 0 (greedy) or 0.01 to 2. */
  temperature?: number;
  /** Above 0 up to 1 (1 = off). */
  topP?: number;
  /** 1 to 2 (1 = off); also applies when greedy. */
  repeatPenalty?: number;
  /** Whole number 0 to 4294967294 (4294967295 means "random" to llama.cpp); makes a sampled answer repeatable. */
  seed?: number;
}

const inRange = (v: number | undefined, ok: (v: number) => boolean) =>
  v === undefined || (Number.isFinite(v) && ok(v));

/**
 * The first parameter out of range, or `undefined`. The shell refuses the same values with
 * `params: <name> out of range`; a value that is not a number at all fails there earlier, as a
 * Tauri argument error. Check before sending and match only the `params:` prefix.
 */
export function samplingError(s: LocalSampling | undefined): string | undefined {
  if (!s) return undefined;
  if (!inRange(s.temperature, (v) => v === 0 || (v >= 0.01 && v <= 2))) return 'temperature';
  if (!inRange(s.topP, (v) => v > 0 && v <= 1)) return 'topP';
  if (!inRange(s.repeatPenalty, (v) => v >= 1 && v <= 2)) return 'repeatPenalty';
  if (!inRange(s.seed, (v) => Number.isInteger(v) && v >= 0 && v < 0xffff_ffff)) return 'seed';
  return undefined;
}

export type LocalStopReason = 'done' | 'max-tokens' | 'cancelled' | 'context-full';

export interface LocalGenerateResult {
  text: string;
  promptTokens: number;
  /** Prompt tokens that were still in the cache from the previous request. */
  cachedTokens: number;
  generatedTokens: number;
  promptMs: number;
  generateMs: number;
  stop: LocalStopReason;
}

export interface LocalModelService {
  /** True only in the desktop app (the Rust build may still lack the model: see `status().unavailable`). */
  supported: boolean;
  status(): Promise<LocalModelStatus>;
  /**
   * Downloads and verifies (resuming a part already on disk); rejects with `checksum`, `size`,
   * `network`, `cancelled`, `busy`, `io` or `no-space` (the missing bytes plus 200 MiB do not fit;
   * the part stays).
   */
  download(
    spec: LocalModelDownload,
    onProgress: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<void>;
  remove(file: string): Promise<void>;
  /**
   * Lets the user pick a GGUF file in the shell's own dialog and copies it into the models folder,
   * computing its SHA-256 on the way (the webview never sees a path). `undefined` when the dialog was
   * closed; rejects with `not-gguf`, `bad-size`, `no-space`, `busy`, `cancelled`, `size` or `io`.
   * Shares the download slot: `signal` stops the copy, the half-copied file is deleted.
   */
  importFile(
    onProgress: (done: number, total: number) => void,
    signal?: AbortSignal,
  ): Promise<LocalModelImport | undefined>;
  load(file: string, options: { gpu: boolean; context: number }): Promise<LocalModelInfo>;
  unload(): Promise<void>;
  generate(
    request: LocalGenerateRequest,
    options?: { onToken?: (piece: string) => void; signal?: AbortSignal },
  ): Promise<LocalGenerateResult>;
}

const unsupported = (): Promise<never> => Promise.reject(new Error('unsupported'));

/** For the browser, Android and tests that do not care: nothing to offer. */
export const noLocalModel: LocalModelService = {
  supported: false,
  status: () => Promise.resolve({ unavailable: 'platform', models: [], devices: [] }),
  download: unsupported,
  remove: unsupported,
  importFile: unsupported,
  load: unsupported,
  unload: () => Promise.resolve(),
  generate: unsupported,
};
