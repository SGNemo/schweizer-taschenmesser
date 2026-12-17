import { expect, type Page } from '@playwright/test';
import { settled, test } from './helpers';
import { startSeeded } from './guards';

/**
 * "Layout before content" on the overview (`home/Home.module.css` steps, `home/masonry.ts`, measured at length in
 * docs/perf/FEEL-2026-12.md): after a window size change every card stands at its final place and size in ONE frame,
 * and nothing moves afterwards. Counts, not times: a probe reads the rect of the grid and of every card after each
 * frame (a task posted from `requestAnimationFrame`, so it sees what that frame painted, ResizeObserver work
 * included) and counts the frames whose rects differ from the frame before ("layout steps").
 * - inside a row (1440 -> 1500 px): no layout step and no packer write (the frame keeps its width);
 * - across rows (1100x800 <-> 2560x1369, motion on): exactly one layout step, nothing moves for 1.5 s after it;
 * - the same under `prefers-reduced-motion: reduce`: one layout step, and no `transitionrun` at all (the rule is
 *   `transition: none`, not 0.01 ms: that turned every changed property of the root font step into a transition).
 * There is no hook that counts packs, so a pack is seen through its effect: the packer's inline style writes
 * (`grid-column-*`, `grid-row-*`, `min-height`, as e2e/resize-pack-counts.spec.ts) and the rect changes.
 */
test.setTimeout(180_000);
test.use({
  viewport: { width: 1440, height: 900 },
  seeded: { scale: 'medium', desktop: true, preview: true },
});

const GRID = '[data-testid="home-grid"]';
/** How long nothing may move after a jump. */
const AFTER_MS = 1500;

interface Probe {
  changes: { t: number; w: number; n: number; of: number }[];
  frames: number;
  writes: number;
  transitions: number;
  last: string;
  cards: number;
}

/** Runs in the page: samples after every frame, counts packer writes and `transitionrun` events. */
function install() {
  const grid = document.querySelector<HTMLElement>('[data-testid="home-grid"]')!;
  const p: Probe = { changes: [], frames: 0, writes: 0, transitions: 0, last: '', cards: 0 };
  (window as unknown as { __lf: Probe }).__lf = p;
  // Cards relative to the grid (a sub-pixel shift of the whole frame is not a card moving); the grid itself by its
  // top and size.
  const sig = () => {
    const g = grid.getBoundingClientRect();
    const cards = Array.from(grid.children) as HTMLElement[];
    p.cards = cards.length;
    const num = (...ns: number[]) => ns.map((n) => Math.round(n * 100) / 100).join(',');
    return [num(g.top + scrollY, g.width, g.height)]
      .concat(
        cards.map((el) => {
          const r = el.getBoundingClientRect();
          return num(r.left - g.left, r.top - g.top, r.width, r.height);
        }),
      )
      .join('|');
  };
  p.last = sig();
  // After-frame read: a task posted from rAF runs after that frame's style, layout, ResizeObserver and paint. When
  // the window changed between the frame and the task, the frame was drawn at the old width and a read would force
  // a layout at the new width that no frame paints (the packer runs only in the next frame): such a sample is
  // dropped before any read (the width at rAF time is the width that frame renders).
  const ch = new MessageChannel();
  const queue: number[] = [];
  ch.port1.onmessage = () => {
    const rafWidth = queue.shift()!;
    if (innerWidth !== rafWidth) return;
    const s = sig();
    if (s !== p.last) {
      const was = p.last.split('|');
      const now = s.split('|');
      p.changes.push({
        t: Math.round(performance.now()),
        w: innerWidth,
        n: now.filter((x, i) => x !== was[i]).length,
        of: now.length,
      });
      p.last = s;
    }
    p.frames++;
  };
  const tick = () =>
    requestAnimationFrame(() => {
      queue.push(innerWidth);
      ch.port2.postMessage(0);
      tick();
    });
  tick();
  document.addEventListener('transitionrun', () => p.transitions++, true);
  const props = new Set([
    'grid-column-start',
    'grid-column-end',
    'grid-row-start',
    'grid-row-end',
    'min-height',
  ]);
  const proto = CSSStyleDeclaration.prototype;
  for (const name of ['setProperty', 'removeProperty'] as const) {
    const original = proto[name] as (this: CSSStyleDeclaration, prop: string) => string;
    proto[name] = function (this: CSSStyleDeclaration, prop: string, ...rest: unknown[]) {
      if (props.has(prop)) p.writes++;
      return (original as (...a: unknown[]) => string).call(this, prop, ...rest);
    } as never;
  }
}

const read = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as { __lf: Probe }).__lf;
    return {
      steps: p.changes.length,
      changes: JSON.stringify(p.changes),
      frames: p.frames,
      writes: p.writes,
      transitions: p.transitions,
      cards: p.cards,
      sig: p.last,
    };
  });

const reset = (page: Page) =>
  page.evaluate(() => {
    const p = (window as unknown as { __lf: Probe }).__lf;
    p.changes = [];
    p.frames = 0;
    p.writes = 0;
    p.transitions = 0;
  });

/** Overview in "Ausführlich" at `size`, settled (no rect change for 700 ms), probe installed. */
async function open(page: Page, size: { width: number; height: number }, reduced: boolean) {
  await page.emulateMedia({ reducedMotion: reduced ? 'reduce' : 'no-preference' });
  await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
  await startSeeded(page);
  await page.setViewportSize(size);
  await page.goto('/');
  await expect(page.locator(GRID)).toBeVisible();
  await expect(page.locator('[data-settling]')).toHaveCount(0);
  // The build-up is over (`home/masonry.ts` `useGridBuildUp`): no card of the next step is still a placeholder (between
  // the first step's release and the mount of the rest nothing waits yet), none waits and none keeps its reserve while
  // loading. Waiting cards hold their reserved height, so the rects stand still meanwhile, and a jump that lands there
  // counts their release as layout steps. A card that mounts is marked `data-wait` in the same commit (layout effect).
  await expect(
    page.locator(`${GRID} > :is([data-placeholder], [data-wait], [data-loading])`),
  ).toHaveCount(0);
  await page.evaluate(install);
  // No pack step for 700 ms: eight equal reads 100 ms apart.
  await settled(async () => (await read(page)).steps, { times: 8, interval: 100 });
  expect((await read(page)).cards, 'cards in the grid').toBeGreaterThan(8);
}

/** One window size change, then `AFTER_MS` of watching. */
async function jump(page: Page, to: { width: number; height: number }) {
  await reset(page);
  const before = (await read(page)).sig;
  await page.setViewportSize(to);
  // eslint-disable-next-line no-restricted-syntax -- measuring window: what happens within AFTER_MS of the jump
  await page.waitForTimeout(AFTER_MS);
  const after = await read(page);
  return { ...after, moved: after.sig !== before };
}

test('a jump inside a row runs no pack and moves no card', async ({ page }) => {
  await open(page, { width: 1440, height: 900 }, false);
  for (const to of [
    { width: 1500, height: 900 },
    { width: 1440, height: 900 },
  ]) {
    const r = await jump(page, to);
    expect(r.writes, `packer writes, ${to.width} px`).toBe(0);
    expect(r.steps, `layout steps, ${to.width} px ${r.changes}`).toBe(0);
    expect(r.moved, `card rects, ${to.width} px`).toBe(false);
  }
});

for (const reduced of [false, true]) {
  test(`a jump across rows is one layout step (${reduced ? 'reduced motion' : 'motion on'})`, async ({
    page,
  }) => {
    await open(page, { width: 1100, height: 800 }, reduced);
    for (const to of [
      { width: 2560, height: 1369 },
      { width: 1100, height: 800 },
    ]) {
      const r = await jump(page, to);
      expect(r.moved, `cards moved, ${to.width} px`).toBe(true);
      // one frame brings every rect to its final value; nothing moves again during the next 1.5 s
      expect(r.steps, `layout steps, ${to.width} px ${r.changes}`).toBe(1);
      expect(r.frames, `sampled frames, ${to.width} px`).toBeGreaterThan(20);
      if (reduced) expect(r.transitions, `transitionrun, ${to.width} px`).toBe(0);
    }
  });
}
