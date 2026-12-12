// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HOST_STYLE } from '../src/content/guard';
import { armedAt, showKey, showNotice } from '../src/content/ui';

afterEach(() => vi.restoreAllMocks());
const hostOf = () => [...document.body.children].find((el) => el.shadowRoot) as HTMLElement;

describe('overlay host', () => {
  it('carries the locked style, and a style the page sets is put back at once', async () => {
    document.body.innerHTML = '<input id="pw" type="password">';
    showKey(document.getElementById('pw')!, 'Ausfüllen', () => undefined);
    const host = hostOf();
    expect(host.getAttribute('style')).toBe(HOST_STYLE);
    host.style.setProperty('opacity', '0.05', 'important');
    host.setAttribute('class', 'page-was-here');
    await Promise.resolve(); // mutation observers run
    expect(host.getAttribute('style')).toBe(HOST_STYLE);
  });
  it('a host the page detached comes back with the click delay of the open panel restarted', () => {
    document.body.innerHTML = '<input id="pw" type="password">';
    const field = document.getElementById('pw')!;
    const now = vi.spyOn(performance, 'now').mockReturnValue(1_000);
    showNotice('Ausgefüllt.', 'ok', field);
    expect(armedAt().panel).toBe(1_000);
    hostOf().remove(); // no beforetoggle, no attribute change
    now.mockReturnValue(9_000);
    showKey(field, 'Ausfüllen', () => undefined); // e.g. after a scripted field.focus()
    expect(hostOf()).toBeDefined();
    expect(armedAt()).toEqual({ panel: 9_000, key: 9_000 });
  });
});
