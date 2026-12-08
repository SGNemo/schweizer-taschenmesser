const SVG_NS = 'http://www.w3.org/2000/svg';

/** The detached `<svg>` new markup is parsed into (SVG context: the children get the SVG namespace). */
let host: SVGSVGElement | null = null;

function sameKind(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== Node.ELEMENT_NODE) return true;
  const ea = a as Element;
  const eb = b as Element;
  return ea.namespaceURI === eb.namespaceURI && ea.localName === eb.localName;
}

/** Gives `live` the attributes of `next`: only the ones that differ are written, the rest are left alone. */
function syncAttributes(live: Element, next: Element) {
  for (const attr of Array.from(next.attributes)) {
    if (live.getAttributeNS(attr.namespaceURI, attr.localName) !== attr.value)
      live.setAttributeNS(attr.namespaceURI, attr.name, attr.value);
  }
  if (live.attributes.length === next.attributes.length) return;
  for (const attr of Array.from(live.attributes)) {
    if (!next.hasAttributeNS(attr.namespaceURI, attr.localName))
      live.removeAttributeNS(attr.namespaceURI, attr.localName);
  }
}

/**
 * Turns the children of `live` into those of `next`, node by node in order: a node of the same kind keeps its element
 * (attributes and text written only where they differ), any other node is replaced by the new one, the rest is
 * removed. `next`'s nodes are moved, so it is left empty.
 */
function morphChildren(live: Node, next: Node) {
  let a = live.firstChild;
  let b = next.firstChild;
  while (b) {
    const after = b.nextSibling;
    if (a && sameKind(a, b)) {
      if (a.nodeType === Node.ELEMENT_NODE) {
        syncAttributes(a as Element, b as Element);
        morphChildren(a, b);
      } else if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
      a = a.nextSibling;
    } else if (a) {
      const old = a;
      a = a.nextSibling;
      live.replaceChild(b, old);
    } else live.appendChild(b);
    b = after;
  }
  while (a) {
    const old = a;
    a = a.nextSibling;
    live.removeChild(old);
  }
}

/** The top-level elements of markup without text between them, in order; null where that does not hold. */
const TAG = /<(\/?)[a-zA-Z][a-zA-Z0-9]*(?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*="[^"]*")*\s*(\/?)>/g;

function chunksOf(markup: string): string[] | null {
  const out: string[] = [];
  const re = new RegExp(TAG);
  let depth = 0;
  let start = 0;
  let end = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markup))) {
    // text between two top-level elements (never written by the kit): no chunks
    if (depth === 0 && m.index !== end) return null;
    if (m[1]) {
      if (--depth < 0) return null;
      if (depth === 0) {
        out.push(markup.slice(start, re.lastIndex));
        end = re.lastIndex;
      }
    } else if (m[2]) {
      if (depth === 0) {
        out.push(m[0]);
        end = re.lastIndex;
      }
    } else if (depth++ === 0) start = m.index;
  }
  return depth === 0 && end === markup.length ? out : null;
}

const ENTITY: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const ATTR = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)="([^"]*)"/g;
const NAME = /^<\/?([a-zA-Z][a-zA-Z0-9]*)/;

/** Text and attribute values as the parser reads them; null for an entity outside the kit's few. */
function decode(text: string): string | null {
  if (!text.includes('&')) return text;
  let ok = true;
  const out = text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1);
      // the parser's special cases (0, the C1 range, past Unicode) are left to the parser
      if (n === 0 || (n >= 0x80 && n <= 0x9f) || n > 0x10ffff || !m.endsWith(';')) {
        ok = false;
        return m;
      }
      return String.fromCodePoint(n);
    }
    const v = ENTITY[e];
    if (v === undefined || !m.endsWith(';')) ok = false;
    return v ?? m;
  });
  return ok ? out : null;
}

/**
 * The nodes of the kit's markup, built directly into `into` (well-formed, every value quoted, only the kit's escapes;
 * `svg.ts` `el`): without the HTML fragment parser, whose set-up costs more than a small picture. False where the
 * markup is anything else (the caller parses it then).
 */
function build(markup: string, into: Element): boolean {
  const re = new RegExp(TAG);
  const stack: Element[] = [into];
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markup))) {
    const top = stack[stack.length - 1]!;
    if (m.index > last) {
      const text = decode(markup.slice(last, m.index));
      if (text === null || text.includes('<')) return false;
      top.appendChild(document.createTextNode(text));
    }
    last = re.lastIndex;
    const name = NAME.exec(m[0])![1]!;
    if (m[1]) {
      if (stack.length < 2 || top.localName !== name) return false;
      stack.pop();
      continue;
    }
    // only plain SVG names: anything the parser would put elsewhere (foreignObject, HTML) goes through it
    if (name === 'foreignObject') return false;
    const el = document.createElementNS(SVG_NS, name);
    const attrs = m[0].slice(name.length + 1);
    for (const a of attrs.matchAll(ATTR)) {
      const v = decode(a[2]!);
      if (v === null) return false;
      const n = a[1]!;
      if (n.startsWith('xlink:')) el.setAttributeNS('http://www.w3.org/1999/xlink', n, v);
      else if (n.includes(':')) return false;
      else el.setAttribute(n, v);
    }
    top.appendChild(el);
    if (!m[2]) stack.push(el);
  }
  if (last < markup.length) {
    const text = decode(markup.slice(last));
    if (text === null || text.includes('<')) return false;
    stack[stack.length - 1]!.appendChild(document.createTextNode(text));
  }
  return stack.length === 1;
}

/** The parsed nodes of `markup` (in the detached host; moved out by the caller). */
function parsed(markup: string): SVGSVGElement {
  host ??= document.createElementNS(SVG_NS, 'svg');
  host.textContent = '';
  if (!build(markup, host)) {
    host.textContent = '';
    host.innerHTML = markup;
  }
  return host;
}

/** A chunk's opening tag (its first tag: a chunk starts with one). */
function openTag(chunk: string): string {
  const re = new RegExp(TAG);
  return re.exec(chunk)?.[0] ?? '';
}
const innerOf = (chunk: string, open: string): string =>
  chunk.slice(open.length, chunk.lastIndexOf('</'));

/** A part to merge: the element itself (`node`), or the children of `live` (`children`), and its new markup. */
interface Job {
  live: Element;
  whole: boolean;
  markup: string;
}

/**
 * Collects what changes from `before` (shown in `live`) to `after`, comparing the markup first: a top-level element
 * whose markup is the same is left alone without being parsed; one that changed inside an unchanged opening tag is
 * compared one level down; every other change becomes a job (parsed together, merged node by node).
 */
function collect(live: Element, before: string, after: string, depth: number, jobs: Job[]) {
  const was = chunksOf(before);
  const now = chunksOf(after);
  if (!was || !now || was.length !== now.length || live.childNodes.length !== was.length) {
    jobs.push({ live, whole: false, markup: after });
    return;
  }
  for (let i = 0; i < now.length; i++) {
    const a = was[i]!;
    const b = now[i]!;
    if (a === b) continue;
    const node = live.childNodes[i] as Element;
    const open = openTag(b);
    if (depth > 0 && !open.endsWith('/>') && open === openTag(a))
      collect(node, innerOf(a, open), innerOf(b, open), depth - 1, jobs);
    else jobs.push({ live: node, whole: true, markup: b });
  }
}

/** Applies the jobs with one parse for all of them; false where the parse does not give one node per job. */
function apply(jobs: readonly Job[]): boolean {
  const next = parsed(jobs.map((j) => (j.whole ? j.markup : `<g>${j.markup}</g>`)).join(''));
  const nodes = Array.from(next.childNodes);
  if (nodes.length !== jobs.length) return false;
  jobs.forEach((j, i) => {
    const fresh = nodes[i]!;
    if (!j.whole) morphChildren(j.live, fresh);
    else if (sameKind(j.live, fresh)) {
      syncAttributes(j.live, fresh as Element);
      morphChildren(j.live, fresh);
    } else j.live.parentNode!.replaceChild(fresh, j.live);
  });
  return true;
}

/** How deep the markup is compared before nodes are merged (the kit's crops: defs and the layer groups). */
const DEPTH = 3;

/**
 * Sets the markup inside `svg` like `innerHTML` does, but keeps every element that is still there: a picture drawn
 * again for a box a few px wider changes a view box and some coordinates, not its several hundred nodes. `before` is
 * the markup `svg` shows now (as the last call left it): parts whose markup is unchanged are not even parsed. The
 * result is the same tree `innerHTML` gives (same nodes, same attribute values), without new nodes to style and lay
 * out, and without restarting a running CSS animation (resize, phase 2 package 3).
 */
export function morphInner(svg: Element, markup: string, before?: string) {
  if (!svg.firstChild) {
    svg.innerHTML = markup;
    return;
  }
  if (before !== undefined) {
    const jobs: Job[] = [];
    collect(svg, before, markup, DEPTH, jobs);
    if (jobs.length === 0) return;
    const done = apply(jobs);
    host!.textContent = '';
    if (done) return;
  }
  morphChildren(svg, parsed(markup));
  host!.textContent = '';
}
