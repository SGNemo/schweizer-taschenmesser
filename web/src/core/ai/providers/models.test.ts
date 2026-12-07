import { describe, expect, it } from 'vitest';
import { modelFitsPreset, modelsForPreset } from './models';

describe('modelFitsPreset', () => {
  it.each(['claude-sonnet-5-5', 'gemini-2.0-flash', 'gpt-4o-mini'])(
    'Ollama rejects the closed-vendor model %s',
    (model) => {
      expect(modelFitsPreset('ollama', model)).toBe(false);
    },
  );

  it.each(['qwen2.5:7b', 'mistral', 'gpt-oss:20b', 'llama3.1'])('Ollama accepts %s', (model) => {
    expect(modelFitsPreset('ollama', model)).toBe(true);
  });

  it('Anthropic accepts claude-* only', () => {
    expect(modelFitsPreset('anthropic', 'claude-sonnet-5-5')).toBe(true);
    expect(modelFitsPreset('anthropic', 'gpt-4o-mini')).toBe(false);
    expect(modelFitsPreset('anthropic', 'qwen2.5:7b')).toBe(false);
  });

  it('OpenRouter accepts a vendor-prefixed Claude name', () => {
    expect(modelFitsPreset('openrouter', 'anthropic/claude-sonnet-5-5')).toBe(true);
  });

  it('a custom address accepts any non-empty name', () => {
    expect(modelFitsPreset('custom', 'claude-sonnet-5-5')).toBe(true);
    expect(modelFitsPreset('custom', 'whatever')).toBe(true);
    expect(modelFitsPreset('custom', '  ')).toBe(false);
    expect(modelFitsPreset('custom', undefined)).toBe(false);
  });
});

describe('modelsForPreset', () => {
  it('drops names the provider cannot serve', () => {
    const models = modelsForPreset('ollama', 'claude-sonnet-5-5', 'llama3.1');
    expect(models).toContain('llama3.1');
    expect(models.some((m) => m.startsWith('claude-'))).toBe(false);
  });

  it('lists the three Claude models for Anthropic', () => {
    expect(modelsForPreset('anthropic')).toEqual(
      expect.arrayContaining(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']),
    );
  });
});
