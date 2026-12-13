// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { HOST_STYLE, clickAllowed, type ClickLike, type GuardContext } from '../src/content/guard';

let host: HTMLDivElement;
let ctx: GuardContext;
const pointer: ClickLike = { isTrusted: true, detail: 1, clientX: 10, clientY: 10, target: null };
let keyboard: ClickLike;

beforeEach(() => {
  document.body.innerHTML = '';
  host = document.createElement('div');
  host.setAttribute('style', HOST_STYLE);
  document.body.append(host);
  ctx = { host, hostStyle: host.getAttribute('style')!, shownAt: 1_000, now: 2_000, delayMs: 500 };
  document.elementFromPoint = () => host;
  const button = document.createElement('button');
  host.attachShadow({ mode: 'open' }).append(button);
  keyboard = { isTrusted: true, detail: 0, clientX: 0, clientY: 0, target: button };
  // jsdom has neither; Chrome 116+ has both.
  host.showPopover = () => undefined;
  host.matches = ((sel: string) => sel === ':popover-open') as unknown as typeof host.matches;
  host.checkVisibility = () => true;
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
    expect(clickAllowed(keyboard, ctx)).toBe(false); // the button's centre is covered too
  });
  it('a keyboard activation hit-tests the centre of the activated button', () => {
    const seen: number[][] = [];
    (keyboard.target as HTMLElement).getBoundingClientRect = () =>
      ({ left: 100, top: 40, width: 60, height: 20 }) as DOMRect;
    document.elementFromPoint = (x, y) => (seen.push([x, y]), host);
    expect(clickAllowed(keyboard, ctx)).toBe(true);
    expect(seen).toEqual([[130, 50]]);
    expect(clickAllowed({ ...keyboard, target: null }, ctx)).toBe(false);
  });
  it('refuses when the host is no longer in the top layer', () => {
    host.matches = (() => false) as unknown as typeof host.matches;
    expect(clickAllowed(pointer, ctx)).toBe(false);
  });
  it('fails closed when the browser lacks popover or checkVisibility', () => {
    const bare = document.createElement('div');
    bare.setAttribute('style', HOST_STYLE);
    document.body.append(bare);
    document.elementFromPoint = () => bare;
    expect(
      clickAllowed(pointer, { ...ctx, host: bare, hostStyle: bare.getAttribute('style')! }),
    ).toBe(false);
  });
  it('refuses when the browser reports the host as not rendered or transparent', () => {
    host.checkVisibility = () => false;
    expect(clickAllowed(pointer, ctx)).toBe(false);
  });
});
