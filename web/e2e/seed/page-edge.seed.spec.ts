import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { MODULE_IDS, openPage, startSeeded } from './guards';

/**
 * One left edge on every module page (maintainer report 2026-11-29: "Gerätestatus, Feeds und Chat sind nach rechts
 * gerückt; wenn man die Module durchklickt, ist nicht alles gleichförmig"). For every module's entry page at three
 * window widths: the page container's left edge and the head's title start where every other page's do. A page may be
 * narrower (reading) or wider (full, the detail of a split page), never shifted. Unit guard of the CSS rule:
 * `src/core/modules/layouts.test.ts`.
 */
test.use({ seeded: { scale: 'small', desktop: true, preview: true } });
test.setTimeout(240_000);

interface Edge {
  route: string;
  layout: string | null;
  left: number;
  title: number;
}

async function edgeOf(page: Page, route: string): Promise<Edge> {
  await openPage(page, route);
  return page.evaluate((r) => {
    const box = document.querySelector('[data-testid="page"]')!.getBoundingClientRect();
    const h1 = document.querySelector('main h1')!.getBoundingClientRect();
    return {
      route: r,
      layout: document.querySelector('[data-testid="page"]')!.getAttribute('data-layout'),
      left: Math.round(box.left),
      title: Math.round(h1.left),
    };
  }, route);
}

for (const [width, height] of [
  [1920, 1080],
  [1280, 800],
  [412, 915],
] as const)
  test(`every module page starts at the same left edge at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startSeeded(page);
    const edges: Edge[] = [];
    for (const id of MODULE_IDS) edges.push(await edgeOf(page, `/${id}`));
    // the edge most pages share is the rule; every page is measured against it
    const common = (key: 'left' | 'title') => {
      const counts = new Map<number, number>();
      for (const e of edges) counts.set(e[key], (counts.get(e[key]) ?? 0) + 1);
      return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
    };
    const left = common('left');
    const title = common('title');
    const off = edges
      .filter((e) => Math.abs(e.left - left) > 1 || Math.abs(e.title - title) > 1)
      .map(
        (e) =>
          `${e.route} (${e.layout}): page ${e.left} (rule ${left}), title ${e.title} (rule ${title})`,
      );
    expect(off, 'pages off the shared left edge').toEqual([]);
  });
