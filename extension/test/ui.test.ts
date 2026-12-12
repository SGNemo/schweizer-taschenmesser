// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { HOST_STYLE } from '../src/content/guard';
import { showKey } from '../src/content/ui';

describe('overlay host', () => {
  it('carries the locked style, and a style the page sets is put back at once', async () => {
    document.body.innerHTML = '<input id="pw" type="password">';
    showKey(document.getElementById('pw')!, 'Ausfüllen', () => undefined);
    const host = [...document.body.children].find((el) => el.shadowRoot) as HTMLElement;
    expect(host.getAttribute('style')).toBe(HOST_STYLE);
    host.style.setProperty('opacity', '0.05', 'important');
    host.setAttribute('class', 'page-was-here');
    await Promise.resolve(); // mutation observers run
    expect(host.getAttribute('style')).toBe(HOST_STYLE);
  });
});
