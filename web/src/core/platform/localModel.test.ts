import { describe, expect, it } from 'vitest';
import { createFakeLocalModel } from './fakeLocalModel';
import { samplingError } from './localModel';

describe('samplingError (same ranges as the shell)', () => {
  it('accepts nothing, the defaults and the edges', () => {
    expect(samplingError(undefined)).toBeUndefined();
    expect(samplingError({})).toBeUndefined();
    expect(samplingError({ temperature: 0, topP: 1, repeatPenalty: 1, seed: 0 })).toBeUndefined();
    expect(
      samplingError({ temperature: 0.01, topP: 0.01, repeatPenalty: 2, seed: 0xffff_fffe }),
    ).toBeUndefined();
  });

  it.each([
    [{ temperature: -0.1 }, 'temperature'],
    [{ temperature: 2.1 }, 'temperature'],
    [{ temperature: Number.NaN }, 'temperature'],
    [{ temperature: 0.001 }, 'temperature'],
    [{ topP: 0 }, 'topP'],
    [{ topP: 1.2 }, 'topP'],
    [{ repeatPenalty: 0.9 }, 'repeatPenalty'],
    [{ repeatPenalty: Number.POSITIVE_INFINITY }, 'repeatPenalty'],
    [{ seed: -1 }, 'seed'],
    [{ seed: 1.5 }, 'seed'],
    [{ seed: 0xffff_ffff }, 'seed'],
    [{ seed: 2 ** 32 }, 'seed'],
  ])('rejects %o', (s, field) => {
    expect(samplingError(s)).toBe(field);
  });
});

describe('fake local model and sampling', () => {
  const loadedFake = async () => {
    const fake = createFakeLocalModel({ models: [{ file: 'm.gguf', bytes: 10 }] });
    await fake.load('m.gguf', { gpu: false, context: 4096 });
    return fake;
  };

  it('records the sampling with the request, and none when left out', async () => {
    const fake = await loadedFake();
    await fake.generate({ prompt: 'a', maxTokens: 5 });
    await fake.generate({ prompt: 'b', maxTokens: 5, sampling: { temperature: 0.5, seed: 1 } });
    expect(fake.requests[0]!.sampling).toBeUndefined();
    expect(fake.requests[1]!.sampling).toEqual({ temperature: 0.5, seed: 1 });
  });

  it('refuses values out of range like the shell', async () => {
    const fake = await loadedFake();
    await expect(
      fake.generate({ prompt: 'a', maxTokens: 5, sampling: { topP: 0 } }),
    ).rejects.toThrow('params: topP');
    expect(fake.requests).toHaveLength(0);
  });
});
