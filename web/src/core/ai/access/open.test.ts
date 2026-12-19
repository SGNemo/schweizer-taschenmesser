import { describe, expect, it } from 'vitest';
import { visibleManifests } from '@/core/modules/registry';
import { openPath } from './open';
import { EMPTY_SET, visibleFrom } from './visible';

describe('open', () => {
  const set = visibleFrom(visibleManifests, ['todos']);

  it('a nemo:// address parseAppLink accepts', () => {
    expect(openPath('nemo://library/todos', EMPTY_SET)).toBe('/library#module-todos');
    expect(openPath('nemo://tools', EMPTY_SET)).toBe('/tools');
    expect(openPath('nemo://evil/x', set)).toBeUndefined();
    expect(openPath('nemo://library/a/b', set)).toBeUndefined();
  });

  it('the route or id of a visible module only', () => {
    expect(openPath('todos', set)).toBe('/todos');
    expect(openPath('/todos', set)).toBe('/todos');
    expect(openPath('/todos/focus/:taskId', set)).toBeUndefined();
    expect(openPath('invoices', set)).toBeUndefined();
    expect(openPath('/invoices', set)).toBeUndefined();
    expect(openPath('https://example.com', set)).toBeUndefined();
    expect(openPath('accounts', visibleFrom(visibleManifests, ['accounts']))).toBeUndefined();
  });
});
