import { describe, expect, it } from 'vitest';
import { findModel, LOCAL_MODELS, type CatalogueModel } from './catalogue';
import { deviceFit, estimatedSpeed, recommendedModel, type DeviceFacts } from './fit';

const GB = 1024 ** 3;

const base = LOCAL_MODELS.find((m) => m.profile === 'standard')!;
const model = (patch: Partial<CatalogueModel>): CatalogueModel => ({
  ...base,
  id: 'test',
  promptCache: undefined,
  ...patch,
});
const desktop = (ramGb: number | undefined, extra: Partial<DeviceFacts> = {}): DeviceFacts => ({
  ramBytes: ramGb === undefined ? undefined : ramGb * GB,
  phone: false,
  ...extra,
});

describe('deviceFit', () => {
  it('is unknown without RAM', () => {
    expect(deviceFit(model({}), desktop(undefined))).toBe('unknown');
  });

  it('keeps standard models off a phone, light ones follow the RAM rules', () => {
    const phone = { ...desktop(12), phone: true };
    expect(deviceFit(model({ profile: 'standard', ramGb: 1 }), phone)).toBe('tooBig');
    expect(deviceFit(model({ profile: 'light', ramGb: 2 }), phone)).toBe('good');
  });

  it('is good up to half of the RAM, tight up to three quarters, else too big', () => {
    const device = desktop(16);
    expect(deviceFit(model({ ramGb: 8 }), device)).toBe('good');
    expect(deviceFit(model({ ramGb: 8.1 }), device)).toBe('tight');
    expect(deviceFit(model({ ramGb: 12 }), device)).toBe('tight');
    expect(deviceFit(model({ ramGb: 12.1 }), device)).toBe('tooBig');
  });

  it('counts a file that fits the GPU (with a fifth on top) as good up to three quarters of the RAM', () => {
    const big = model({ ramGb: 10, bytes: 5 * GB });
    expect(deviceFit(big, desktop(16))).toBe('tight');
    expect(deviceFit(big, desktop(16, { vramBytes: 6 * GB }))).toBe('good'); // 5 * 1.2 = 6 fits exactly
    expect(deviceFit(big, desktop(16, { vramBytes: 5.9 * GB }))).toBe('tight');
    // The GPU does not lift a model past three quarters of the RAM.
    expect(
      deviceFit(model({ ramGb: 13, bytes: 5 * GB }), desktop(16, { vramBytes: 24 * GB })),
    ).toBe('tooBig');
  });
});

describe('estimatedSpeed', () => {
  it('is unknown while the fit is unknown', () => {
    expect(estimatedSpeed(model({}), desktop(undefined))).toBeUndefined();
  });

  it('is fast on the GPU or for a file under 1.5 GiB', () => {
    expect(estimatedSpeed(model({ bytes: 4 * GB }), desktop(32, { vramBytes: 8 * GB }))).toBe(
      'fast',
    );
    expect(estimatedSpeed(model({ bytes: 1.4 * GB }), desktop(16))).toBe('fast');
  });

  it('is slow from 1 GiB without GPU when the prompt cannot be reused', () => {
    expect(estimatedSpeed(model({ bytes: 1.2 * GB, promptCache: false }), desktop(16))).toBe(
      'slow',
    );
    expect(estimatedSpeed(model({ bytes: 0.5 * GB, promptCache: false }), desktop(16))).toBe(
      'fast',
    );
    // With a GPU fit the missing cache does not matter.
    expect(
      estimatedSpeed(
        model({ bytes: 1.2 * GB, promptCache: false }),
        desktop(16, { vramBytes: 8 * GB }),
      ),
    ).toBe('fast');
  });

  it('is slow above 2.6 GiB on the CPU, medium in between', () => {
    expect(estimatedSpeed(model({ bytes: 2.7 * GB }), desktop(16))).toBe('slow');
    expect(estimatedSpeed(model({ bytes: 2.6 * GB }), desktop(16))).toBe('medium');
    expect(estimatedSpeed(model({ bytes: 2 * GB }), desktop(16))).toBe('medium');
  });
});

describe('recommendedModel', () => {
  it('is none when no model fits well or RAM is unknown', () => {
    expect(recommendedModel(LOCAL_MODELS, desktop(1))).toBeUndefined();
    expect(recommendedModel(LOCAL_MODELS, desktop(undefined))).toBeUndefined();
  });

  it('never takes a model without a pinned checksum', () => {
    const unpinned = model({ id: 'unpinned', ramGb: 1, sha256: null });
    expect(recommendedModel([unpinned], desktop(16))).toBeUndefined();
    const pinned = model({
      id: 'pinned',
      ramGb: 1,
      sha256: 'a'.repeat(64),
      revision: 'b'.repeat(40),
    });
    expect(recommendedModel([unpinned, pinned], desktop(16))?.id).toBe('pinned');
  });

  it('prefers a model not estimated slow, then the best German', () => {
    const pinned = { sha256: 'a'.repeat(64), revision: 'b'.repeat(40), ramGb: 2 };
    const slowGood = model({ id: 'slow', german: 'good', bytes: 3 * GB, ...pinned });
    const fastBasic = model({ id: 'basic', german: 'basic', bytes: 1 * GB, ...pinned });
    const fastOk = model({ id: 'ok', german: 'ok', bytes: 1 * GB, ...pinned });
    const fastGood = model({ id: 'good', german: 'good', bytes: 1 * GB, ...pinned });
    const device = desktop(16);
    expect(recommendedModel([slowGood, fastBasic], device)?.id).toBe('basic');
    expect(recommendedModel([fastBasic, fastOk, fastGood], device)?.id).toBe('good');
    expect(recommendedModel([fastBasic, fastOk], device)?.id).toBe('ok');
  });

  it('suggests qwen3-4b on 16 GiB RAM without a GPU with the real catalogue', () => {
    expect(recommendedModel(LOCAL_MODELS, desktop(16))?.id).toBe('qwen3-4b');
    expect(findModel('qwen3-4b')).toBeDefined();
  });
});
