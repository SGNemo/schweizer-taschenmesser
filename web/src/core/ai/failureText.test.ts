import { describe, expect, it } from 'vitest';
import { deAi } from '@/strings.ai';
import { failureText } from './failureText';
import type { AiErrorCode } from './providers/types';

const f = deAi.failure;

describe('failureText', () => {
  it('names what happened and where to fix it, per error code', () => {
    expect(failureText('auth')).toEqual(f.auth);
    expect(failureText('billing')).toEqual(f.billing);
    expect(failureText('overloaded')).toEqual(f.overloaded);
    expect(failureText('server')).toEqual(f.server);
    expect(failureText('network')).toEqual(f.network);
    expect(failureText('blocked')).toEqual(f.blocked);
    expect(failureText('timeout')).toEqual(f.timeout);
    expect(failureText('bad-request')).toEqual(f.badRequest);
    expect(failureText('too-large')).toEqual(f.tooLarge);
    expect(failureText('truncated')).toEqual(f.truncated);
    expect(failureText('refusal')).toEqual(f.refusal);
    expect(failureText('invalid-response')).toEqual(f.invalidResponse);
    expect(failureText('not-configured')).toEqual(f.notConfigured);
  });

  it('names the model where it matters, with a neutral wording when it is unknown', () => {
    expect(failureText('model-not-found', { model: 'claude-x' }).title).toBe(
      'Das Modell „claude-x“ gibt es bei diesem Anbieter nicht.',
    );
    expect(failureText('model-not-found').title).toBe(f.modelNotFound.title());
    expect(failureText('permission', { model: 'claude-opus-5-5' }).body).toContain(
      'für claude-opus-5-5 nicht freigeschaltet',
    );
    expect(failureText('permission').body).toContain(`für ${f.someModel} `);
  });

  it('gives the wait of a rate limit in whole seconds, or "gleich" without one', () => {
    expect(failureText('rate-limit', { retryAfterMs: 12_300 }).body).toContain('in 13 Sekunden');
    expect(failureText('rate-limit').body).toContain('gleich noch einmal');
  });

  it('falls back calmly for codes without own text', () => {
    for (const code of ['unavailable', 'exhausted', 'something-new'] as (AiErrorCode | string)[]) {
      expect(failureText(code)).toEqual(f.fallback);
    }
  });
});

describe('failureText: provider and local host', () => {
  it('names the Ollama host when it cannot be reached', () => {
    expect(failureText('unavailable', { ollamaHost: 'localhost:11434' }).title).toBe(
      'Ollama ist auf localhost:11434 nicht erreichbar.',
    );
    expect(failureText('network', { ollamaHost: 'localhost:11434' }).title).toBe(
      'Ollama ist auf localhost:11434 nicht erreichbar.',
    );
  });

  it('names the provider that does not know the model', () => {
    expect(
      failureText('model-not-found', { model: 'x', provider: 'Ollama (auf diesem Rechner)' }).body,
    ).toContain('Ollama (auf diesem Rechner)');
  });
});
