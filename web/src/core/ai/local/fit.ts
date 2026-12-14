/**
 * Does a catalogue model suit this device, which one to suggest, and how fast it will roughly be.
 * Pure rules on what the device reports (RAM, GPU memory, free space, phone or not); the facts are
 * read by `device.ts`. GB = 1024³ bytes, as everywhere the app shows sizes.
 */
import { isVerifiable, type CatalogueModel } from './catalogue';

export interface DeviceFacts {
  /** Total RAM; missing when the platform cannot tell. */
  ramBytes?: number;
  /** Memory of the biggest GPU the model build can use; missing without one. */
  vramBytes?: number;
  /** Free space on the volume of the models folder. */
  freeBytes?: number;
  phone: boolean;
}

export type Fit = 'good' | 'tight' | 'tooBig' | 'unknown';

export type SpeedClass = 'fast' | 'medium' | 'slow';

const GB = 1024 ** 3;

/** The whole file fits into the GPU's memory (with a fifth on top for the context). */
const fitsGpu = (model: CatalogueModel, device: DeviceFacts): boolean =>
  device.vramBytes !== undefined && model.bytes * 1.2 <= device.vramBytes;

/**
 * `good` = runs comfortably (half the RAM, or on the GPU with three quarters), `tight` = runs but
 * leaves little for the rest, `tooBig` = will not run well, `unknown` = RAM not known. Phones only
 * take the light models.
 */
export function deviceFit(model: CatalogueModel, device: DeviceFacts): Fit {
  if (device.ramBytes === undefined) return 'unknown';
  if (device.phone && model.profile !== 'light') return 'tooBig';
  const need = model.ramGb;
  const ram = device.ramBytes / GB;
  if (need <= ram * 0.5 || (fitsGpu(model, device) && need <= ram * 0.75)) return 'good';
  if (need <= ram * 0.75) return 'tight';
  return 'tooBig';
}

const GERMAN_RANK = { good: 0, ok: 1, basic: 2 } as const;

/**
 * The model to suggest: among the downloadable ones (pinned checksum) that fit well, one not estimated
 * slow, then the best German, then one meant for AI entry, then catalogue order. `undefined` when none
 * fits well or RAM is unknown.
 */
export function recommendedModel(
  models: readonly CatalogueModel[],
  device: DeviceFacts,
): CatalogueModel | undefined {
  const candidates = models
    .map((model, index) => ({ model, index }))
    .filter(({ model }) => isVerifiable(model) && deviceFit(model, device) === 'good');
  const slow = (model: CatalogueModel) => Number(estimatedSpeed(model, device) === 'slow');
  candidates.sort(
    (a, b) =>
      slow(a.model) - slow(b.model) ||
      GERMAN_RANK[a.model.german] - GERMAN_RANK[b.model.german] ||
      Number(b.model.purpose.includes('entry')) - Number(a.model.purpose.includes('entry')) ||
      a.index - b.index,
  );
  return candidates[0]?.model;
}

/**
 * A rough speed class before anything was measured: on the GPU or a small file is fast, a big file on
 * the CPU is slow, and so is a file from 1 GB on the CPU whose system prefix cannot be reused between
 * requests (`promptCache: false`: every request reads the whole prompt again). `undefined` when the
 * fit is unknown.
 */
export function estimatedSpeed(model: CatalogueModel, device: DeviceFacts): SpeedClass | undefined {
  if (deviceFit(model, device) === 'unknown') return undefined;
  const gpu = fitsGpu(model, device);
  if (!gpu && model.promptCache === false && model.bytes >= GB) return 'slow';
  if (gpu || model.bytes < 1.5 * GB) return 'fast';
  if (model.bytes > 2.6 * GB) return 'slow';
  return 'medium';
}
