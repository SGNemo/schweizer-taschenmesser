// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

/**
 * The inline start script of index.html reloads once when the start module fails to load (a reload
 * that cancelled the previous page's preloads can hand that cancellation to the next start).
 */
const html = readFileSync(resolve(__dirname, '../index.html'), 'utf8');
// The first attribute-less script tag is the inline start script (plain string search: this reads our own file).
const open = '<script>';
const start = html.indexOf(open) + open.length;
const inline = html.slice(start, html.indexOf('</script>', start));

function run() {
  const listeners: ((e: { target: unknown }) => void)[] = [];
  const reload = vi.fn();
  const store = new Map<string, string>();
  const session = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  new Function('addEventListener', 'location', 'sessionStorage', inline)(
    (type: string, fn: (e: { target: unknown }) => void, capture: boolean) => {
      if (type === 'error' && capture) listeners.push(fn);
    },
    { reload },
    session,
  );
  const fire = (target: unknown) => listeners.forEach((fn) => fn({ target }));
  return { reload, fire, session };
}

const moduleScript = { tagName: 'SCRIPT', type: 'module' };

describe('index.html start retry', () => {
  it('reloads once when the start module fails, not again until a start went through', () => {
    const { reload, fire, session } = run();
    fire(moduleScript);
    expect(reload).toHaveBeenCalledTimes(1);
    fire(moduleScript); // the reloaded start failed as well: no loop
    expect(reload).toHaveBeenCalledTimes(1);
    session.removeItem('tm-boot-retry'); // what main.tsx does once its module runs
    fire(moduleScript);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('ignores other failing resources: a preload link, an image, a classic script', () => {
    const { reload, fire } = run();
    fire({ tagName: 'LINK', type: '' });
    fire({ tagName: 'IMG', type: '' });
    fire({ tagName: 'SCRIPT', type: '' });
    fire(null);
    expect(reload).not.toHaveBeenCalled();
  });
});
