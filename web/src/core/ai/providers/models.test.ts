import { describe, expect, it } from 'vitest';
import { modelFits, modelsFor } from './models';
import { getPreset } from './presets';

describe('modelFits', () => {
  it.each(['claude-sonnet-5-5', 'gemini-2.0-flash', 'gpt-4o-mini'])(
    'Ollama rejects the closed-vendor model %s',
    (model) => {
      expect(modelFits({ preset: 'ollama' }, model)).toBe(false);
    },
  );

  it.each(['qwen2.5:7b', 'mistral', 'gpt-oss:20b', 'llama3.1'])('Ollama accepts %s', (model) => {
    expect(modelFits({ preset: 'ollama' }, model)).toBe(true);
  });

  it('Anthropic accepts claude-* only', () => {
    expect(modelFits({ preset: 'anthropic' }, 'claude-sonnet-5-5')).toBe(true);
    expect(modelFits({ preset: 'anthropic' }, 'gpt-4o-mini')).toBe(false);
    expect(modelFits({ preset: 'anthropic' }, 'qwen2.5:7b')).toBe(false);
  });

  it('OpenRouter accepts a vendor-prefixed Claude name', () => {
    expect(modelFits({ preset: 'openrouter' }, 'anthropic/claude-sonnet-5-5')).toBe(true);
  });

  it.each(['openai', 'mistral', 'gemini'] as const)(
    '%s pointed at another address accepts any name',
    (preset) => {
      const target = { preset, baseUrl: 'http://localhost:4000/v1' };
      expect(modelFits(target, 'llama3')).toBe(true);
      expect(modelFits(target, 'my-deploy')).toBe(true);
    },
  );

  it.each(['openai', 'mistral', 'gemini'] as const)(
    '%s at its own address keeps the vendor rules',
    (preset) => {
      const own = getPreset(preset).baseUrl;
      for (const baseUrl of [own, `${own}/`, '', undefined]) {
        expect(modelFits({ preset, baseUrl }, 'llama3')).toBe(false);
      }
    },
  );

  it('Ollama at another host still rejects a Claude model', () => {
    const target = { preset: 'ollama' as const, baseUrl: 'http://192.168.1.5:11434' };
    expect(modelFits(target, 'claude-sonnet-5-5')).toBe(false);
  });

  it('a custom address accepts any non-empty name', () => {
    expect(modelFits({ preset: 'custom' }, 'claude-sonnet-5-5')).toBe(true);
    expect(modelFits({ preset: 'custom' }, 'whatever')).toBe(true);
    expect(modelFits({ preset: 'custom' }, '  ')).toBe(false);
    expect(modelFits({ preset: 'custom' }, undefined)).toBe(false);
  });
});

describe('modelsFor', () => {
  it('drops names the provider cannot serve', () => {
    const models = modelsFor({ preset: 'ollama' }, 'claude-sonnet-5-5', 'llama3.1');
    expect(models).toContain('llama3.1');
    expect(models.some((m) => m.startsWith('claude-'))).toBe(false);
  });

  it('leaves the Ollama preset default out', () => {
    expect(modelsFor({ preset: 'ollama' }, 'llama3')).not.toContain(getPreset('ollama').model);
  });

  it('lists the three Claude models for Anthropic', () => {
    expect(modelsFor({ preset: 'anthropic' })).toEqual(
      expect.arrayContaining(['claude-sonnet-5-5', 'claude-opus-5-5', 'claude-haiku-5-5']),
    );
  });
});
