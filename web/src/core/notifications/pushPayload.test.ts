import { describe, expect, it } from 'vitest';
import { asPayload, fallbackPayload } from './pushPayload';

describe('fallback push body', () => {
  it('follows the device language among the active ones (German, English)', () => {
    expect(fallbackPayload(['de-AT']).body).toBe('Erinnerung');
    expect(fallbackPayload(['en-US']).body).toBe('Reminder');
    expect(fallbackPayload([]).body).toBe('Reminder');
  });

  it('shows English for a frozen language (es, fr, pt), like the app', () => {
    expect(fallbackPayload(['es-ES']).body).toBe('Reminder');
    expect(fallbackPayload(['fr-FR', 'de']).body).toBe('Erinnerung');
    expect(fallbackPayload(['pt-BR']).body).toBe('Reminder');
  });
});

describe('push payload link', () => {
  it('keeps a path inside the app', () => {
    expect(asPayload({ title: 'x', url: '/todos?open=1' })?.url).toBe('/todos?open=1');
    expect(asPayload({ title: 'x', url: '/' })?.url).toBe('/');
  });
  it('drops anything that could leave the app: other origins, schemes, protocol-relative forms', () => {
    for (const url of [
      '//evil.example/login',
      '/\\evil.example/login',
      '/\t/evil.example',
      '/\n/evil.example',
      '/..//evil.example',
      '/.//evil.example',
      'https://evil.example/',
      'javascript:alert(1)',
      'todos',
    ])
      expect(asPayload({ title: 'x', url })?.url, url).toBeUndefined();
  });
});

describe('push while the app is open', () => {
  it('shows no extra popup while a window is visible; quietly where a push must show one', async () => {
    const { pushPresentation } = await import('./pushPayload');
    const w = (visibilityState: 'visible' | 'hidden', path = '/') => ({
      visibilityState,
      url: `https://app.example${path}`,
    });
    const visible = [w('hidden'), w('visible', '/todos')];
    expect(pushPresentation([], true)).toBe('show');
    expect(pushPresentation([w('hidden')], false)).toBe('show');
    expect(pushPresentation(visible, true)).toBe('skip');
    expect(pushPresentation(visible, false)).toBe('quiet');
  });

  it('does not count a detached tool window: it runs no scheduler', async () => {
    const { pushPresentation } = await import('./pushPayload');
    const { toolWindowPath } = await import('@/core/tools/window');
    const tool = {
      visibilityState: 'visible' as const,
      url: `https://a.example${toolWindowPath('timer')}`,
    };
    expect(pushPresentation([tool], true)).toBe('show');
  });
});

describe('push tag', () => {
  it('follows the same rule as the local scheduler', async () => {
    const { notificationTag } = await import('./keys');
    expect(notificationTag('event:1:r3')).toBe('event:1');
    expect(notificationTag('event:1')).toBe('event:1');
    // a staged lead keeps its own popup
    expect(notificationTag('event:1:s60')).toBe('event:1:s60');
  });
});
