// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { HOST_STYLE, clickAllowed, type ClickLike, type GuardContext } from '../src/content/guard';

let host: HTMLDivElement;
let ctx: GuardContext;
const pointer: ClickLike = { isTrusted: true, detail: 1, clientX: 10, clientY: 10 };
const keyboard: ClickLike = { isTrusted: true, detail: 0, clientX: 0, clientY: 0 };

beforeEach(() => {
  document.body.innerHTML = '';
  host = document.createElement('div');
  host.setAttribute('style', HOST_STYLE);
  document.body.append(host);
  ctx = { host, hostStyle: host.getAttribute('style')!, shownAt: 1_000, now: 2_000, delayMs: 500 };
  document.elementFromPoint = () => host;
});

describe('overlay click guard', () => {
  it('lets a real click through on an intact, settled overlay', () => {
    expect(clickAllowed(pointer, ctx)).toBe(true);
    expect(clickAllowed(keyboard, ctx)).toBe(true);
  });
  it('refuses synthetic clicks', () => {
    expect(clickAllowed({ ...pointer, isTrusted: false }, ctx)).toBe(false);
  });
  it('refuses clicks right after the overlay appeared or moved', () => {
    expect(clickAllowed(pointer, { ...ctx, now: ctx.shownAt + 499 })).toBe(false);
    expect(clickAllowed(pointer, { ...ctx, now: ctx.shownAt + 500 })).toBe(true);
  });
  it('refuses when the page detached the host', () => {
    host.remove();
    expect(clickAllowed(pointer, ctx)).toBe(false);
  });
  it.each([
    ['faded out', 'opacity: 0.01'],
    ['made invisible', 'visibility: hidden'],
    ['moved', 'transform: translate(200px, 0)'],
  ])('refuses when the page touched the host style (%s)', (_, extra) => {
    host.style.cssText += `; ${extra}`;
    expect(clickAllowed(pointer, ctx)).toBe(false);
    host.setAttribute('style', `${HOST_STYLE}; ${extra}`);
    expect(clickAllowed(pointer, ctx)).toBe(false);
  });
  it('refuses a pointer click whose point is covered by a page element', () => {
    const cover = document.createElement('div');
    document.body.append(cover);
    document.elementFromPoint = () => cover;
    expect(clickAllowed(pointer, ctx)).toBe(false);
    expect(clickAllowed(keyboard, ctx)).toBe(true); // focus is inside the overlay, no point
  });
  it('refuses when the host is no longer in the top layer', () => {
    let open = false;
    host.showPopover = () => undefined;
    host.matches = ((s: string) => (s === ':popover-open' ? open : false)) as typeof host.matches;
    expect(clickAllowed(pointer, ctx)).toBe(false);
    open = true;
    expect(clickAllowed(pointer, ctx)).toBe(true);
  });
  it('refuses when the browser reports the host as not rendered or transparent', () => {
    host.checkVisibility = () => false;
    expect(clickAllowed(pointer, ctx)).toBe(false);
  });
});
