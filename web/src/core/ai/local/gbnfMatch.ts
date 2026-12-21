/**
 * A small GBNF matcher for tests: does a grammar accept a text? It covers the subset the app's grammars use
 * (literals, character classes with ranges, negation and `\xNN`, rule references, groups, `|`, `?`, `*`, `+` and
 * `{m}`, `{m,}`, `{m,n}`), so a test can check that the answer a perfect model gives is one the model may write.
 * Backtracking, fine for short answers. Test support only.
 */
type Node =
  | { k: 'lit'; s: string }
  | { k: 'cls'; neg: boolean; items: [number, number][] }
  | { k: 'ref'; name: string }
  | { k: 'seq'; items: Node[] }
  | { k: 'alt'; items: Node[] }
  | { k: 'rep'; node: Node; min: number; max: number };

function unescape(src: string, i: number): [number, number] {
  const c = src[i + 1]!;
  if (c === 'x') return [parseInt(src.slice(i + 2, i + 4), 16), i + 4];
  const map: Record<string, number> = { n: 10, t: 9, r: 13 };
  return [map[c] ?? c.codePointAt(0)!, i + 2];
}

function parseRule(src: string): Node {
  let i = 0;
  const ws = () => {
    while (i < src.length && /\s/.test(src[i]!)) i++;
  };
  function alt(): Node {
    const items = [seq()];
    ws();
    while (src[i] === '|') {
      i++;
      items.push(seq());
      ws();
    }
    return items.length === 1 ? items[0]! : { k: 'alt', items };
  }
  function seq(): Node {
    const items: Node[] = [];
    for (;;) {
      ws();
      const c = src[i];
      if (c === undefined || c === '|' || c === ')') break;
      items.push(postfix(atom()));
    }
    return { k: 'seq', items };
  }
  function atom(): Node {
    const c = src[i]!;
    if (c === '"') {
      i++;
      let s = '';
      while (src[i] !== '"') {
        if (src[i] === '\\') {
          const [cp, next] = unescape(src, i);
          s += String.fromCodePoint(cp);
          i = next;
        } else {
          const cp = src.codePointAt(i)!;
          s += String.fromCodePoint(cp);
          i += cp > 0xffff ? 2 : 1;
        }
      }
      i++;
      return { k: 'lit', s };
    }
    if (c === '[') {
      i++;
      const neg = src[i] === '^';
      if (neg) i++;
      const items: [number, number][] = [];
      const one = (): number => {
        if (src[i] === '\\') {
          const [cp, next] = unescape(src, i);
          i = next;
          return cp;
        }
        const cp = src.codePointAt(i)!;
        i += cp > 0xffff ? 2 : 1;
        return cp;
      };
      while (src[i] !== ']') {
        const lo = one();
        if (src[i] === '-' && src[i + 1] !== ']') {
          i++;
          items.push([lo, one()]);
        } else items.push([lo, lo]);
      }
      i++;
      return { k: 'cls', neg, items };
    }
    if (c === '(') {
      i++;
      const node = alt();
      ws();
      i++; // ')'
      return node;
    }
    const name = /^[a-zA-Z0-9-]+/.exec(src.slice(i))![0];
    i += name.length;
    return { k: 'ref', name };
  }
  function postfix(node: Node): Node {
    const c = src[i];
    if (c === '?') return (i++, { k: 'rep', node, min: 0, max: 1 });
    if (c === '*') return (i++, { k: 'rep', node, min: 0, max: Infinity });
    if (c === '+') return (i++, { k: 'rep', node, min: 1, max: Infinity });
    const m = /^\{(\d+)(,(\d*))?\}/.exec(src.slice(i));
    if (m) {
      i += m[0].length;
      const min = Number(m[1]);
      const max = m[2] === undefined ? min : m[3] === '' ? Infinity : Number(m[3]);
      return { k: 'rep', node, min, max };
    }
    return node;
  }
  return alt();
}

/** True when `grammar` (its `root` rule) accepts all of `text`. */
export function gbnfAccepts(grammar: string, text: string): boolean {
  const rules = new Map<string, Node>();
  for (const line of grammar.split('\n')) {
    if (!line.trim()) continue;
    const at = line.indexOf(' ::= ');
    rules.set(line.slice(0, at).trim(), parseRule(line.slice(at + 5)));
  }
  const chars = [...text];
  function* match(node: Node, pos: number): Generator<number> {
    switch (node.k) {
      case 'lit': {
        const want = [...node.s];
        for (let j = 0; j < want.length; j++) if (chars[pos + j] !== want[j]) return;
        yield pos + want.length;
        return;
      }
      case 'cls': {
        const c = chars[pos];
        if (c === undefined) return;
        const cp = c.codePointAt(0)!;
        const hit = node.items.some(([lo, hi]) => cp >= lo && cp <= hi);
        if (hit !== node.neg) yield pos + 1;
        return;
      }
      case 'ref':
        yield* match(rules.get(node.name)!, pos);
        return;
      case 'alt':
        for (const n of node.items) yield* match(n, pos);
        return;
      case 'seq':
        yield* seqFrom(node.items, 0, pos);
        return;
      case 'rep':
        yield* repFrom(node, 0, pos);
        return;
    }
  }
  function* seqFrom(items: Node[], at: number, pos: number): Generator<number> {
    if (at === items.length) {
      yield pos;
      return;
    }
    for (const p of match(items[at]!, pos)) yield* seqFrom(items, at + 1, p);
  }
  function* repFrom(node: Extract<Node, { k: 'rep' }>, n: number, pos: number): Generator<number> {
    if (n < node.max) {
      for (const p of match(node.node, pos)) if (p > pos) yield* repFrom(node, n + 1, p);
    }
    if (n >= node.min) yield pos;
  }
  for (const end of match(rules.get('root')!, 0)) if (end === chars.length) return true;
  return false;
}
