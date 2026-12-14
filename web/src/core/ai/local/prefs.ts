import { useSyncExternalStore } from 'react';
import type { LocalGenerateResult } from '@/core/platform/localModel';
import { TEMPLATES, type TemplateId } from './catalogue';

/**
 * Per-device choices for the built-in local model. They stay in `localStorage`, not in the synced
 * settings: another computer has other hardware and other downloaded models.
 */
export interface LocalPrefs {
  /** File of the model to use (`catalogue.json`), empty = none chosen. */
  file: string;
  /** Run on the GPU when the build and the driver offer one. */
  gpu: boolean;
  /** Stage 1 of the AI entry pipeline: ask the local model before the cloud. */
  first: boolean;
  /** Load the model when it is first needed (it takes seconds and RAM, so not at app start). */
  autoLoad: boolean;
  /** Measured generation speed per model file on this device (tokens per second, last run wins). */
  speed?: Record<string, number>;
  /** Own model files (`own-….gguf`) by file: the name the user gave and the chat template they chose. */
  own?: Record<string, OwnMeta>;
}

/** What this device knows about an own model file beyond the shell's list. */
export interface OwnMeta {
  label: string;
  /** Missing until the user picked one: the file cannot answer before. */
  template?: TemplateId;
  /** As the shell computed it when copying (shown in the details). */
  sha256?: string;
}

export const DEFAULT_LOCAL_PREFS: LocalPrefs = { file: '', gpu: true, first: true, autoLoad: true };

const KEY = 'tm-local-model';

/** Keeps only `file → positive number` entries of a stored speed map. */
function readSpeed(raw: unknown): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw).filter(
    (e): e is [string, number] => typeof e[1] === 'number' && Number.isFinite(e[1]) && e[1] > 0,
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

const isTemplate = (v: unknown): v is TemplateId =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(TEMPLATES, v);

/** Keeps only well-formed `own-….gguf → { label, template?, sha256? }` entries. */
function readOwn(raw: unknown): Record<string, OwnMeta> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const entries = Object.entries(raw).flatMap(([file, v]): [string, OwnMeta][] => {
    if (!file.startsWith('own-') || !v || typeof v !== 'object') return [];
    const { label, template, sha256 } = v as Record<string, unknown>;
    if (typeof label !== 'string') return [];
    return [
      [
        file,
        {
          label: label.slice(0, 80),
          ...(isTemplate(template) ? { template } : {}),
          ...(typeof sha256 === 'string' && /^[0-9a-f]{64}$/.test(sha256) ? { sha256 } : {}),
        },
      ],
    ];
  });
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
}

export function readLocalPrefs(): LocalPrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_LOCAL_PREFS;
    const v = JSON.parse(raw) as Partial<LocalPrefs>;
    const speed = readSpeed(v.speed);
    const own = readOwn(v.own);
    return {
      file: typeof v.file === 'string' ? v.file : DEFAULT_LOCAL_PREFS.file,
      gpu: v.gpu !== false,
      first: v.first !== false,
      autoLoad: v.autoLoad !== false,
      ...(speed ? { speed } : {}),
      ...(own ? { own } : {}),
    };
  } catch {
    return DEFAULT_LOCAL_PREFS;
  }
}

let snapshot = readLocalPrefs();
const listeners = new Set<() => void>();

export function writeLocalPrefs(patch: Partial<LocalPrefs>): LocalPrefs {
  const next = { ...readLocalPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage may be blocked; the value then only lives until reload.
  }
  snapshot = next;
  listeners.forEach((l) => l());
  return next;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const getLocalPrefs = (): LocalPrefs => snapshot;

export const useLocalPrefs = (): LocalPrefs => useSyncExternalStore(subscribe, getLocalPrefs);

/** Fewer generated tokens say little about the speed (the first ones are the slowest). */
const MIN_SPEED_TOKENS = 16;

/**
 * Remembers how fast `file` generated on this device (tokens per second, one decimal) after a
 * successful run with enough tokens; shorter or empty runs are ignored.
 */
export function recordLocalSpeed(
  file: string,
  result: Pick<LocalGenerateResult, 'generatedTokens' | 'generateMs'>,
): void {
  if (!file || result.generatedTokens < MIN_SPEED_TOKENS || !(result.generateMs > 0)) return;
  const perSecond = Math.round((result.generatedTokens / result.generateMs) * 10_000) / 10;
  if (!Number.isFinite(perSecond) || perSecond <= 0) return;
  // From the live prefs, not storage: where storage is blocked a write must not reset the choice.
  const prefs = getLocalPrefs();
  writeLocalPrefs({ ...prefs, speed: { ...prefs.speed, [file]: perSecond } });
}
