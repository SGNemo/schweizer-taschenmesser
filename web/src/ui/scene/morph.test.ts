// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { morphInner } from './morph';
import { panoramaScene, tileScene } from './pictures';
import { skyGrid } from './testing';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** The tree as text with sorted attributes: what `innerHTML` and the merge must agree on (attribute order aside). */
function canon(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return `#${node.nodeValue}`;
  const el = node as Element;
  const attrs = Array.from(el.attributes)
    .map((a) => `${a.namespaceURI ?? ''}|${a.name}=${a.value}`)
    .sort()
    .join(' ');
  return `<${el.namespaceURI}:${el.localName} ${attrs}>${Array.from(el.childNodes).map(canon).join('')}</>`;
}

function svgWith(markup: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.innerHTML = markup;
  return svg;
}

/** Merges `after` into a picture showing `before` (with and without the markup compare) and checks the result. */
function expectSame(before: string, after: string) {
  for (const known of [true, false]) {
    const live = svgWith(before);
    morphInner(live, after, known ? before : undefined);
    expect(canon(live)).toBe(canon(svgWith(after)));
  }
}

const GRID = skyGrid();

describe('morphInner', () => {
  it('gives the tree innerHTML gives, for the panorama drawn a few px wider or under another sky', () => {
    for (const [i, sky] of GRID.entries()) {
      if (i % Math.ceil(GRID.length / 4)) continue;
      const a = panoramaScene(sky, [], [1000, 240], false).inner;
      expectSame(a, panoramaScene(sky, [], [1013, 240], false).inner);
      expectSame(a, panoramaScene(sky, [], [1480, 240], false).inner);
      expectSame(a, panoramaScene(GRID[(i + 7) % GRID.length]!, [], [1000, 240], false).inner);
    }
  });

  it('gives the tree innerHTML gives for a sky tile of another shape', () => {
    const sky = GRID[3]!;
    expectSame(tileScene(sky, [240, 160]).inner, tileScene(sky, [300, 160]).inner);
    expectSame(
      tileScene(sky, [240, 160], { textBox: [8, 8, 120, 40] }).inner,
      tileScene(sky, [240, 160], { textBox: [8, 8, 220, 140] }).inner,
    );
  });

  it('adds, removes and replaces parts, attributes and text', () => {
    const cases: [string, string][] = [
      ['<g a="1"><path d="m0 0h1"/></g>', '<g a="1"><path d="m0 0h1"/><circle r="2"/></g>'],
      ['<g a="1"><path d="m0 0h1"/><circle r="2"/></g>', '<g a="1"><path d="m0 0h1"/></g>'],
      ['<g a="1" b="2"><rect/></g>', '<g a="1"><rect/></g>'],
      ['<g><rect x="1"/></g><g/>', '<g><circle r="1"/></g><g/>'],
      ['<g><rect x="1"/></g>', '<rect x="1"/><g/>'],
      ['<text x="1">a</text>', '<text x="1">b</text>'],
      ['<g>a<rect/></g>', '<g>b<rect/></g>'],
      ['<use href="#a"/>', '<use href="#b"/>'],
      ['', '<g/>'],
      ['<g/>', '<g data-x="a&amp;b&quot;c&lt;&#62;"/>'],
      ['<g/>', '<g data-x="&nbsp;x"/>'],
      ['<g/>', '<g data-x="&#0;&#128;&#x110000;"/>'],
      ['<g/>', '<g><linearGradient id="a"><stop offset=".5"/></linearGradient></g>'],
      ['<g/>', '<g><use xlink:href="#a"/></g>'],
      ['<g/>', ''],
    ];
    for (const [a, b] of cases) expectSame(a, b);
  });

  it('keeps the elements whose markup did not change', () => {
    const sky = GRID[0]!;
    const before = panoramaScene(sky, [], [1000, 240], false).inner;
    const live = svgWith(before);
    const kept = Array.from(live.querySelectorAll('*'));
    morphInner(live, panoramaScene(sky, [], [1013, 240], false).inner, before);
    const now = new Set(Array.from(live.querySelectorAll('*')));
    const still = kept.filter((el) => now.has(el)).length;
    expect(still / kept.length).toBeGreaterThan(0.8);
  });
});
